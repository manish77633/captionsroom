import {createHash, randomBytes} from 'node:crypto';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express, {type Request, type Response} from 'express';
import {rateLimit} from 'express-rate-limit';
import helmet from 'helmet';
import mysql, {type ResultSetHeader, type RowDataPacket} from 'mysql2/promise';
import nodemailer from 'nodemailer';
import {z} from 'zod';
import {safeReturnPath} from '../../shared/auth-destination.js';
import {mysqlProjects} from './mysql-projects.js';
import {mysqlGeneration,mysqlGenerationLimit,mysqlGenerationUsage} from './mysql-generation.js';
import {mysqlBilling,mysqlMediaLimits} from './mysql-billing.js';
import {ensureMysqlSettingsTable,mysqlAdmin,readMysqlTemplateOrder,syncEnvAdmin} from './mysql-admin.js';
import {mysqlGoogle} from './mysql-google.js';
import {API_PERMISSIONS_POLICY, apiHelmetOptions, DUMMY_PASSWORD_HASH, hasControlChars} from './security.js';

const optionalNonEmpty=(value:unknown)=>typeof value==='string' && !value.trim()?undefined:value;
const env=z.object({
  DATABASE_URL:z.url().refine(value=>new URL(value).protocol==='mysql:'),
  FRONTEND_URL:z.url(), SMTP_URL:z.url(), MAIL_FROM:z.string().min(1),
  PORT:z.coerce.number().int().min(1).max(65535).default(5000),
  TRUST_PROXY_HOPS:z.coerce.number().int().min(0).max(3).default(0),
  DEEPGRAM_API_KEY:z.string().trim().optional(),
  GOOGLE_CLIENT_ID:z.string().trim().optional(), GOOGLE_CLIENT_SECRET:z.string().trim().optional(),
  GOOGLE_AUTH_ENABLED:z.enum(['0','1']).default('0'),
  MONTHLY_GENERATION_MINUTES:z.coerce.number().int().min(0).max(300).default(5),
  ADMIN_EMAIL:z.preprocess(optionalNonEmpty,z.email().max(254).transform(value=>value.toLowerCase()).optional()),
  ADMIN_PASSWORD:z.preprocess(optionalNonEmpty,z.string().min(8).max(72).refine(value=>Buffer.byteLength(value)<=72).optional()),
}).parse(process.env);
const config=new URL(env.DATABASE_URL);
const pool=mysql.createPool({
  host:config.hostname==='localhost'?'127.0.0.1':config.hostname,
  port:Number(config.port||3306), user:decodeURIComponent(config.username), password:decodeURIComponent(config.password),
  database:decodeURIComponent(config.pathname.slice(1)), connectionLimit:4, connectTimeout:5000, timezone:'Z',
});
const origin=new URL(env.FRONTEND_URL).origin;
const smtp=nodemailer.createTransport(env.SMTP_URL);
const makeId=()=>randomBytes(12).toString('hex');
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const sessionAge=7*24*60*60*1000;
const cookieName='cr_mysql_session';
const cookie=(res:Response)=>({httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:res.locals.cookiePath??'/api'});
const email=z.email().max(254).transform(value=>value.toLowerCase());
const password=z.string().max(72).refine(value=>Buffer.byteLength(value)<=72);
const credentials=z.object({email,password,returnTo:z.string().max(512).optional(),challenge:z.string().max(2048).optional()}).strict();
const displayName=z.string().trim().min(1).max(100).refine(value=>!hasControlChars(value),'Invalid characters in name');

interface AccountRow extends RowDataPacket {
  id:string; email:string; name:string; password_hash?:string; role:string; admin_web_plan:string|null; session_version:number;
  google_subject:string|null; picture:string|null;
  email_verified_at:Date|null; email_verification_delivered_at:Date|null;
  created_at:Date; last_seen_at:Date|null; storage_limit:number; job_limit:number;
}

