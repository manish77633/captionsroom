import {randomBytes} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {Router} from 'express';
import type {Pool,ResultSetHeader,RowDataPacket} from 'mysql2/promise';
import {z} from 'zod';
import {billingPlans} from '../../shared/billing.js';
import {resolveTemplateOrder,templateOrderSchema} from '../../shared/template-order.js';
import {resolveAccountTier} from './mysql-billing.js';
import {mysqlGenerationUsage} from './mysql-generation.js';
import {hasControlChars} from './security.js';

const idSchema=z.string().regex(/^[a-f0-9]{24}$/);
const pageSchema=z.coerce.number().int().min(1).max(10000).default(1);
const auditReason=z.string().trim().min(3).max(300).refine(value=>!hasControlChars(value),'Invalid characters in reason');
const emailSchema=z.email().max(254).transform(value=>value.toLowerCase());

type AdminChange={
  action:string; reason:string; at:string; actor:string; actorEmail:string;
  before?:Record<string,unknown>; after?:Record<string,unknown>;
};
type CreditEntry={key:string;month:string;minutes:number;reason:string;at:string;actor:string};

interface AdminUserRow extends RowDataPacket {
  id:string; email:string; name:string; role:string; disabled:number|boolean;
  admin_web_plan:string|null; deletion_started_at:Date|null;
  job_limit:number; storage_limit:number; last_seen_at:Date|null; created_at:Date;
  profile:unknown; generation_credits:unknown; admin_changes:unknown;
  paid_plan:'web-creator'|'web-studio'|null;
  active_projects:number;
  used_seconds:number|null;
  completed_generations:number|null;
}
interface SubRow extends RowDataPacket {
  provider_id:string; email:string|null; plan:string; status:string;
  paid_through:Date|null; cancel_scheduled:number|boolean;
}
interface PayRow extends RowDataPacket {
  provider_id:string; email:string|null; plan:string; amount:number; currency:string; paid_at:Date;
}

function parseJson<T>(value:unknown,fallback:T):T{
  if(value===null || value===undefined) return fallback;
  if(typeof value==='string'){
    try {return JSON.parse(value) as T;} catch {return fallback;}
  }
  return value as T;
}

function monthStart(now=new Date()){
  return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);
}

function planLimitSeconds(tier:'free'|'web-creator'|'web-studio',freeMinutes:number,credits:CreditEntry[]){
  const currentMonth=monthStart();
  const bonusMinutes=credits.filter(entry=>entry.month===currentMonth).reduce((sum,entry)=>sum+(Number(entry.minutes)||0),0);
  const baseMinutes=tier==='free'?freeMinutes:Math.max(freeMinutes,billingPlans[tier].minutes);
  return (baseMinutes+bonusMinutes)*60;
}

async function appendAudit(pool:Pool,targetId:string,entry:AdminChange){
  const [rows]=await pool.execute<(RowDataPacket & {admin_changes:unknown})[]>(
    'SELECT admin_changes FROM users WHERE id=?',[targetId]);
  const existing=parseJson<AdminChange[]>(rows[0]?.admin_changes,[]);
  const next=[...existing,entry].slice(-100);
  await pool.execute('UPDATE users SET admin_changes=? WHERE id=?',[JSON.stringify(next),targetId]);
}

