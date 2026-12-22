import {createHmac,timingSafeEqual} from 'node:crypto';
import express,{Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import type {Pool,RowDataPacket} from 'mysql2/promise';
import {z} from 'zod';
import {billingPlans,type BillingPlan} from '../../shared/billing.js';
import {exportPolicies,type ExportTier,type MediaLimits} from '../../shared/export-policy.js';
import {isRazorpayHostedUrl,isReasonableEpoch} from './security.js';

const planKey=z.enum(['web-creator','web-studio']);
const subId=z.string().regex(/^sub_[a-zA-Z0-9]+$/);
const paymentId=z.string().regex(/^pay_[a-zA-Z0-9]+$/);
const hostedUrl=z.url().refine(isRazorpayHostedUrl);
const subscription=z.object({
  id:subId,plan_id:z.string(),status:z.enum(['created','authenticated','active','pending','halted','cancelled','completed','expired','paused','resumed']),
  current_end:z.number().int().positive().nullish(),short_url:hostedUrl.nullish(),has_scheduled_changes:z.boolean().optional(),
});
const payment=z.object({id:paymentId,subscription_id:subId.nullish(),amount:z.number().int().positive(),currency:z.literal('INR'),status:z.literal('captured'),
  created_at:z.number().int().positive(),invoice_id:z.string().regex(/^inv_[a-zA-Z0-9]+$/).nullish()});
type SubRow=RowDataPacket & {providerId:string;plan:z.infer<typeof planKey>;status:string;checkoutUrl:string;paidThrough:Date|null;owner_id:string};
const active="(status NOT IN ('cancelled','completed','expired') OR paid_through>UTC_TIMESTAMP(3))";
const subscriptionColumns='provider_id AS providerId,plan,status,checkout_url AS checkoutUrl,paid_through AS paidThrough,cancel_scheduled AS cancelScheduled';
const recurring=new Set(['subscription.authenticated','subscription.activated','subscription.charged','subscription.pending',
  'subscription.halted','subscription.cancelled','subscription.completed','subscription.paused','subscription.resumed','subscription.updated']);

export async function mysqlPaidTier(pool:Pool,owner:string):Promise<'free'|'web-creator'|'web-studio'>{
  const [rows]=await pool.execute<(RowDataPacket & {plan:'web-creator'|'web-studio'})[]>(`SELECT plan FROM mysql_subscriptions
    WHERE owner_id=? AND paid_through>UTC_TIMESTAMP(3) AND plan IN ('web-creator','web-studio')
    ORDER BY plan='web-studio' DESC LIMIT 1`,[owner]);
  return rows[0]?.plan??'free';
}

export function resolveAccountTier(role:string,paidTier:ExportTier,adminWebPlan?:string|null):ExportTier{
  if(role==='admin') return 'web-studio';
  if(paidTier==='web-studio' || adminWebPlan==='web-studio') return 'web-studio';
  if(paidTier==='web-creator' || adminWebPlan==='web-creator') return 'web-creator';
  return 'free';
}

export async function mysqlMediaLimits(pool:Pool,user:{id:string;role:string;admin_web_plan?:string|null}):Promise<MediaLimits>{
  if(user.role==='admin') return {tier:'web-studio',clipSeconds:exportPolicies['web-studio'].clipSeconds};
  const paid=await mysqlPaidTier(pool,user.id);
  const tier=resolveAccountTier(user.role,paid,user.admin_web_plan);
  return {tier,clipSeconds:exportPolicies[tier].clipSeconds};
}

export function mysqlBilling(pool:Pool,env:NodeJS.ProcessEnv){
  const plans={'web-creator':env.RAZORPAY_WEB_CREATOR_PLAN_ID,'web-studio':env.RAZORPAY_WEB_STUDIO_PLAN_ID};
  const webhookSecret=env.RAZORPAY_WEBHOOK_SECRET;
  const keyId=env.RAZORPAY_KEY_ID??'';
  const mode:'live'|'test'|undefined=keyId.startsWith('rzp_live_')?'live':keyId.startsWith('rzp_test_')?'test':undefined;
  const configured=Boolean(mode&&env.RAZORPAY_KEY_SECRET&&webhookSecret);
  const available=(key:BillingPlan)=> configured && (key==='web-creator'||key==='web-studio') && /^plan_[a-zA-Z0-9]+$/.test(plans[key]??'');
  const catalog=(Object.keys(billingPlans) as BillingPlan[]).map(key=>({key,...billingPlans[key],available:available(key),mode}));
  const routes=Router();
  const webhooks=Router();
  const billingActionRate=rateLimit({windowMs:15*60_000,limit:15,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many billing requests. Try again shortly.'}});
  const webhookRate=rateLimit({windowMs:60_000,limit:120,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many webhook requests'}});
  async function request(path:string,body?:object){
    const response=await fetch('https://api.razorpay.com/v1'+path,{
      method:body?'POST':'GET',headers:{Authorization:'Basic '+Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64'),
        'Content-Type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(8000),
    });
    if(!response.ok) throw new Error('Razorpay API request failed');
    return await response.json() as unknown;
  }
  routes.get('/',async(_req,res)=>{
    const owner=res.locals.account.id;
    const [[subscriptions],[payments]]=await Promise.all([
      pool.execute(`SELECT ${subscriptionColumns} FROM mysql_subscriptions WHERE owner_id=? AND ${active} ORDER BY created_at DESC`,[owner]),
      pool.execute(`SELECT p.provider_id AS providerId,s.plan,p.amount,p.currency,p.paid_at AS paidAt,
        p.invoice_id IS NOT NULL AS hasReceipt FROM mysql_subscription_payments p JOIN mysql_subscriptions s
        ON s.provider_id=p.subscription_id WHERE s.owner_id=? ORDER BY p.paid_at DESC LIMIT 100`,[owner]),
    ]);
    res.json({catalog,subscriptions,payments});
  });
  routes.post('/checkout',billingActionRate,async(req,res)=>{
    const {plan}=z.object({plan:planKey}).strict().parse(req.body);
    if(!available(plan)){res.status(503).json({error:'Razorpay checkout is unavailable'});return;}
    if(!res.locals.account.email_verified_at){res.status(403).json({error:'Verify your email before starting checkout'});return;}
    const owner=res.locals.account.id;
    const connection=await pool.getConnection();
    const lock='captionroom:checkout:'+owner;
    let locked=false;
    try{
      const [locks]=await connection.execute<(RowDataPacket & {acquired:number})[]>('SELECT GET_LOCK(?,3) AS acquired',[lock]);
      locked=locks[0]?.acquired===1;
      if(!locked){res.status(409).json({error:'A checkout is already in progress'});return;}
      const [rows]=await connection.execute<SubRow[]>(`SELECT ${subscriptionColumns} FROM mysql_subscriptions
        WHERE owner_id=? AND ${active} ORDER BY created_at DESC LIMIT 1`,[owner]);
      const current=rows[0];
      if(current){
        const remote=subscription.parse(await request('/subscriptions/'+current.providerId));
        await connection.execute('UPDATE mysql_subscriptions SET status=? WHERE provider_id=? AND status=?',
          [remote.status,current.providerId,current.status]);
        if(current.plan===plan&&remote.status==='created'&&isRazorpayHostedUrl(current.checkoutUrl)){
          res.json({url:current.checkoutUrl,key:env.RAZORPAY_KEY_ID,subscriptionId:current.providerId});return;
        }
        if(!['cancelled','completed','expired'].includes(remote.status)||(current.paidThrough&&current.paidThrough>new Date())){
          res.status(409).json({error:'You already have a web subscription'});return;
        }
      }
      const ref=plans[plan]!;
      z.object({period:z.literal('monthly'),interval:z.literal(1),item:z.object({
        currency:z.literal('INR'),amount:z.literal(billingPlans[plan].rupees*100),
      })}).parse(await request('/plans/'+ref));
      const remote=subscription.parse(await request('/subscriptions',{
        plan_id:ref,total_count:12,quantity:1,customer_notify:true,expire_by:Math.floor(Date.now()/1000)+1800,
      }));
      if(remote.plan_id!==ref||!remote.short_url) throw new Error('Invalid checkout response');
      await connection.execute(`INSERT INTO mysql_subscriptions (provider_id,owner_id,plan,provider_plan_id,checkout_url,status)
        VALUES (?,?,?,?,?,?)`,[remote.id,owner,plan,ref,remote.short_url,remote.status]);
      res.json({url:remote.short_url,key:env.RAZORPAY_KEY_ID,subscriptionId:remote.id});
    }finally{
      try{if(locked) await connection.execute('SELECT RELEASE_LOCK(?)',[lock]);}
      finally{connection.release();}
    }
  });
  routes.post('/cancel',billingActionRate,async(req,res)=>{
    if(!configured){res.status(503).json({error:'Razorpay checkout is unavailable'});return;}
    const {id}=z.object({id:subId}).strict().parse(req.body);
    const [rows]=await pool.execute<SubRow[]>(`SELECT ${subscriptionColumns} FROM mysql_subscriptions WHERE provider_id=? AND owner_id=?`,
      [id,res.locals.account.id]);
    const row=rows[0];
    if(!row){res.status(404).json({error:'Subscription unavailable'});return;}
    const defer=Boolean(row.paidThrough&&row.paidThrough>new Date());
    const remote=subscription.parse(await request('/subscriptions/'+id+'/cancel',{cancel_at_cycle_end:defer}));
    await pool.execute('UPDATE mysql_subscriptions SET status=?,cancel_scheduled=? WHERE provider_id=? AND status=?',
      [remote.status,defer,id,row.status]);
    res.json({});
  });
  routes.get('/payments/:id/receipt',async(req,res)=>{
    const [rows]=await pool.execute<(RowDataPacket & {invoice_id:string|null})[]>(`SELECT p.invoice_id FROM mysql_subscription_payments p
      JOIN mysql_subscriptions s ON s.provider_id=p.subscription_id WHERE p.provider_id=? AND s.owner_id=?`,
      [paymentId.parse(req.params.id),res.locals.account.id]);
    const invoice=rows[0]?.invoice_id;
    if(!configured||!invoice){res.status(404).json({error:'Receipt unavailable'});return;}
    const {short_url}=z.object({short_url:hostedUrl}).parse(await request('/invoices/'+invoice));
    res.json({url:short_url});
  });
  webhooks.post('/razorpay/webhook',webhookRate,express.raw({type:'application/json',limit:'256kb'}),async(req,res)=>{
    const signature=req.get('X-Razorpay-Signature')??'';
    if(!configured||!webhookSecret||!Buffer.isBuffer(req.body)||!/^[a-f0-9]{64}$/i.test(signature)||
      !timingSafeEqual(createHmac('sha256',webhookSecret).update(req.body).digest(),Buffer.from(signature,'hex'))){
      res.status(401).json({error:'Invalid webhook signature'});return;
    }
    let decoded:unknown;
    try{decoded=JSON.parse(req.body.toString('utf8'));}
    catch{res.status(400).json({error:'Invalid webhook payload'});return;}
    const event=z.object({event:z.string().max(100),created_at:z.number().int().positive(),payload:z.object({
      subscription:z.object({entity:subscription}).optional(),payment:z.object({entity:z.unknown()}).optional(),
    })}).parse(decoded);
    if(!isReasonableEpoch(event.created_at,366,1)){res.status(400).json({error:'Invalid webhook timestamp'});return;}
    const entity=event.payload.subscription?.entity;
    if(!entity||!recurring.has(event.event)){res.json({ok:true});return;}
    const connection=await pool.getConnection();
    try{
      await connection.beginTransaction();
      const [rows]=await connection.execute<SubRow[]>(`SELECT ${subscriptionColumns} FROM mysql_subscriptions
        WHERE provider_id=? AND provider_plan_id=? FOR UPDATE`,[entity.id,entity.plan_id]);
      const row=rows[0];
      if(row){
        if(event.event==='subscription.charged'){
          const charge=payment.parse(event.payload.payment?.entity);
          if(charge.subscription_id && charge.subscription_id!==entity.id) throw new Error('Mismatched subscription charge');
          if(charge.amount!==billingPlans[row.plan].rupees*100||!entity.current_end||!isReasonableEpoch(entity.current_end,1,45,event.created_at*1000)){
            throw new Error('Invalid subscription charge');
          }
          await connection.execute(`INSERT INTO mysql_subscription_payments (provider_id,subscription_id,amount,currency,paid_at,invoice_id)
            VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE provider_id=provider_id`,
            [charge.id,entity.id,charge.amount,charge.currency,new Date(charge.created_at*1000),charge.invoice_id??null]);
          const paidThrough=new Date(entity.current_end*1000);
          if(!row.paidThrough||paidThrough>row.paidThrough)
            await connection.execute('UPDATE mysql_subscriptions SET paid_through=? WHERE provider_id=?',[paidThrough,entity.id]);
        }
        await connection.execute(`UPDATE mysql_subscriptions SET status=?,event_time=?,cancel_scheduled=COALESCE(?,cancel_scheduled)
          WHERE provider_id=? AND event_time<=? AND status NOT IN ('cancelled','completed','expired')`,
          [entity.status,event.created_at,entity.has_scheduled_changes??null,entity.id,event.created_at]);
      }
      await connection.commit();
    }catch(error){await connection.rollback();throw error;}
    finally{connection.release();}
    res.json({ok:true});
  });
  return {routes,webhooks};
}