const app=express();
const billing=mysqlBilling(pool,process.env);
app.disable('x-powered-by');
app.set('trust proxy',env.TRUST_PROXY_HOPS || false);
app.use(helmet(apiHelmetOptions));
app.use('/api',(_req,res,next)=>{
  res.set('Cache-Control','no-store');
  res.set('Permissions-Policy',API_PERMISSIONS_POLICY);
  next();
});
const globalApiRate=rateLimit({windowMs:60_000,limit:240,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many requests'}});
const refreshRate=rateLimit({windowMs:15*60_000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many session refresh requests'}});
app.use('/api',globalApiRate);
app.use('/api/billing',billing.webhooks);
app.use((req,res,next)=>{
  // Only caption-editor saves need a 2 MiB body; keep all other routes tight at 100 KiB.
  if(req.method==='PUT' && /^\/api(?:\/tab\/[a-f0-9]{32})?\/projects\/[a-f0-9]{24}\/local-editor$/.test(req.path)){
    express.json({limit:'2mb'})(req,res,next);
    return;
  }
  express.json({limit:'100kb'})(req,res,next);
});
app.use(cookieParser());
app.get('/api/health',async(_req,res)=>{
  await pool.query('SELECT 1 FROM users LIMIT 1');
  await pool.query('SELECT 1 FROM sessions LIMIT 1');
  res.json({status:'ok'});
});
const routes=express.Router();
app.use('/api/tab/:tab',(req,res,next)=>{
  const tab=req.params.tab;
  if(typeof tab!=='string' || !/^[a-f0-9]{32}$/.test(tab)){res.status(404).json({error:'Not found'});return;}
  res.locals.tab=tab;
  res.locals.cookiePath='/api/tab/'+tab;
  next();
},routes);
app.use('/api',routes);
routes.use((req,res,next)=>{
  if(!['GET','HEAD'].includes(req.method) && req.get('Origin')!==origin){
    res.status(403).json({error:'Request origin is not allowed'});return;
  }
  next();
});

async function openSession(req:Request,res:Response,user:Pick<AccountRow,'id'|'session_version'>){
  const token=randomBytes(32).toString('base64url');
  const connection=await pool.getConnection();
  try{
    await connection.beginTransaction();
    const previous=req.cookies[cookieName];
    if(typeof previous==='string') await connection.execute('DELETE FROM sessions WHERE token_hash=? AND tab <=> ?',
      [hash(previous),res.locals.tab??null]);
    await connection.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3) LIMIT 100');
    await connection.execute('INSERT INTO sessions (id,user_id,token_hash,version,tab,expires_at) VALUES (?,?,?,?,?,?)',
      [makeId(),user.id,hash(token),user.session_version,res.locals.tab??null,new Date(Date.now()+sessionAge)]);
    // Keep at most 20 active sessions per user to prevent unbounded session growth.
    await connection.execute(`DELETE FROM sessions WHERE user_id=? AND id NOT IN (
      SELECT id FROM (SELECT id FROM sessions WHERE user_id=? ORDER BY expires_at DESC LIMIT 20) keep_sessions
    )`,[user.id,user.id]);
    await connection.commit();
  }catch(error){await connection.rollback();throw error;}
  finally{connection.release();}
  res.cookie(cookieName,token,{...cookie(res),maxAge:sessionAge});
}

async function signedIn(req:Request,res:Response){
  const token=req.cookies[cookieName];
  if(typeof token!=='string') return;
  const [rows]=await pool.execute<AccountRow[]>(`SELECT u.id,u.email,u.name,u.role,u.admin_web_plan,u.session_version,u.email_verified_at,u.google_subject,u.picture,
    u.email_verification_delivered_at,u.created_at,u.last_seen_at,u.storage_limit,u.job_limit
    FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.tab <=> ?
    AND s.expires_at>UTC_TIMESTAMP(3) AND u.disabled=FALSE AND s.version=u.session_version`,
    [hash(token),res.locals.tab??null]);
  return rows[0];
}

async function sendVerification(userId:string,address:string){
  const token=randomBytes(32).toString('hex'), digest=hash(token);
  const [updated]=await pool.execute<ResultSetHeader>(`UPDATE users SET email_verification_hash=?,
    email_verification_sent_at=UTC_TIMESTAMP(3),email_verification_expires_at=UTC_TIMESTAMP(3)+INTERVAL 30 MINUTE,
    email_verification_delivered_at=NULL WHERE id=? AND email_verified_at IS NULL AND
    (email_verification_sent_at IS NULL OR email_verification_sent_at<=UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE)`,[digest,userId]);
  if(!updated.affectedRows) return false;
  try{
    await smtp.sendMail({from:env.MAIL_FROM,to:address,subject:'Verify your Captionroom email',
      text:'Confirm your email within 30 minutes: '+origin+'/verify-email?token='+token});
    await pool.execute('UPDATE users SET email_verification_delivered_at=UTC_TIMESTAMP(3) WHERE id=? AND email_verification_hash=?',[userId,digest]);
    return true;
  }catch(error){
    await pool.execute(`UPDATE users SET email_verification_hash=NULL,email_verification_expires_at=NULL,
      email_verification_sent_at=NULL WHERE id=? AND email_verification_hash=?`,[userId,digest]);
    throw error;
  }
}

const authRate=rateLimit({windowMs:15*60_000,limit:30,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many authentication attempts'}});
const signupRate=rateLimit({windowMs:15*60_000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many signup attempts'}});
routes.use(mysqlGoogle(pool,{clientId:env.GOOGLE_AUTH_ENABLED==='1'?env.GOOGLE_CLIENT_ID:undefined,
  clientSecret:env.GOOGLE_CLIENT_SECRET,origin,limit:authRate,openSession}));
routes.post('/auth/signup',signupRate,async(req,res)=>{
  const fields=credentials.extend({name:displayName,password:password.refine(value=>value.length>=10)}).strict().parse(req.body);
  const user={id:makeId(),session_version:0};
  try{
    await pool.execute('INSERT INTO users (id,email,name,password_hash,last_seen_at) VALUES (?,?,?,?,UTC_TIMESTAMP(3))',
      [user.id,fields.email,fields.name,await bcrypt.hash(fields.password,12)]);
  }catch(error){
    if((error as {code?:string}).code!=='ER_DUP_ENTRY') throw error;
    res.status(409).json({error:'That email is already registered'});return;
  }
  await openSession(req,res,user);
  res.status(201).json({name:fields.name,redirectTo:'/account'});
});
routes.post('/auth/login',authRate,async(req,res)=>{
  const fields=credentials.parse(req.body);
  if(env.ADMIN_EMAIL && fields.email===env.ADMIN_EMAIL) await adminSyncReady;
  const [users]=await pool.execute<AccountRow[]>(
    'SELECT id,name,role,password_hash,session_version FROM users WHERE email=? AND disabled=FALSE',[fields.email]);
  const user=users[0];
  const passwordValid=await bcrypt.compare(fields.password,user?.password_hash??DUMMY_PASSWORD_HASH);
  if(!user?.password_hash || !passwordValid){
    res.status(401).json({error:'Email or password is incorrect'});return;
  }
  await openSession(req,res,user);
  await pool.execute('UPDATE users SET last_seen_at=UTC_TIMESTAMP(3) WHERE id=?',[user.id]);
  res.json({name:user.name,role:user.role,redirectTo:safeReturnPath(fields.returnTo,user.role)??(user.role==='admin'?'/admin':'/account')});
});
routes.post('/auth/logout',async(req,res)=>{
  const token=req.cookies[cookieName];
  if(typeof token==='string') await pool.execute('DELETE FROM sessions WHERE token_hash=? AND tab <=> ?',[hash(token),res.locals.tab??null]);
  res.clearCookie(cookieName,cookie(res)).json({});
});
routes.post('/auth/refresh',refreshRate,async(req,res)=>{
  const user=await signedIn(req,res);
  if(!user){res.status(401).json({error:'Session expired'});return;}
  await openSession(req,res,user);
  res.json({});
});
routes.post('/auth/verify-email',authRate,async(req,res)=>{
  const {token}=z.object({token:z.string().regex(/^[a-f0-9]{64}$/)}).strict().parse(req.body);
  const [result]=await pool.execute<ResultSetHeader>(`UPDATE users SET email_verified_at=UTC_TIMESTAMP(3),
    email_verification_hash=NULL,email_verification_expires_at=NULL,email_verification_sent_at=NULL WHERE
    email_verification_hash=? AND email_verification_expires_at>UTC_TIMESTAMP(3) AND disabled=FALSE`,[hash(token)]);
  if(!result.affectedRows){res.status(400).json({error:'This verification link is invalid, expired, or already used'});return;}
  res.json({ok:true});
});
routes.post('/account/verification',authRate,async(req,res)=>{
  const user=await signedIn(req,res);
  if(!user){res.status(401).json({error:'Sign in required'});return;}
  if(user.email_verified_at){res.status(409).json({error:'Email already verified'});return;}
  if(!await sendVerification(user.id,user.email)){res.status(429).json({error:'Wait a minute before sending another email'});return;}
  res.json({ok:true});
});
routes.get('/account',async(req,res)=>{
  const user=await signedIn(req,res);
  if(!user){res.status(401).json({error:'Sign in required'});return;}
  res.json({
    name:user.name,email:user.email,role:user.role,picture:user.picture??undefined,googleAccount:Boolean(user.google_subject),
    createdAt:user.created_at,lastSeen:user.last_seen_at,
    verificationRequired:user.role!=='admin' && !user.email_verified_at,verificationEmailSentAt:user.email_verification_delivered_at,
    accountPreview:true,previewOwner:user.id,mediaLimits:await mysqlMediaLimits(pool,user),
    generation:await mysqlGenerationUsage(pool,user.id,await mysqlGenerationLimit(pool,user.id,env.MONTHLY_GENERATION_MINUTES),false,user.role==='admin'),
    storageLimit:user.storage_limit,jobLimit:user.job_limit,templates:[],bytes:0,sourceBytes:0,
    previewBytes:0,exportBytes:0,pendingBytes:0,jobs:0,activeJobs:0,
  });
});
const requireAccount:express.RequestHandler=async(req,res,next)=>{
  const account=await signedIn(req,res);
  if(!account){res.status(401).json({error:'Sign in required'});return;}
  res.locals.account=account;
  next();
};
routes.get('/template-order',async(_req,res)=>{
  res.set('Cache-Control','no-store').json(await readMysqlTemplateOrder(pool));
});
const requireAdmin:express.RequestHandler=(_req,res,next)=>{
  if(res.locals.account?.role!=='admin'){res.status(403).json({error:'Administrator access required'});return;}
  next();
};
routes.use('/projects',requireAccount,mysqlGeneration(pool,env.DEEPGRAM_API_KEY,env.MONTHLY_GENERATION_MINUTES),mysqlProjects(pool,account=>mysqlMediaLimits(pool,account)));
routes.use('/clipper',requireAccount,mysqlGeneration(pool,env.DEEPGRAM_API_KEY,0,true));
routes.use('/billing',requireAccount,billing.routes);
routes.use('/admin',requireAccount,requireAdmin,mysqlAdmin(pool,{freeMinutes:env.MONTHLY_GENERATION_MINUTES,env:process.env}));
routes.use((_req,res)=>res.status(404).json({error:'This feature is unavailable on the MySQL account service'}));
app.use((error:unknown,_req:Request,res:Response,_next:express.NextFunction)=>{
  if(error instanceof z.ZodError){res.status(400).json({error:'Check the information you entered'});return;}
  const info=error as {status?:number;type?:string;code?:string};
  if(error instanceof SyntaxError || info.status===400){res.status(400).json({error:'Invalid request'});return;}
  if(info.status===413 || info.type==='entity.too.large'){res.status(413).json({error:'Request body is too large'});return;}
  console.error('Captionroom MySQL API request failed:',info.code??'request error');
  res.status(503).json({error:'Account service temporarily unavailable'});
});

const adminSyncReady=Promise.all([
  syncEnvAdmin(pool,env.ADMIN_EMAIL,env.ADMIN_PASSWORD).catch(error=>{
    console.error('Captionroom MySQL API: failed to sync admin account:',(error as {code?:string}).code??'error');
  }),
  ensureMysqlSettingsTable(pool).catch(error=>{
    console.error('Captionroom MySQL API: failed to ensure mysql_settings:',(error as {code?:string}).code??'error');
  }),
]);
app.listen(env.PORT,'0.0.0.0',()=>console.info('Captionroom MySQL API listening on '+env.PORT));