export async function ensureMysqlSettingsTable(pool:Pool){
  await pool.execute(`CREATE TABLE IF NOT EXISTS mysql_settings (
    id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    value JSON NOT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

export async function readMysqlTemplateOrder(pool:Pool){
  await ensureMysqlSettingsTable(pool);
  const [rows]=await pool.execute<(RowDataPacket & {value:unknown;revision:number})[]>(
    "SELECT value,revision FROM mysql_settings WHERE id='gallery'");
  const row=rows[0];
  const saved=row?parseJson<Parameters<typeof resolveTemplateOrder>[0]>(row.value,null):null;
  return {revision:Number(row?.revision??0),...resolveTemplateOrder(saved)};
}

export async function syncEnvAdmin(pool:Pool,rawEmail?:string,rawPassword?:string){
  if(!rawEmail && !rawPassword) return;
  if(!rawEmail || !rawPassword){
    console.warn('Captionroom MySQL API: both ADMIN_EMAIL and ADMIN_PASSWORD must be set to sync the admin account.');
    return;
  }
  const email=rawEmail.trim().toLowerCase();
  const [rows]=await pool.execute<(RowDataPacket & {id:string;role:string;disabled:number|boolean;password_hash:string|null;email_verified_at:Date|null})[]>(
    'SELECT id,role,disabled,password_hash,email_verified_at FROM users WHERE email=?',[email]);
  const existing=rows[0];
  if(existing){
    const matches=existing.password_hash?await bcrypt.compare(rawPassword,existing.password_hash):false;
    if(matches && existing.role==='admin' && !existing.disabled && existing.email_verified_at) return;
    const passwordHash=matches && existing.password_hash?existing.password_hash:await bcrypt.hash(rawPassword,12);
    await pool.execute(
      `UPDATE users SET password_hash=?,role='admin',disabled=FALSE,
       email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP(3)) WHERE id=?`,
      [passwordHash,existing.id]);
    console.info('Captionroom MySQL API: synced admin account from environment.');
    return;
  }
  const passwordHash=await bcrypt.hash(rawPassword,12);
  await pool.execute(
    `INSERT INTO users (id,email,name,password_hash,role,disabled,email_verified_at,last_seen_at)
     VALUES (?,?,'Administrator',?,'admin',FALSE,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
    [randomBytes(12).toString('hex'),email,passwordHash]);
  console.info('Captionroom MySQL API: created admin account from environment.');
}

export function mysqlAdmin(pool:Pool,options:{freeMinutes:number;env:NodeJS.ProcessEnv}){
  const routes=Router();
  const razorpayKey=options.env.RAZORPAY_KEY_ID??'';
  const razorpayConfigured=Boolean(razorpayKey && options.env.RAZORPAY_KEY_SECRET && options.env.RAZORPAY_WEBHOOK_SECRET);
  const razorpayMode=razorpayKey.startsWith('rzp_live_')?'live':'test';

  routes.get('/',async(req,res)=>{
    const query=z.object({
      page:pageSchema,
      search:z.string().trim().max(100).default(''),
      status:z.enum(['enabled','disabled']).optional(),
      plan:z.enum(['free','web-creator','web-studio']).optional(),
      joined:z.enum(['7','30']).optional(),
      days:z.enum(['7','30']).default('30'),
    }).parse(req.query);
    const currentMonth=monthStart();
    const windowDays=Number(query.days);

    const [[counts],[signupsRow],[paidRow],[genRow],[allUsers]]=await Promise.all([
      pool.execute<(RowDataPacket & {users:number;activeUsers:number;projects:number;videos:number})[]>(`
        SELECT
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM users WHERE last_seen_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY) AS activeUsers,
          (SELECT COUNT(*) FROM browser_projects) AS projects,
          (SELECT COUNT(*) FROM browser_projects WHERE media_key IS NOT NULL) AS videos`),
      pool.execute<(RowDataPacket & {signups:number})[]>(
        `SELECT COUNT(*) AS signups FROM users WHERE created_at >= UTC_TIMESTAMP(3) - INTERVAL ${windowDays} DAY`),
      pool.execute<(RowDataPacket & {paidAccounts:number})[]>(`
        SELECT COUNT(DISTINCT u.id) AS paidAccounts FROM users u
        LEFT JOIN mysql_subscriptions s ON s.owner_id=u.id AND s.paid_through>UTC_TIMESTAMP(3) AND s.plan IN ('web-creator','web-studio')
        WHERE s.provider_id IS NOT NULL OR u.admin_web_plan IN ('web-creator','web-studio')`),
      pool.execute<(RowDataPacket & {completed:number;seconds:number})[]>(
        'SELECT COALESCE(SUM(completed),0) AS completed,COALESCE(SUM(used_seconds),0) AS seconds FROM browser_generation_months WHERE month_start=?',
        [currentMonth]),
      pool.execute<AdminUserRow[]>(`
        SELECT u.id,u.email,u.name,u.role,u.disabled,u.admin_web_plan,u.deletion_started_at,
          u.job_limit,u.storage_limit,u.last_seen_at,u.created_at,u.generation_credits,
          (SELECT s.plan FROM mysql_subscriptions s
           WHERE s.owner_id=u.id AND s.paid_through>UTC_TIMESTAMP(3) AND s.plan IN ('web-creator','web-studio')
           ORDER BY s.plan='web-studio' DESC LIMIT 1) AS paid_plan,
          (SELECT COUNT(*) FROM browser_projects p WHERE p.owner_id=u.id) AS active_projects,
          g.used_seconds,g.completed AS completed_generations
        FROM users u
        LEFT JOIN browser_generation_months g ON g.owner_id=u.id AND g.month_start=?
        ORDER BY u.created_at DESC,u.id ASC`,[currentMonth]),
    ]);

    const searchLower=query.search.toLowerCase();
    const joinedCutoff=query.joined?Date.now()-Number(query.joined)*86_400_000:0;
    const resetsAt=new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth()+1,1)).toISOString();

    const mapped=allUsers.map(row=>{
      const tier=resolveAccountTier(row.role,row.paid_plan??'free',row.admin_web_plan);
      const credits=parseJson<CreditEntry[]>(row.generation_credits,[]);
      const limitSeconds=planLimitSeconds(tier,options.freeMinutes,credits);
      const usedSeconds=Number(row.used_seconds??0);
      return {
        _id:row.id,
        name:row.name,
        email:row.email,
        role:row.role,
        disabled:Boolean(row.disabled),
        adminWebPlan:row.admin_web_plan??undefined,
        deletionStartedAt:row.deletion_started_at??undefined,
        jobLimit:Number(row.job_limit),
        storageLimit:Number(row.storage_limit),
        lastSeen:row.last_seen_at??undefined,
        createdAt:row.created_at,
        plan:tier,
        generation:{
          usedSeconds,
          reservedSeconds:0,
          limitSeconds,
          remainingSeconds:Math.max(0,limitSeconds-usedSeconds),
          completed:Number(row.completed_generations??0),
          resetsAt,
        },
        activity:{active:Number(row.active_projects??0),exported:0},
      };
    }).filter(row=>{
      if(searchLower && !row.name.toLowerCase().includes(searchLower) && !row.email.toLowerCase().includes(searchLower)) return false;
      if(query.status==='enabled' && row.disabled) return false;
      if(query.status==='disabled' && !row.disabled) return false;
      if(query.plan && row.plan!==query.plan) return false;
      if(joinedCutoff && new Date(row.createdAt).getTime()<joinedCutoff) return false;
      return true;
    });

    const offset=(query.page-1)*25;
    const stats=counts[0]??{users:0,activeUsers:0,projects:0,videos:0};
    res.json({
      users:Number(stats.users),
      activeUsers:Number(stats.activeUsers),
      projects:Number(stats.projects),
      videos:Number(stats.videos),
      worker:null,
      matchingUsers:mapped.length,
      list:mapped.slice(offset,offset+25),
      recentJobs:[],
      generation:{
        completed:Number(genRow[0]?.completed??0),
        failed:0,
        seconds:Number(genRow[0]?.seconds??0),
      },
      signups:Number(signupsRow[0]?.signups??0),
      paidAccounts:Number(paidRow[0]?.paidAccounts??0),
      exports:0,
      accountPreview:false,
      sourceBytes:0,previewBytes:0,exportBytes:0,pendingBytes:0,storage:0,
      largestAccounts:[],
      cloud:null,
    });
  });

  routes.get('/users/:id',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    const [rows]=await pool.execute<AdminUserRow[]>(`
      SELECT u.id,u.email,u.name,u.role,u.disabled,u.admin_web_plan,u.deletion_started_at,
        u.job_limit,u.storage_limit,u.last_seen_at,u.created_at,u.profile,u.generation_credits,
        (SELECT s.plan FROM mysql_subscriptions s
         WHERE s.owner_id=u.id AND s.paid_through>UTC_TIMESTAMP(3) AND s.plan IN ('web-creator','web-studio')
         ORDER BY s.plan='web-studio' DESC LIMIT 1) AS paid_plan
      FROM users u WHERE u.id=?`,[target]);
    const row=rows[0];
    if(!row){res.status(404).json({error:'User unavailable'});return;}
    const tier=resolveAccountTier(row.role,row.paid_plan??'free',row.admin_web_plan);
    const credits=parseJson<CreditEntry[]>(row.generation_credits,[]);
    const limitSeconds=planLimitSeconds(tier,options.freeMinutes,credits);
    const [generation,[projects],[subs],[pays]]=await Promise.all([
      mysqlGenerationUsage(pool,target,limitSeconds),
      pool.execute<(RowDataPacket & {id:string;name:string;updated_at:Date;duration:number|null;archived_at:Date|null})[]>(
        'SELECT id,name,updated_at,duration,archived_at FROM browser_projects WHERE owner_id=? ORDER BY updated_at DESC LIMIT 20',[target]),
      pool.execute<SubRow[]>(
        `SELECT s.provider_id,u.email,s.plan,s.status,s.paid_through,s.cancel_scheduled
         FROM mysql_subscriptions s JOIN users u ON u.id=s.owner_id WHERE s.owner_id=? ORDER BY s.created_at DESC LIMIT 20`,[target]),
      pool.execute<PayRow[]>(
        `SELECT p.provider_id,u.email,s.plan,p.amount,p.currency,p.paid_at
         FROM mysql_subscription_payments p JOIN mysql_subscriptions s ON s.provider_id=p.subscription_id
         JOIN users u ON u.id=s.owner_id WHERE s.owner_id=? ORDER BY p.paid_at DESC LIMIT 20`,[target]),
    ]);
    res.json({
      user:{
        _id:row.id,name:row.name,email:row.email,role:row.role,disabled:Boolean(row.disabled),
        adminWebPlan:row.admin_web_plan??undefined,deletionStartedAt:row.deletion_started_at??undefined,
        jobLimit:Number(row.job_limit),storageLimit:Number(row.storage_limit),
        lastSeen:row.last_seen_at??undefined,createdAt:row.created_at,
        profile:parseJson<Record<string,string>>(row.profile,{}),
      },
      generation,
      storage:{bytes:0,sourceBytes:0,previewBytes:0,exportBytes:0,pendingBytes:0,activeJobs:0},
      projects:projects.map(p=>({_id:p.id,name:p.name,updatedAt:p.updated_at,bytes:0,duration:p.duration??undefined,archivedAt:p.archived_at??undefined})),
      jobs:[],
      subscriptions:subs.map(s=>({_id:s.provider_id,owner:{email:s.email??row.email},plan:s.plan,status:s.status,mode:razorpayMode,paidThrough:s.paid_through??undefined,cancelScheduled:Boolean(s.cancel_scheduled)})),
      payments:pays.map(p=>({_id:p.provider_id,owner:{email:p.email??row.email},plan:p.plan,mode:razorpayMode,amount:Number(p.amount),currency:p.currency,paidAt:p.paid_at})),
    });
  });

  routes.get('/users/:id/activity',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    const [exists]=await pool.execute<RowDataPacket[]>('SELECT id FROM users WHERE id=?',[target]);
    if(!exists.length){res.status(404).json({error:'User unavailable'});return;}
    res.json({rows:[],more:false});
  });

  routes.patch('/users/:id',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    if(target===res.locals.account.id){res.status(400).json({error:'Use another administrator to change your access'});return;}
    const {reason,...patch}=z.object({
      reason:auditReason,
      disabled:z.boolean().optional(),
      storageLimit:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
      jobLimit:z.number().int().min(0).max(10).optional(),
    }).strict().parse(req.body);
    const [rows]=await pool.execute<(RowDataPacket & {disabled:number|boolean;storage_limit:number;job_limit:number})[]>(
      'SELECT disabled,storage_limit,job_limit FROM users WHERE id=?',[target]);
    const current=rows[0];
    if(!current){res.status(404).json({error:'User unavailable'});return;}
    const nextDisabled=patch.disabled??Boolean(current.disabled);
    const nextStorage=patch.storageLimit??Number(current.storage_limit);
    const nextJobs=patch.jobLimit??Number(current.job_limit);
    await pool.execute(
      `UPDATE users SET disabled=?,storage_limit=?,job_limit=?,
       session_version=CASE WHEN ? THEN session_version+1 ELSE session_version END WHERE id=?`,
      [nextDisabled,nextStorage,nextJobs,Boolean(patch.disabled),target]);
    if(patch.disabled) await pool.execute('DELETE FROM sessions WHERE user_id=?',[target]);
    await appendAudit(pool,target,{
      action:'account.updated',reason,at:new Date().toISOString(),
      actor:res.locals.account.id,actorEmail:res.locals.account.email,
      before:{disabled:Boolean(current.disabled),storageLimit:Number(current.storage_limit),jobLimit:Number(current.job_limit)},
      after:{disabled:nextDisabled,storageLimit:nextStorage,jobLimit:nextJobs},
    });
    res.json({});
  });

  routes.put('/users/:id/plan',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    if(target===res.locals.account.id){res.status(400).json({error:'Choose another account'});return;}
    const {plan,reason}=z.object({plan:z.enum(['web-creator','web-studio']).nullable(),reason:auditReason}).strict().parse(req.body);
    const [rows]=await pool.execute<(RowDataPacket & {role:string;admin_web_plan:string|null})[]>(
      'SELECT role,admin_web_plan FROM users WHERE id=?',[target]);
    const current=rows[0];
    if(!current){res.status(404).json({error:'User unavailable'});return;}
    if(current.role==='admin'){res.status(400).json({error:'Administrator accounts already include Studio access'});return;}
    await pool.execute('UPDATE users SET admin_web_plan=? WHERE id=?',[plan,target]);
    await appendAudit(pool,target,{
      action:'plan.updated',reason,at:new Date().toISOString(),
      actor:res.locals.account.id,actorEmail:res.locals.account.email,
      before:{adminWebPlan:current.admin_web_plan},
      after:{adminWebPlan:plan},
    });
    res.json({plan});
  });

  routes.post('/users/:id/credits',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    const {key,minutes,reason}=z.object({key:z.uuid(),minutes:z.number().int().min(1).max(10000),reason:auditReason}).strict().parse(req.body);
    const [rows]=await pool.execute<(RowDataPacket & {generation_credits:unknown})[]>(
      'SELECT generation_credits FROM users WHERE id=?',[target]);
    if(!rows[0]){res.status(404).json({error:'User unavailable'});return;}
    const credits=parseJson<CreditEntry[]>(rows[0].generation_credits,[]);
    if(!credits.some(entry=>entry.key===key)){
      const entry:CreditEntry={key,month:monthStart(),minutes,reason,at:new Date().toISOString(),actor:res.locals.account.id};
      const next=[...credits,entry].slice(-100);
      await pool.execute('UPDATE users SET generation_credits=? WHERE id=?',[JSON.stringify(next),target]);
      await appendAudit(pool,target,{
        action:'credits.granted',reason,at:entry.at,
        actor:res.locals.account.id,actorEmail:res.locals.account.email,
        after:{minutes,month:entry.month},
      });
    }
    res.json({});
  });

  routes.post('/users/:id/revoke-sessions',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    if(target===res.locals.account.id){res.status(400).json({error:'Use another administrator to revoke your sessions'});return;}
    const {reason}=z.object({reason:auditReason}).strict().parse(req.body);
    const [updated]=await pool.execute<ResultSetHeader>('UPDATE users SET session_version=session_version+1 WHERE id=?',[target]);
    if(!updated.affectedRows){res.status(404).json({error:'User unavailable'});return;}
    await pool.execute('DELETE FROM sessions WHERE user_id=?',[target]);
    await appendAudit(pool,target,{
      action:'sessions.revoked',reason,at:new Date().toISOString(),
      actor:res.locals.account.id,actorEmail:res.locals.account.email,
    });
    res.json({});
  });

  routes.delete('/users/:id',async(req,res)=>{
    const target=idSchema.parse(req.params.id);
    if(target===res.locals.account.id){res.status(400).json({error:'You cannot delete the account you are using'});return;}
    const {email:confirmation}=z.object({email:emailSchema}).strict().parse(req.body);
    const [rows]=await pool.execute<(RowDataPacket & {email:string;role:string})[]>(
      'SELECT email,role FROM users WHERE id=?',[target]);
    const user=rows[0];
    if(!user){res.status(404).json({error:'User unavailable'});return;}
    if(user.role==='admin'){res.status(400).json({error:'Cannot delete another administrator account'});return;}
    if(user.email.toLowerCase()!==confirmation){res.status(400).json({error:'Confirmation email does not match'});return;}
    await pool.execute('DELETE FROM users WHERE id=?',[target]);
    res.json({});
  });

  routes.get('/jobs',(_req,res)=>{
    res.json({rows:[],more:false,cloudProcessing:false});
  });

  routes.get('/billing',async(req,res)=>{
    const {page,mode}=z.object({page:pageSchema,mode:z.enum(['test','live']).optional()}).parse(req.query);
    if(mode && mode!==razorpayMode){
      res.json({subscriptions:[],payments:[],more:false,configured:razorpayConfigured});
      return;
    }
    const offset=(page-1)*25;
    const [[subs],[pays]]=await Promise.all([
      pool.execute<SubRow[]>(
        `SELECT s.provider_id,u.email,s.plan,s.status,s.paid_through,s.cancel_scheduled
         FROM mysql_subscriptions s LEFT JOIN users u ON u.id=s.owner_id
         ORDER BY s.created_at DESC LIMIT 26 OFFSET ${offset}`),
      pool.execute<PayRow[]>(
        `SELECT p.provider_id,u.email,s.plan,p.amount,p.currency,p.paid_at
         FROM mysql_subscription_payments p JOIN mysql_subscriptions s ON s.provider_id=p.subscription_id
         LEFT JOIN users u ON u.id=s.owner_id
         ORDER BY p.paid_at DESC LIMIT 26 OFFSET ${offset}`),
    ]);
    res.json({
      subscriptions:subs.slice(0,25).map(s=>({_id:s.provider_id,owner:{email:s.email??'Unknown'},plan:s.plan,status:s.status,mode:razorpayMode,paidThrough:s.paid_through??undefined,cancelScheduled:Boolean(s.cancel_scheduled)})),
      payments:pays.slice(0,25).map(p=>({_id:p.provider_id,owner:{email:p.email??'Unknown'},plan:p.plan,mode:razorpayMode,amount:Number(p.amount),currency:p.currency,paidAt:p.paid_at})),
      more:subs.length>25 || pays.length>25,
      configured:razorpayConfigured,
    });
  });

  routes.put('/template-order',async(req,res)=>{
    await ensureMysqlSettingsTable(pool);
    const {revision,...order}=templateOrderSchema.extend({revision:z.number().int().nonnegative()}).strict().parse(req.body);
    const previous=await readMysqlTemplateOrder(pool);
    if(previous.revision!==revision){
      res.status(409).json({error:'Template order changed. Reload it before saving.'});return;
    }
    const serialized=JSON.stringify(order);
    if(revision===0){
      try {
        await pool.execute(
          "INSERT INTO mysql_settings (id,value,revision) VALUES ('gallery',?,1)",
          [serialized]);
      } catch(error) {
        if((error as {code?:string}).code==='ER_DUP_ENTRY'){
          res.status(409).json({error:'Template order changed. Reload it before saving.'});return;
        }
        throw error;
      }
    } else {
      const [updated]=await pool.execute<ResultSetHeader>(
        "UPDATE mysql_settings SET value=?,revision=revision+1 WHERE id='gallery' AND revision=?",
        [serialized,revision]);
      if(!updated.affectedRows){
        res.status(409).json({error:'Template order changed. Reload it before saving.'});return;
      }
    }
    await appendAudit(pool,res.locals.account.id,{
      action:'template-order.updated',
      reason:'Updated template order and sections',
      at:new Date().toISOString(),
      actor:res.locals.account.id,
      actorEmail:res.locals.account.email,
      before:previous,
      after:{...order,revision:revision+1},
    });
    res.json({...order,revision:revision+1});
  });

  routes.get('/audit',async(req,res)=>{
    const page=pageSchema.parse(req.query.page);
    const [rows]=await pool.execute<(RowDataPacket & {id:string;email:string;admin_changes:unknown})[]>(
      'SELECT id,email,admin_changes FROM users WHERE admin_changes IS NOT NULL');
    const items=rows.flatMap(row=>
      parseJson<AdminChange[]>(row.admin_changes,[]).map(entry=>({
        _id:row.id,
        target:row.email,
        actor:entry.actorEmail??entry.actor,
        entry,
      }))
    ).sort((a,b)=>Date.parse(b.entry.at??'')-Date.parse(a.entry.at??''));
    const offset=(page-1)*25;
    res.json({rows:items.slice(offset,offset+25),more:items.length>offset+25});
  });

  return routes;
}
