import {clipperMediaLimits,clipperMonthlyMinutes} from '../../shared/clipper-plan.js';
import {Readable, Transform} from 'node:stream';
import {createWriteStream} from 'node:fs';
import {mkdir,rm,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pipeline} from 'node:stream/promises';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import pino from 'pino';
import { z } from 'zod';
import { Queue } from 'bullmq';
import { Types,type QueryFilter } from 'mongoose';
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import nodemailer from 'nodemailer';
import {lookup} from 'node:dns/promises';
import { onboardingList, replaceRetiredOnboardingMedia, starterVideos } from "../../shared/onboarding.js";
import { User, Session, Project, Processing, OnboardingCatalog, TemplateOrderConfig, ExportPurchase, Subscription, SubscriptionPayment } from '../../shared/db.js';
import { storageEnv, redisConnection } from '../../shared/config.js';
import { storageClient } from '../../shared/storage.js';
import {accountStorageUsage as usage,acquireAccountQuota,releaseAccountQuota} from '../../shared/account-storage.js';
import {billingPlans,freeMonthlyGenerationMinutes} from '../../shared/billing.js';
import {clipDurationError,exportAllowed,exportPolicies,mp4ExportPricePaise} from '../../shared/export-policy.js';
import { captionSchema, defaultStyle, editorSchema, language, exportSettings, queues, styleSchema, type QueueName } from '../../shared/editor.js';
import { subtitleFile } from '../../shared/subtitles.js';
import {
  multipartPartSize, multipartThreshold, completionSchema, uploadTokenSchema, uploadFields,
  stageMultipart, signedParts, discardUpload, headUpload, confirmMultipart,
} from './uploads.js';
import { addProcessingJob, scheduleProjectCleanup, startMaintenance, type JobQueues } from './maintenance.js';
import { billingEnv, createBilling } from './billing.js';
import {resolveTemplateOrder,templateOrderSchema} from '../../shared/template-order.js';
import {purgeAccountMedia} from './account-purge.js';
import { AuditEvent } from './audit-event.js';
import { safeReturnPath } from '../../shared/auth-destination.js';
import {localRenderAccessHeader,readLocalRenderAccess} from './local-render-access.js';
import {API_PERMISSIONS_POLICY, apiHelmetOptions, decodeReturnTo, DUMMY_PASSWORD_HASH, safeEqualStrings} from './security.js';
const localMediaKeySchema=z.string().regex(/^[a-f0-9]{24}:v1:[a-f0-9]{64}$/);
const localExportDirectory=resolve('storage/account-preview/exports');

export const envSchema = storageEnv.extend({
  FRONTEND_URL:z.url(), JWT_ACCESS_SECRET:z.string().min(32), JWT_REFRESH_SECRET:z.string().min(32),
  NODE_ENV:z.enum(['development','test','production']).default('development'),
  PORT:z.coerce.number().int().min(1).default(5000),
  MAX_UPLOAD_SIZE_MB:z.coerce.number().int().min(1).max(1024).default(256),
  SIGNED_URL_EXPIRY_SECONDS:z.coerce.number().int().min(60).max(3600).default(900),
  TURNSTILE_SECRET_KEY:z.string().optional(),
  SMTP_URL:z.string().optional(), MAIL_FROM:z.string().optional(),
  MONTHLY_GENERATION_MINUTES:z.coerce.number().int().positive().default(freeMonthlyGenerationMinutes),
  GOOGLE_CLIENT_ID:z.string().trim().optional(), GOOGLE_CLIENT_SECRET:z.string().trim().optional(),
  LOCAL_CLIPPER_TRANSCRIPTION:z.enum(['0','1']).optional(),
  BROWSER_FIRST_MEDIA:z.enum(['0','1']).optional(),
  ...billingEnv.shape,
  TRUST_PROXY_HOPS:z.coerce.number().int().min(0).max(3).default(0),
});
type Env = z.infer<typeof envSchema>;
class HttpError extends Error {
  constructor(readonly status:number,message:string){super(message);}
}
const fail = (status:number,message:string):never => {throw new HttpError(status,message);};
const id = (value:unknown) => z.string().regex(/^[a-f0-9]{24}$/).parse(value);
const email = z.email().max(254).transform(v=>v.toLowerCase());
async function smtpTransport(connection:string){
  const url=new URL(connection);
  if(url.protocol==='smtps:' && url.hostname==='smtp.gmail.com' && (url.port==='' || url.port==='465')){
    const {address}=await lookup(url.hostname,{family:4});
    return nodemailer.createTransport({host:address,port:465,secure:true,tls:{servername:url.hostname},
      auth:{user:decodeURIComponent(url.username),pass:decodeURIComponent(url.password)},
      connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000});
  }
  url.searchParams.set('connectionTimeout','8000');
  url.searchParams.set('greetingTimeout','8000');
  url.searchParams.set('socketTimeout','10000');
  return nodemailer.createTransport(url.toString());
}
const disposableDomains=new Set(['mailinator.com','guerrillamail.com','tempmail.com','10minutemail.com','yopmail.com','trashmail.com','sharklasers.com']);
const password = z.string().min(10).max(72).refine(value => Buffer.byteLength(value) <= 72);
const name = z.string().trim().min(1).max(100);
const profileFields=z.object({
  phone:z.string().trim().max(32),language:z.string().trim().max(60),gender:z.string().trim().max(60),
  address1:z.string().trim().max(160),address2:z.string().trim().max(160),city:z.string().trim().max(100),
  state:z.string().trim().max(100),postalCode:z.string().trim().max(24),country:z.string().trim().max(100),
}).partial();
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
const mime = z.enum(['video/mp4','video/quicktime','video/webm']);
const projectList = 'name duration width height updatedAt thumbnail source preview bytes archivedAt localMediaKey';

export function createApp(env:Env,{accountPreview=false,mockMode=false}={}) {
  if(mockMode && env.NODE_ENV==='production') throw new Error('Mock authentication is unavailable in production');
  if(accountPreview && env.NODE_ENV==='production') throw new Error('Account preview requires development mode');
  const browserFirst = env.BROWSER_FIRST_MEDIA === '1' || (!accountPreview && env.BROWSER_FIRST_MEDIA !== '0');
  const localMediaMode = accountPreview || browserFirst;
  const app = express();
  const log = pino();
  const frontendUrl = new URL(env.FRONTEND_URL);
  const origin = frontendUrl.origin;
  function requestAudit(req:Request) {
    return {ip:req.ip?.slice(0,128),userAgent:req.get('User-Agent')?.slice(0,300)};
  }
  async function recordAudit(req:Request,actor:string,action:string,target:string,after?:object) {
    if(AuditEvent.db.readyState!==1) return;
    await AuditEvent.create({actor,action,target,after,at:new Date(),...requestAudit(req)})
      .catch(()=>log.error({action},'Audit event could not be recorded'));
  }
  const acceptedOrigins = new Set([origin]);
  if((accountPreview || env.NODE_ENV!=='production') && (frontendUrl.hostname==='localhost' || frontendUrl.hostname==='127.0.0.1')) {
    frontendUrl.hostname=frontendUrl.hostname==='localhost'?'127.0.0.1':'localhost';
    acceptedOrigins.add(frontendUrl.origin);
  }
  const bucket = env.R2_BUCKET_NAME;
  const billing = createBilling(env);
  type PlanAccount={role?:string;adminWebPlan?:string|null};
  const isAdmin=(account?:PlanAccount)=>account?.role==='admin';
  const adminMaxClipSeconds=36000;
  const adminUnlimitedSeconds=999_999*60;
  const effectiveWebTier=(account:PlanAccount,paid:'free'|'web-creator'|'web-studio')=>
    account.role==='admin' || account.adminWebPlan==='web-studio' || paid==='web-studio'?'web-studio' as const
      : account.adminWebPlan==='web-creator' || paid==='web-creator'?'web-creator' as const:'free' as const;
  const webTier=async(user:string,account:PlanAccount,now=new Date())=>
    effectiveWebTier(account,account.role==='admin'||account.adminWebPlan==='web-studio'
      ?'free':await billing.webTier(user,now,env.NODE_ENV==='production'));
  const exportFeeEnabled=!mockMode && (env.NODE_ENV==='production' || (env.NODE_ENV==='development' && billing.configured));
  const exportCheckoutAvailable=billing.configured && (env.NODE_ENV!=='production' || billing.mode==='live');
  async function mediaLimits(user:string,account:PlanAccount){
    if(isAdmin(account)) return {tier:'web-studio' as const,clipSeconds:adminMaxClipSeconds};
    const tier=await webTier(user,account);
    return {tier,clipSeconds:Math.min(exportPolicies[tier].clipSeconds,env.MAX_VIDEO_DURATION_SECONDS),
      ...(tier==='free' && exportFeeEnabled?{mp4PricePaise:mp4ExportPricePaise}:{})};
  }
  function requireClipDuration(duration:number,limit:number){
    const error=clipDurationError(duration,limit);
    if(error) fail(422,error);
  }
  const s3 = storageClient(env);
  const connection = {...redisConnection(env.REDIS_URL),maxRetriesPerRequest:1,commandTimeout:5000,enableOfflineQueue:false,
    ...(env.NODE_ENV!=='production'?{retryStrategy:(times:number)=>Math.min(times*1000,15000)}:{})};
  const queue = accountPreview ? undefined : Object.fromEntries(queues.map(kind=>[kind,new Queue(kind,{connection})])) as JobQueues;
  const loggedQueueError=new Set<string>();
  const queueDown=new Set<string>();
  const withQueueTimeout=<T,>(promise:Promise<T>,ms=1200):Promise<T>=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    return Promise.race([
      promise,
      new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(new Error('Queue timeout')),ms);}),
    ]).finally(()=>{if(timer) clearTimeout(timer);});
  };
  for (const q of Object.values(queue ?? {})) {
    q.on('error', err=>{
      queueDown.add(q.name);
      if(env.NODE_ENV!=='production' && loggedQueueError.has(q.name)) return;
      loggedQueueError.add(q.name);
      log.error({error:err.name,queue:q.name},'Queue connection failed');
    });
    const clientPromise=(q as {client?:Promise<{on?:(event:string,fn:()=>void)=>void}>}).client;
    if(clientPromise && typeof clientPromise.then==='function') {
      void clientPromise.then(client=>client?.on?.('ready',()=>{queueDown.delete(q.name);loggedQueueError.delete(q.name);})).catch(()=>{});
    }
  }
  const secure = env.NODE_ENV === 'production';
  const cookie = {httpOnly:true,secure,sameSite:'lax' as const,path:'/'};
  const tabId=z.string().regex(/^[a-f0-9]{32}$/);
  const authCookie=(res:Response)=>({...cookie,path:res.locals.authPath ?? '/'});
  const accessName=(res:Response)=>res.locals.authPath?'cr_tab_access':'cr_access';
  const refreshName=(res:Response)=>res.locals.authPath?'cr_tab_refresh':'cr_refresh';
  const accessAge = 15*60;
  const refreshAge = 7*24*3600;
  const signMedia = (key:string,inline=false) => getSignedUrl(s3,new GetObjectCommand({
    Bucket:bucket,Key:key,...(inline?{ResponseContentDisposition:'inline'}:{}),
  }),
    {expiresIn:env.SIGNED_URL_EXPIRY_SECONDS});
  const sessionKey = (token:string) => hash(env.JWT_REFRESH_SECRET + ':' + token);
  const refreshMatch=(req:Request,res:Response)=>({
    tokenHash:sessionKey(req.cookies[refreshName(res)] || ''),
    tab:res.locals.tab ?? null,
  });
  function logoutMatch(req:Request,res:Response) {
    const {tokenHash,tab}=refreshMatch(req,res);
    return {tab,$or:[{tokenHash},{previousTokenHash:tokenHash}]};
  }
  function writeAuthCookies(res:Response,id:string,userId:string,version:number,refresh:string) {
    res.cookie(accessName(res),jwt.sign({sid:id,version,tab:res.locals.tab,rotation:sessionKey(refresh)},env.JWT_ACCESS_SECRET,
      {subject:userId,algorithm:'HS256',expiresIn:accessAge}),{...authCookie(res),maxAge:accessAge*1000});
    res.cookie(refreshName(res),refresh,{...authCookie(res),maxAge:refreshAge*1000});
  }
  async function issue(res:Response,userId:string,version=0) {
    const refresh = randomBytes(48).toString('base64url');
    const session = await Session.create({user:userId,version,tab:res.locals.tab,tokenHash:sessionKey(refresh),expires:new Date(Date.now()+refreshAge*1000)});
    writeAuthCookies(res,String(session._id),userId,version,refresh);
  }
  async function replaceSession(req:Request,res:Response,userId:string,version?:number) {
    const previous=req.cookies[refreshName(res)];
    if(previous) await Session.deleteOne(logoutMatch(req,res));
    await issue(res,userId,version);
  }
  const auth = async (req:Request,res:Response,next:NextFunction) => {
    res.set('Cache-Control','private, no-store');
    let claims:jwt.JwtPayload;
    try { claims = jwt.verify(req.cookies[accessName(res)] || '',env.JWT_ACCESS_SECRET,{algorithms:['HS256']}) as jwt.JwtPayload; }
    catch { return fail(401,'Sign in to continue'); }
    if(claims.tab!==res.locals.tab) return fail(401,'Sign in to continue');
    const session = await Session.exists({_id:claims.sid,user:claims.sub,expires:{$gt:new Date()},
      ...(typeof claims.rotation==='string'?{tokenHash:claims.rotation}:{})});
    const user = session && await User.findOne({_id:claims.sub,disabled:false});
    if (!user || (claims.version ?? 0)!==(user.sessionVersion ?? 0)) return fail(401,'Sign in to continue');
    res.locals.user = user;
    next();
  };
  const owner = (res:Response) => String(res.locals.user._id);
  const admin = (_req:Request,res:Response,next:NextFunction) => {
    if(res.locals.user.role !== 'admin') return fail(403,'Administrator access required');
    next();
  };
  const findProject = async (req:Request,res:Response) =>
    await Project.findOne({_id:id(req.params.id),owner:owner(res),deleted:false}) ?? fail(404,'Project unavailable');
  const mediaProject = async (project:Awaited<ReturnType<typeof findProject>>) => {
    const localProject = localMediaMode;
    return {
      id:String(project._id),name:project.name,revision:project.revision,editor:project.editor,
      duration:project.duration,width:project.width,height:project.height,audio:project.audio,
      uploaded:Boolean(localProject ? project.localMediaKey : project.source),
      video:!localProject && project.preview ? await signMedia(project.preview) : null,
      ...(localProject ? {accountPreview:true,...(browserFirst?{browserProject:true}:{}),previewOwner:String(project.owner),localMediaKey:project.localMediaKey} : {}),
    };
  };
  async function withQuota<T>(res:Response,operation:()=>Promise<T>,user=owner(res),leaseMs=120_000) {
    const token=await acquireAccountQuota(user,leaseMs);
    if(!token) return fail(409,'Your account is handling another request. Try again.');
    try {
      return await operation();
    } finally {
      await releaseAccountQuota(user,token)
        .catch(()=>log.warn('Account quota lock could not be released'));
    }
  }
  async function generationUsage(user:string, credits: readonly {month?:Date|null;minutes?:number|null}[] = [], account:PlanAccount={}, now=new Date()) {
    const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
    const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
    const [month]=await Processing.aggregate<{usedSeconds:number;reservedSeconds:number;completed:number}>([
      {$match:{owner:new Types.ObjectId(user),kind:'transcription',createdAt:{$gte:start,$lt:end}}},
      {$group:{_id:null,
        usedSeconds:{$sum:{$cond:[{$gt:['$apiCalls',0]},{$ifNull:['$generationSeconds',0]},0]}},
        reservedSeconds:{$sum:{$cond:[{$and:['$active',{$not:[{$gt:['$apiCalls',0]}]}]},{$ifNull:['$generationSeconds',0]},0]}},
        completed:{$sum:{$cond:[{$eq:['$status','completed']},1,0]}}}},
    ]);
    return generationAllowance(user,credits,account,now,month?.usedSeconds,month?.reservedSeconds,month?.completed);
  }
  async function generationAllowance(user:string, credits:readonly {month?:Date|null;minutes?:number|null}[],account:PlanAccount,now:Date,
    usedSeconds=0,reservedSeconds=0,completed=0) {
    const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
    const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1));
    if(isAdmin(account)) {
      return {usedSeconds,reservedSeconds,completed,limitSeconds:adminUnlimitedSeconds,remainingSeconds:adminUnlimitedSeconds,resetsAt:end.toISOString(),unlimited:true};
    }
    const bonus = (credits ?? []).filter(credit=>credit.month?.getTime()===start.getTime()).reduce((sum,credit)=>sum+(credit.minutes ?? 0),0);
    const tier=await webTier(user,account,now);
    const limitSeconds=((tier==='free'?env.MONTHLY_GENERATION_MINUTES:billingPlans[tier].minutes)+bonus)*60;
    return {usedSeconds,reservedSeconds,completed,limitSeconds,remainingSeconds:Math.max(0,limitSeconds-usedSeconds-reservedSeconds),resetsAt:end.toISOString()};
  }
  async function enqueue(res:Response, project:string, kind:QueueName,snapshot:unknown,generationSeconds?:number,exportPurchase?:string) {
    let job;
    const create=()=>Processing.create({owner:owner(res),project,kind,snapshot,generationSeconds,exportPurchase});
    try {
      job=kind==='cleanup' ? await create() : await withQuota(res,async()=>{
        await jobLimit(res);
        if(!await Project.exists({_id:project,owner:owner(res),deleted:false})) return fail(404,'Project unavailable');
        if(generationSeconds!==undefined && !isAdmin(res.locals.user)){
          const user=owner(res);
          if(await Processing.exists({owner:user,kind:'transcription',active:true})) return fail(409,'A subtitle generation is already in progress');
          if(generationSeconds>(await generationUsage(user,res.locals.user.generationCredits,res.locals.user)).remainingSeconds) return fail(429,'Monthly subtitle generation allowance exceeded');
        }
        return create();
      });
    }
    catch (error) {
      if ((error as {code?:number}).code === 11000) return fail(409,'This operation is already queued');
      throw error;
    }
    try {
      if(queue && !(env.NODE_ENV!=='production' && queueDown.has(kind))) await withQueueTimeout(addProcessingJob(queue,kind,String(job._id)));
    } catch {
      log.warn({job:String(job._id),kind},'Processing is recorded and awaits queue recovery');
    }
    return {id:String(job._id),status:'queued'};
  }
  async function jobLimit(res:Response) {
    if(isAdmin(res.locals.user)) return;
    if(await Processing.countDocuments({owner:owner(res),active:true,kind:{$ne:'cleanup'}}) >= res.locals.user.jobLimit) {
      fail(429,'Your processing slots are in use');
    }
  }
  async function adminUsage() {
    const [jobs,projects]=await Promise.all([
      Processing.aggregate<{_id:{kind:string;status:string};count:number;tokens:number;calls:number;bytes:number}>([
        {$group:{_id:{kind:'$kind',status:'$status'},count:{$sum:1},tokens:{$sum:{$ifNull:['$apiTokens','$usage.totalTokenCount',0]}},
          calls:{$sum:{$ifNull:['$apiCalls',{$cond:['$usage',1,0]}]}},bytes:{$sum:'$bytes'}}},
      ]),
      Project.aggregate<{sourceBytes:number;previewBytes:number;pendingBytes:number}>([
        {$match:{deleted:false}},
        {$group:{_id:null,sourceBytes:{$sum:'$bytes'},
          previewBytes:{$sum:{$add:[{$ifNull:['$previewBytes',0]},{$ifNull:['$thumbnailBytes',0]}]}},
          pendingBytes:{$sum:{$cond:[{$gt:['$uploadExpires',new Date()]},{$ifNull:['$uploadBytes',0]},0]}}}},
      ]),
    ]);
    const {sourceBytes=0,previewBytes=0,pendingBytes=0}=projects[0] || {};
    const exportBytes=jobs.find(job=>job._id.kind==='render' && job._id.status==='completed')?.bytes || 0;
    return {jobs,sourceBytes,previewBytes,pendingBytes,exportBytes,storage:sourceBytes+previewBytes+exportBytes};
  }
  app.disable('x-powered-by');
  app.set('trust proxy',env.TRUST_PROXY_HOPS || false);
  app.use(helmet(apiHelmetOptions));
  app.use('/api',(_req,res,next)=>{
    res.set('Permissions-Policy',API_PERMISSIONS_POLICY);
    next();
  });
  const billingLimit=rateLimit({windowMs:15*60_000,limit:15,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many billing requests. Try again shortly.'}});
  const webhookLimit=rateLimit({windowMs:60_000,limit:120,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many webhook requests'}});
  const refreshLimit=rateLimit({windowMs:15*60_000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many session refresh requests'}});
  const transcribeLimit=rateLimit({windowMs:15*60_000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many subtitle generation requests. Try again shortly.'}});
  app.post('/api/billing/razorpay/webhook',webhookLimit,express.raw({type:'application/json',limit:'128kb'}),async(req,res)=>{
    if(!billing.configured) return fail(503,'Billing is unavailable');
    if(!Buffer.isBuffer(req.body) || !await billing.webhook(req.body,req.get('X-Razorpay-Signature') ?? ''))
      return fail(400,'Invalid webhook signature');
    res.sendStatus(204);
  });
  app.use('/api',(req,res,next)=>{
    const requestOrigin=req.headers.origin;
    const accepted=requestOrigin && acceptedOrigins.has(requestOrigin);
    if(accepted) {
      res.set('Access-Control-Allow-Origin',requestOrigin).set('Access-Control-Allow-Credentials','true').vary('Origin');
    }
    if (req.method === 'OPTIONS') {
      if(!accepted) return fail(403,'Origin rejected');
      res.set('Access-Control-Allow-Methods','GET, POST, PATCH, PUT, DELETE').set('Access-Control-Allow-Headers','Content-Type');
      return res.sendStatus(204);
    }
    if (!['GET','HEAD'].includes(req.method) && !accepted) return fail(403,'Origin rejected');
    next();
  });
  app.use('/api',rateLimit({windowMs:60000,limit:240,message:{error:'Too many requests'}}));
  app.use(express.json({limit:'4mb'}),cookieParser());
  app.get(['/api/health','/api/v1/health'], async (_req,res)=>{
    if(!browserFirst) await queue?.metadata.waitUntilReady();
    await Project.db.db!.admin().ping();
    res.json(accountPreview?{status:'ok',mode:'account-preview'}:{status:'ok'});
  });
  const routes = express.Router();
  app.use('/api/tab/:tab',(req,res,next)=>{
    const scope=tabId.parse(req.params.tab);
    res.locals.authPath='/api/tab/'+scope;
    res.locals.tab=scope;
    res.set('Cache-Control','private, no-store');
    next();
  },routes);
  app.use(['/api/v1','/api'],routes);
  if(env.NODE_ENV!=='production') routes.get('/dev/health',auth,admin,(_req,res)=>{
    res.set('Cache-Control','no-store').json({adapters:{
      accounts:accountPreview?'MOCK':'REAL',database:accountPreview?'MOCK':'REAL',
      queue:queue?'REAL':'MOCK',google:env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET?'REAL':'MOCK',
      storage:accountPreview?'MOCK':'REAL',razorpay:billing.configured?'REAL':'MOCK',
      email:env.SMTP_URL&&env.MAIL_FROM?'REAL':'MOCK',
    }});
  });
  const emailVerificationRequired=!mockMode && (env.NODE_ENV==='production' || Boolean(env.SMTP_URL && env.MAIL_FROM));
  const needsVerification=(user:{role?:string;googleSubject?:string|null;emailVerifiedAt?:Date|null})=>
    emailVerificationRequired && user.role!=='admin' && !user.googleSubject && !user.emailVerifiedAt;
  const requireVerifiedEmail=(res:Response)=>{
    if(needsVerification(res.locals.user)) fail(403,'Verify your email in Account settings to continue.');
  };
  const signupLimit=rateLimit({windowMs:15*60000,limit:10,message:{error:'Too many signup attempts'}});
  const verificationLimit=rateLimit({windowMs:15*60000,limit:10,message:{error:'Too many email verification attempts'}});
  async function sendVerification(userId:string){
    if(!env.SMTP_URL || !env.MAIL_FROM) return fail(503,'Verification email is unavailable');
    const token=randomBytes(32).toString('hex');
    const tokenHash=hash(token), now=new Date();
    const user=await User.findOneAndUpdate({_id:userId,disabled:false,emailVerifiedAt:null,
      $or:[{emailVerificationSentAt:null},{emailVerificationSentAt:{$lte:new Date(now.getTime()-60000)}}]},
      {$set:{emailVerificationHash:tokenHash,emailVerificationSentAt:now,emailVerificationExpires:new Date(now.getTime()+30*60000)},
        $unset:{emailVerificationDeliveredAt:1}});
    if(!user) return fail(429,'Wait a minute before requesting another verification email');
    try {
      await (await smtpTransport(env.SMTP_URL)).sendMail({from:env.MAIL_FROM,to:user.email,
        subject:'Verify your Captionroom email',text:'Confirm your email within 30 minutes: '+origin+'/verify-email?token='+token});
    } catch {
      await User.updateOne({_id:userId,emailVerificationHash:tokenHash},
        {$unset:{emailVerificationHash:1,emailVerificationSentAt:1,emailVerificationExpires:1}});
      return fail(503,'Verification email could not be sent. Try again from Account settings.');
    }
    await User.updateOne({_id:userId,emailVerificationHash:tokenHash},
      {$set:{emailVerificationDeliveredAt:new Date()}});
  }
  const slow = rateLimit({windowMs:15*60000,limit:30,message:{error:'Too many authentication attempts'}});
  const googleEnabled=Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const googleMock=mockMode&&!googleEnabled;
  const googleOrigin=(value:unknown)=>typeof value==='string' && acceptedOrigins.has(value)?value:origin;
  const googleCookie={...cookie,path:'/api/auth/google/callback'};
  const destination=(target:unknown,role:string)=>safeReturnPath(target,role) ?? (role==='admin'?'/admin':'/dashboard');
  routes.get('/auth/options',(_req,res)=>res.json({
    google:googleEnabled,...(googleEnabled && accountPreview?{googleOrigin:origin}:{}),
    ...(googleMock?{googleMock:true}:{}),
  }));
  routes.get('/auth/google',slow,(_req,res)=>{
    if(!googleEnabled) return fail(503,'Google sign-in is unavailable');
    const nonce=randomBytes(32).toString('base64url');
    const scope=res.locals.tab as string|undefined;
    const state=scope ? scope+'.'+nonce : nonce;
    const verifier=randomBytes(32).toString('base64url');
    const proof=scope ? 'cr_google_'+nonce : 'cr_google';
    const returnTo=safeReturnPath(_req.query.returnTo);
    const oauthOrigin=googleOrigin(_req.query.origin);
    const googleRedirect=oauthOrigin+'/api/auth/google/callback';
    res.cookie(proof,[state,verifier,encodeURIComponent(returnTo??''),encodeURIComponent(oauthOrigin)].join(':'),{...googleCookie,maxAge:600_000});
    const query=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID!,redirect_uri:googleRedirect,
      response_type:'code',scope:'openid email profile',state,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
    res.redirect('https://accounts.google.com/o/oauth2/v2/auth?'+query);
  });
  routes.get('/auth/google/callback',slow,async(req,res)=>{
    const presented=typeof req.query.state==='string'?req.query.state:'';
    const scoped=/^([a-f0-9]{32})\.([A-Za-z0-9_-]{43})$/.exec(presented);
    const proof=scoped?'cr_google_'+scoped[2]:'cr_google';
    const [state,verifier,returnTo='',storedOrigin='']=String(req.cookies[proof] ?? '').split(':');
    const oauthOrigin=googleOrigin([...acceptedOrigins].find(allowed=>encodeURIComponent(allowed)===storedOrigin));
    const googleRedirect=oauthOrigin+'/api/auth/google/callback';
    res.clearCookie(proof,googleCookie);
    const unsuccessful=(reason:string)=>res.redirect(oauthOrigin+'/login?google='+reason);
    if(!googleEnabled || !state || !verifier || !safeEqualStrings(presented,state) || typeof req.query.code!=='string')
      return unsuccessful('failed');
    try {
      const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(8000),
        body:new URLSearchParams({code:req.query.code,client_id:env.GOOGLE_CLIENT_ID!,client_secret:env.GOOGLE_CLIENT_SECRET!,
          redirect_uri:googleRedirect,grant_type:'authorization_code',code_verifier:verifier})});
      if(!tokenResponse.ok) {
        const result=await tokenResponse.json().catch(()=>null) as {error?:string}|null;
        return unsuccessful(result?.error==='invalid_client'?'configuration':'failed');
      }
      const token=z.object({access_token:z.string().min(1)}).parse(await tokenResponse.json());
      const profileResponse=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+token.access_token}});
      if(!profileResponse.ok) return unsuccessful('failed');
      const profile=z.object({sub:z.string().min(1).max(255),email,email_verified:z.literal(true),
        name:z.string().optional(),picture:z.url({protocol:/^https$/}).optional()}).parse(await profileResponse.json());
      let user=await User.findOne({googleSubject:profile.sub});
      if(!user){
        if(await User.exists({email:profile.email})) return unsuccessful('existing-account');
        try {
          user=await User.create({googleSubject:profile.sub,email:profile.email,emailVerifiedAt:new Date(),
            name:profile.name?.trim().slice(0,100)||profile.email.slice(0,100),picture:profile.picture});
        } catch(error) {
          if((error as {code?:number}).code!==11000) throw error;
          user=await User.findOne({googleSubject:profile.sub});
          if(!user) return unsuccessful('existing-account');
        }
      }
      if(user.disabled) return unsuccessful('failed');
      await User.updateOne({_id:user._id},{lastSeen:new Date(),picture:profile.picture});
      if(scoped) {
        res.locals.tab=scoped[1];
        res.locals.authPath='/api/tab/'+scoped[1];
      }
      await issue(res,String(user._id),user.sessionVersion);
      return res.redirect(oauthOrigin+destination(decodeReturnTo(returnTo),user.role));
    } catch {
      log.warn('Google sign-in could not be completed');
      return unsuccessful('failed');
    }
  });
  routes.post('/auth/google/mock',slow,async(req,res)=>{
    if(!googleMock) return fail(404,'Route not found');
    const {account,returnTo}=z.object({account:z.literal('demo'),returnTo:z.string().max(512).optional()}).parse(req.body);
    const user=await User.findOne({email:account+'@example.com',role:'user',disabled:false});
    if(!user) return fail(503,'The mock workspace has not seeded its demo account');
    await replaceSession(req,res,String(user._id),user.sessionVersion);
    await User.updateOne({_id:user._id},{lastSeen:new Date()});
    res.json({name:user.name,role:user.role,redirectTo:destination(returnTo,user.role)});
  });
  routes.post('/auth/signup',signupLimit,async(req,res)=>{
    const {returnTo,challenge,...fields} = z.object({email,name,password,returnTo:z.string().max(512).optional(),
      challenge:z.string().max(2048).optional()}).parse(req.body);
    if(emailVerificationRequired && (!env.SMTP_URL || !env.MAIL_FROM)) return fail(503,'Verification email is unavailable');
    if(env.TURNSTILE_SECRET_KEY){
      if(!challenge) return fail(400,'Complete the signup security check');
      const result=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
        method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:challenge}),
        signal:AbortSignal.timeout(6000),
      }).then(async response=>response.ok?response.json():null).catch(()=>null);
      if(!result) return fail(503,'Signup security check is unavailable');
      if(result.success!==true || result.action!=='signup' || result.hostname!==new URL(origin).hostname)
        return fail(400,'Complete the signup security check again');
    }
    if(disposableDomains.has(fields.email.split('@')[1])) return fail(400,'Use a permanent email address');
    if (await User.exists({email:fields.email})) return fail(409,'That email is already registered');
    const user=await User.create({email:fields.email,name:fields.name,hash:await bcrypt.hash(fields.password,12),lastSeen:new Date()});
    await replaceSession(req,res,String(user._id),user.sessionVersion);
    const verificationRequired=needsVerification(user);
    if(verificationRequired) await sendVerification(String(user._id)).catch(()=>log.warn('Signup verification email was not sent'));
    res.status(201).json({name:user.name,redirectTo:verificationRequired?'/account':destination(returnTo,'user')});
  });
  routes.post('/auth/verify-email',verificationLimit,async(req,res)=>{
    const {token}=z.object({token:z.string().regex(/^[a-f0-9]{64}$/)}).parse(req.body);
    const user=await User.findOneAndUpdate({emailVerificationHash:hash(token),emailVerificationExpires:{$gt:new Date()},
      emailVerifiedAt:null,disabled:false},
      {$set:{emailVerifiedAt:new Date()},$unset:{emailVerificationHash:1,emailVerificationExpires:1,emailVerificationSentAt:1,emailVerificationDeliveredAt:1}});
    if(!user) return fail(400,'This verification link is invalid, expired, or already used');
    res.json({ok:true});
  });
  routes.post('/auth/login',slow,async(req,res)=>{
    const fields=z.object({email,password:z.string().max(72),returnTo:z.string().max(512).optional()}).parse(req.body);
    const user=await User.findOne({email:fields.email,disabled:false}).select('+hash');
    const passwordValid=await bcrypt.compare(fields.password,user?.hash??DUMMY_PASSWORD_HASH);
    if(!user?.hash || !passwordValid) return fail(401,'Email or password is incorrect');
    await replaceSession(req,res,String(user._id),user.sessionVersion);
    await User.updateOne({_id:user._id},{lastSeen:new Date()});
    res.json({name:user.name,role:user.role,redirectTo:destination(fields.returnTo,user.role)});
  });
  routes.post('/auth/refresh',refreshLimit,async(req,res)=>{
    const refresh=randomBytes(48).toString('base64url');
    const current=refreshMatch(req,res);
    const previous=await Session.findOneAndUpdate({...current,expires:{$gt:new Date()}},{$set:{
      tokenHash:sessionKey(refresh),previousTokenHash:current.tokenHash,expires:new Date(Date.now()+refreshAge*1000),
    }});
    const user=previous && await User.findOne({_id:previous.user,disabled:false}).select('sessionVersion').lean();
    if(!user || !previous || (previous.version ?? 0)!==(user.sessionVersion ?? 0)) return fail(401,'Session expired');
    writeAuthCookies(res,String(previous._id),String(previous.user),user.sessionVersion ?? 0,refresh);
    res.json({});
  });
  routes.post('/auth/logout',async(req,res)=>{
    await Session.deleteOne(logoutMatch(req,res));
    res.clearCookie(accessName(res),authCookie(res)).clearCookie(refreshName(res),authCookie(res)).json({});
  });
  routes.post('/auth/logout-all',auth,async(req,res)=>{
    await User.updateOne({_id:owner(res)},{$inc:{sessionVersion:1}});
    res.clearCookie(accessName(res),authCookie(res)).clearCookie(refreshName(res),authCookie(res)).json({});
  });
  routes.post('/auth/forgot',slow,async(req,res)=>{
    const address=z.object({email}).parse(req.body).email;
    if(!env.SMTP_URL || !env.MAIL_FROM) return fail(503,'Password recovery email is unavailable');
    const token=randomBytes(32).toString('hex');
    const user=await User.findOneAndUpdate({email:address,disabled:false,hash:{$type:'string'}},{resetHash:hash(token),resetExpiry:new Date(Date.now()+1800000)});
    if(user) await (await smtpTransport(env.SMTP_URL)).sendMail({from:env.MAIL_FROM,to:address,subject:'Reset your Captionroom password',
      text:'Reset your password within 30 minutes: '+origin+'/reset-password?token='+token});
    res.json({});
  });
  routes.post('/auth/reset',slow,async(req,res)=>{
    const fields=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password}).parse(req.body);
    const user=await User.findOneAndUpdate({resetHash:hash(fields.token),resetExpiry:{$gt:new Date()},disabled:false},
      {$set:{hash:await bcrypt.hash(fields.password,12)},$unset:{resetHash:1,resetExpiry:1},$inc:{sessionVersion:1}});
    if(!user) return fail(400,'Reset link is invalid or expired');
    res.json({});
  });
  routes.get('/templates/usage',async(_req,res)=>{
    const counts=await Processing.aggregate<{_id:string;users:number}>([
      {$match:{exportedTemplates:{$exists:true}}},
      {$unwind:'$exportedTemplates'},
      {$group:{_id:{template:'$exportedTemplates',owner:'$owner'}}},
      {$group:{_id:'$_id.template',users:{$sum:1}}},
    ]);
    res.json(Object.fromEntries(counts.map(({_id,users})=>[_id,users])));
  });
  const readCatalog = async () => {
    const saved=await OnboardingCatalog.findById('onboarding').select('revision videos').lean();
    return saved?{revision:saved.revision,videos:saved.videos.map(replaceRetiredOnboardingMedia)}:{revision:0,videos:starterVideos};
  };
  routes.get('/onboarding-videos',async(_req,res)=>{
    const catalog=await readCatalog();
    res.set('Cache-Control','no-store').json(catalog.videos.filter(video=>video.published));
  });
  const readTemplateOrder=async()=>{
    const saved=await TemplateOrderConfig.findById('gallery').select('revision presets motion removed sectionOrder layout').lean();
    return {revision:saved?.revision??0,...resolveTemplateOrder(saved)};
  };
  routes.get('/template-order',async(_req,res)=>{
    res.set('Cache-Control','no-store').json(await readTemplateOrder());
  });
  routes.use(auth);
  routes.post('/account/verification',verificationLimit,async(_req,res)=>{
    if(!needsVerification(res.locals.user)) return fail(409,'Email verification is not required for this account');
    await sendVerification(owner(res));
    res.json({ok:true});
  });
  if(accountPreview) routes.use((req,_res,next)=>{
    if(/^\/projects\/[^/]+\/(upload|transcribe|exports)(\/|$)|^\/jobs\/[^/]+\/cancel(\/|$)/.test(req.path))
      return fail(503,'Cloud video processing is unavailable in the local account preview');
    next();
  });
  routes.get('/billing',async(_req,res)=>res.json(await billing.account(owner(res))));
  routes.get('/billing/payments/:id/receipt',async(req,res)=>{
    const url=await billing.receipt(owner(res),billing.paymentId.parse(req.params.id));
    if(!url) return fail(404,'Receipt unavailable');
    res.json({url});
  });
  routes.post('/billing/checkout',billingLimit,async(req,res)=>{
    const {plan}=z.object({plan:billing.planKey}).parse(req.body);
    if(!billing.available(plan) || (env.NODE_ENV==='production' && billingPlans[plan].product==='web' && billing.mode!=='live'))
      return fail(503,'Checkout is unavailable for this plan');
    const checkout=await withQuota(res,()=>billing.checkout(owner(res),plan));
    if(!checkout) return fail(409,'An existing subscription or checkout is already in progress for this product');
    res.json(checkout);
  });
  routes.post('/billing/cancel',billingLimit,async(req,res)=>{
    if(!billing.configured) return fail(503,'Billing is unavailable');
    const {id}=z.object({id:billing.providerId}).parse(req.body);
    if(!await withQuota(res,()=>billing.cancel(owner(res),id))) return fail(404,'Subscription unavailable');
    res.json({});
  });
  async function publicAccountUsage(user:string){
    const {bytes,sourceBytes,previewBytes,exportBytes,pendingBytes,activeJobs,jobs}=await usage(user);
    return {bytes,sourceBytes,previewBytes,exportBytes,pendingBytes,activeJobs,jobs};
  }
  routes.get('/account',async(_req,res)=>{
    const user=res.locals.user;
    res.json({name:user.name,email:user.email,verificationRequired:needsVerification(user),
      verificationEmailSentAt:user.emailVerificationExpires>Date.now()?user.emailVerificationDeliveredAt:undefined,createdAt:user.createdAt,lastSeen:user.lastSeen,picture:user.picture,profile:user.profile,googleAccount:Boolean(user.googleSubject),role:user.role,templates:user.templates,...await publicAccountUsage(owner(res)),
      storageLimit:user.storageLimit,jobLimit:user.jobLimit,maxUploadBytes:env.MAX_UPLOAD_SIZE_MB*1024**2,
      mediaLimits:await mediaLimits(owner(res),res.locals.user),
      ...(localMediaMode ? {accountPreview:true,previewOwner:owner(res)} : {}),generation:await generationUsage(owner(res),res.locals.user.generationCredits,res.locals.user)});
  });
  const activityQuery=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),
    kind:z.enum(['transcription','render']).default('transcription'),
    status:z.enum(['queued','running','retrying','completed','failed','cancelled','cancelling','deleted']).optional()});
  async function accountActivity(target:string, query:unknown) {
    const {page,kind,status}=activityQuery.parse(query);
    const jobs=await Processing.find({owner:target,kind,...(status?{status}:{})})
      .select('project kind status progress error createdAt generationSeconds apiCalls active localExportName result bytes')
      .sort({createdAt:-1,_id:-1}).skip((page-1)*25).limit(26).lean();
    const projectIds=jobs.map(job=>job.project).filter(Boolean);
    const projects=await Project.find({owner:target,_id:{$in:projectIds}}).select('name deleted').lean();
    const projectMap=new Map(projects.map(project=>[String(project._id),project]));
    return {more:jobs.length>25,rows:await Promise.all(jobs.slice(0,25).map(async job=>{
      const project=projectMap.get(String(job.project));
      const quota=job.kind==='transcription' && typeof job.generationSeconds==='number'?
        {seconds:job.generationSeconds,state:(job.apiCalls??0)>0?'used':job.active?'reserved':'released'}:undefined;
      const completedExport=job.kind==='render' && job.status==='completed';
      const downloadable=completedExport && (accountPreview
        ? Boolean(job.localExportName && await stat(join(localExportDirectory,job._id+'.mp4')).then(file=>file.isFile(),()=>false))
        : Boolean(job.result));
      return {id:String(job._id),project:project?{id:String(project._id),name:project.name,deleted:project.deleted}:undefined,
        status:job.status,progress:job.progress,error:job.error,createdAt:job.createdAt,quota,bytes:job.bytes,
        downloadable};
    }))};
  }
  routes.get('/account/activity',async(req,res)=>res.json(await accountActivity(owner(res),req.query)));
  routes.get('/account/usage',async(_req,res)=>res.json({...await publicAccountUsage(owner(res)),generation:await generationUsage(owner(res),res.locals.user.generationCredits,res.locals.user)}));
  routes.patch('/account',async(req,res)=>{
    const fields=z.object({name,profile:profileFields.optional()}).parse(req.body);
    const update={name:fields.name,...Object.fromEntries(Object.entries(fields.profile ?? {}).map(([key,value])=>['profile.'+key,value]))};
    await User.updateOne({_id:owner(res)},{$set:update});
    res.json({});
  });
  routes.put('/account/templates',async(req,res)=>{
    const templates=z.array(z.object({name,style:styleSchema})).max(20).parse(req.body);
    await User.updateOne({_id:owner(res)},{templates});
    res.json({});
  });
  routes.post('/account/password',slow,async(req,res)=>{
    const data=z.object({current:z.string().max(72),password}).parse(req.body);
    const user=await User.findById(owner(res)).select('+hash');
    if(!user?.hash || !await bcrypt.compare(data.current,user.hash)) return fail(400,'Current password is incorrect');
    const updated=await User.findOneAndUpdate({_id:user._id,hash:user.hash,disabled:false},
      {$set:{hash:await bcrypt.hash(data.password,12)},$unset:{resetHash:1,resetExpiry:1},$inc:{sessionVersion:1}},{new:true});
    if(!updated) return fail(409,'The account changed. Sign in again before changing your password.');
    await issue(res,String(updated._id),updated.sessionVersion);
    res.json({});
  });
  routes.get('/projects',async(req,res)=>{
    const {search,sort,page,drafts}=z.object({search:z.string().max(100).default(''),sort:z.enum(['recent','name']).default('recent'),page:z.coerce.number().int().min(1).max(1000).default(1),drafts:z.literal('true').optional()}).parse(req.query);
    const filter={owner:owner(res),deleted:false,...(drafts?{archivedAt:{$type:'date' as const}}:{}),...(search ? {name:{$regex:search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'}} : {})};
    const [docs,activeProject]=await Promise.all([
      Project.find(filter).select(projectList).sort(sort==='name'?{name:1,_id:1}:{updatedAt:-1,_id:1}).skip((page-1)*24).limit(25).lean(),
      Project.findOne({owner:owner(res),deleted:false,archivedAt:null}).select('name source localMediaKey uploadKey uploadExpires').sort({updatedAt:-1,_id:1}).lean(),
    ]);
    const slotOccupied=isAdmin(res.locals.user)?false:Boolean(activeProject);
    res.json({more:docs.length>24,slotOccupied,activeProject:activeProject?{
      id:String(activeProject._id),name:activeProject.name,uploaded:Boolean(activeProject.source || (localMediaMode && activeProject.localMediaKey)),
      uploading:Boolean(activeProject.uploadKey && activeProject.uploadExpires && activeProject.uploadExpires>new Date()),
    }:null,projects:await Promise.all(docs.slice(0,24).map(async p=>({
      id:String(p._id),name:p.name,duration:p.duration,updatedAt:p.updatedAt,bytes:p.bytes,width:p.width,height:p.height,
      archivedAt:p.archivedAt,localMedia:Boolean(localMediaMode && p.localMediaKey),
      playback:p.preview ? await signMedia(p.preview) : null,
      thumbnail:p.thumbnail ? await signMedia(p.thumbnail) : null,status:p.duration || (localMediaMode && p.localMediaKey) ? 'Ready' : p.source ? 'Processing' : 'Awaiting video',
    })))});
  });
  routes.post('/projects',async(req,res)=>{
    const fields=z.object({name}).parse(req.body);
    const p=await withQuota(res,async()=>{
      if(!isAdmin(res.locals.user) && await Project.exists({owner:owner(res),deleted:false,archivedAt:null})) return fail(409,'Save or discard your current project before creating another.');
      return Project.create({...fields,owner:owner(res),editor:{captions:[],style:defaultStyle}});
    });
    res.status(201).json({id:String(p._id)});
  });
  routes.get('/projects/:id',async(req,res)=>res.json({
    ...await mediaProject(await findProject(req,res)),mediaLimits:await mediaLimits(owner(res),res.locals.user),
  }));
  routes.post('/projects/:id/archive',async(req,res)=>{
    const p=await findProject(req,res);
    await withQuota(res,async()=>{
      if(p.archivedAt) return;
      if(!p.source && !(localMediaMode && p.localMediaKey)) return fail(409,'Save a video before archiving the project');
      if(await Processing.exists({project:p._id,active:true})) return fail(409,'Wait for the active job to finish');
      await Project.updateOne({_id:p._id,owner:owner(res),deleted:false,archivedAt:null},{$set:{archivedAt:new Date()}});
    });
    res.json({});
  });
  routes.patch('/projects/:id',async(req,res)=>{
    const p=await findProject(req,res);
    await Project.updateOne({_id:p._id},z.object({name}).parse(req.body));
    res.json({});
  });
  routes.post('/projects/:id/duplicate',async(req,res)=>{
    await findProject(req,res);
    return fail(409,'Your account has one project slot. Delete the current project before creating another.');
  });
  routes.delete('/projects/:id',async(req,res)=>{
    const p=await findProject(req,res);
    const latest=await withQuota(res,async()=>{
      if(await Processing.exists({project:p._id,active:true,kind:{$ne:'cleanup'}})) return fail(409,'Wait for processing or cancel the active job');
      const needsCleanup=Boolean(queue && (!browserFirst || p.source || p.preview || p.thumbnail));
      return await Project.findOneAndUpdate({_id:p._id,deleted:false},
        {$set:{deleted:true,...(needsCleanup?{cleanupPending:true}:{})}}) ?? fail(404,'Project unavailable');
    });
    if(latest.uploadKey) {
      try {
        await discardUpload(s3,bucket,latest.uploadKey,latest.uploadMultipartId);
        await Project.updateOne({_id:p._id,uploadKey:latest.uploadKey},{$unset:uploadFields});
      } catch { log.warn('Project staging cleanup will be retried'); }
    }
    const hasCloudMedia=!browserFirst || Boolean(latest.source || latest.preview || latest.thumbnail);
    if(queue && hasCloudMedia) await scheduleProjectCleanup(queue,latest)
      .catch(()=>log.warn({project:String(latest._id)},'Project cleanup will be recovered'));
    res.json({});
  });
  routes.put('/projects/:id/editor',async(req,res)=>{
    const p=await findProject(req,res);
    const {revision,editor}=z.object({revision:z.number().int().nonnegative(),editor:editorSchema}).parse(req.body);
    if (editor.captions.some(c=>c.end>(p.duration||0))) return fail(400,'Captions must fit within the video');
    const result=await Project.updateOne({_id:p._id,revision,deleted:false},{$set:{editor},$inc:{revision:1}});
    if(!result.modifiedCount) return fail(409,'Project changed. Reload before editing again.');
    res.json({revision:revision+1});
  });
  if(localMediaMode) routes.put('/projects/:id/local-editor',async(req,res)=>{
    const p=await findProject(req,res);
    const maxDuration=isAdmin(res.locals.user)?adminMaxClipSeconds:900;
    const {revision,editor,mediaKey,duration}=z.object({
      revision:z.number().int().nonnegative(),editor:editorSchema,mediaKey:localMediaKeySchema,
      duration:z.number().positive().max(maxDuration),
    }).parse(req.body);
    if(!mediaKey.startsWith(String(p._id)+':') || editor.captions.some(cue=>cue.end>duration))
      return fail(400,'Caption timing or video identity is invalid');
    if(!isAdmin(res.locals.user)) requireClipDuration(duration,(await mediaLimits(owner(res),res.locals.user)).clipSeconds);
    const updated=await Project.updateOne({_id:p._id,owner:p.owner,revision,deleted:false},
      {$set:{editor,localMediaKey:mediaKey,duration},$inc:{revision:1}});
    if(!updated.modifiedCount) return fail(409,'This project was changed in another tab. Reload before saving.');
    res.json({revision:revision+1});
  });
  if(browserFirst) routes.post([
    '/projects/:id/upload','/projects/:id/upload/complete','/projects/:id/transcribe',
    '/projects/:id/export-checkout','/projects/:id/exports',
  ],()=>fail(410,'Open the project and choose a local video to generate subtitles or export in your browser.'));
  routes.post('/projects/:id/upload',async(req,res)=>{
    requireVerifiedEmail(res);
    const p=await findProject(req,res);
    if(p.source) return fail(409,'This project already contains a video');
    const data=z.object({mime,bytes:z.number().int().positive().max(env.MAX_UPLOAD_SIZE_MB*1024**2)}).parse(req.body);
    const uploadToken=randomUUID();
    const key='pending-uploads/'+owner(res)+'/'+p._id+'/'+uploadToken;
    const expiresIn=env.SIGNED_URL_EXPIRY_SECONDS;
    const multipartId=data.bytes>=multipartThreshold ? await stageMultipart(s3,bucket,key,data.mime) : undefined;
    let claimed=false;
    try {
      claimed=await withQuota(res,async()=>{
        if(!isAdmin(res.locals.user) && (p.archivedAt || await Project.exists({_id:{$ne:p._id},owner:owner(res),deleted:false,archivedAt:null}))) return fail(409,'Only the active project can receive a video.');
        const {bytes,pendingBytes}=await usage(owner(res),p._id);
        if(!isAdmin(res.locals.user) && data.bytes+bytes+pendingBytes>res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
        const upload=await Project.updateOne({_id:p._id,source:null,deleted:false,uploadKey:p.uploadKey ?? null},{
          $set:{uploadKey:key,uploadMime:data.mime,uploadBytes:data.bytes,uploadToken,uploadExpires:new Date(Date.now()+expiresIn*1000),
            ...(multipartId ? {uploadMultipartId:multipartId} : {})},
          ...(!multipartId ? {$unset:{uploadMultipartId:1}} : {}),
        });
        return upload.matchedCount>0;
      });
    } finally {
      if(!claimed && multipartId) await discardUpload(s3,bucket,key,multipartId)
        .catch(()=>log.warn('Could not discard an unclaimed multipart upload'));
    }
    if(!claimed) return fail(409,'Project changed. Refresh before uploading.');
    if(p.uploadKey) await discardUpload(s3,bucket,p.uploadKey,p.uploadMultipartId)
      .catch(()=>log.warn('Could not discard a superseded upload'));
    if(multipartId) {
      const parts=await signedParts(s3,bucket,key,multipartId,data.bytes,expiresIn);
      return res.json({method:'multipart',uploadToken,partSize:multipartPartSize,parts});
    }
    const url=await getSignedUrl(s3,new PutObjectCommand({Bucket:bucket,Key:key,ContentType:data.mime,ContentLength:data.bytes}),
      {expiresIn,signableHeaders:new Set(['content-type','content-length'])});
    res.json({method:'single',uploadToken,url});
  });
  routes.post('/projects/:id/upload/abort',async(req,res)=>{
    const p=await findProject(req,res);
    const {uploadToken}=uploadTokenSchema.parse(req.body || {});
    if(!p.uploadKey || (uploadToken && p.uploadToken!==uploadToken)) return res.json({});
    await discardUpload(s3,bucket,p.uploadKey,p.uploadMultipartId);
    await Project.updateOne({_id:p._id,uploadKey:p.uploadKey,source:null},{$unset:uploadFields});
    res.json({});
  });
  routes.post('/projects/:id/upload/complete',async(req,res)=>{
    requireVerifiedEmail(res);
    const p=await findProject(req,res);
    const {uploadToken,parts}=completionSchema.parse(req.body || {});
    await jobLimit(res);
    if(!p.source) {
      if(!isAdmin(res.locals.user) && (p.archivedAt || await Project.exists({_id:{$ne:p._id},owner:owner(res),deleted:false,archivedAt:null}))) return fail(409,'Only the active project can receive a video.');
      if(!p.uploadKey || !p.uploadExpires || p.uploadExpires < new Date()) return fail(409,'Upload has expired');
      if(uploadToken && p.uploadToken!==uploadToken) return fail(409,'A different upload is active. Refresh the project.');
      if(Boolean(parts)!==Boolean(p.uploadMultipartId)) return fail(400,'Upload part receipts do not match the upload method');
      const object=p.uploadMultipartId && parts
        ? await confirmMultipart(s3,bucket,p.uploadKey,p.uploadMultipartId,p.uploadBytes!,parts)
        : await headUpload(s3,bucket,p.uploadKey);
      if(!object?.ETag || object.ContentLength!==p.uploadBytes || object.ContentType!==p.uploadMime) return fail(400,'Upload could not be verified');
      const source='users/'+owner(res)+'/projects/'+p._id+'/original/'+randomUUID();
      const copied=await s3.send(new CopyObjectCommand({Bucket:bucket,Key:source,
        CopySource:bucket+'/'+p.uploadKey,CopySourceIfMatch:object.ETag,
      })).then(()=>true,(error:unknown)=>{
        if((error as {$metadata?:{httpStatusCode?:number}}).$metadata?.httpStatusCode===412) return false;
        throw error;
      });
      if(!copied) return fail(409,'Uploaded file changed before confirmation. Try again.');
      const result=await Project.updateOne({_id:p._id,source:null,deleted:false,uploadKey:p.uploadKey},
        {$set:{source,bytes:p.uploadBytes},$unset:uploadFields});
      const discard=result.modifiedCount ? p.uploadKey : source;
      await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:discard}))
        .catch(()=>log.warn('Could not remove a temporary upload object'));
      if(!result.modifiedCount) return fail(409,'Upload changed. Refresh the project.');
    } else if(p.duration) return fail(409,'Video metadata has already been processed');
    res.status(202).json(await enqueue(res,String(p._id),'metadata',await mediaLimits(owner(res),res.locals.user)));
  });
  function clipperAllowance(account:{role?:string;clipperUsage?:{month?:string|null;seconds?:number|null}|null},now=new Date()) {
    const month=now.toISOString().slice(0,7);
    const usedSeconds=account.clipperUsage?.month===month ? account.clipperUsage.seconds ?? 0 : 0;
    if(isAdmin(account)) {
      return {month,limitSeconds:adminUnlimitedSeconds,usedSeconds,remainingSeconds:adminUnlimitedSeconds,unlimited:true};
    }
    const limitSeconds=clipperMonthlyMinutes*60;
    return {month,limitSeconds,usedSeconds,remainingSeconds:Math.max(0,limitSeconds-usedSeconds)};
  }
  const clipperTranscription=localMediaMode || (env.NODE_ENV==='development' && env.LOCAL_CLIPPER_TRANSCRIPTION==='1');
  routes.get('/clipper/usage',(_req,res)=>res.json({...clipperAllowance(res.locals.user),transcriptionAvailable:clipperTranscription}));
  if(clipperTranscription) routes.use('/clipper/transcribe',express.raw({type:'audio/ogg',limit:'8mb',inflate:false}));
  const relayPaths=[...(localMediaMode?['/projects/:id/local-transcribe']:[]),...(clipperTranscription?['/clipper/transcribe']:[])];
  if(relayPaths.length) routes.post(relayPaths,transcribeLimit,async(req,res)=>{
    requireVerifiedEmail(res);
    const clipper=!req.params.id;
    const project=clipper?undefined:await findProject(req,res);
    const contentType=req.is(['audio/ogg','audio/wav','application/octet-stream']);
    if(!contentType || ((clipper || browserFirst) && contentType!=='audio/ogg')) return fail(415,'Send extracted browser speech audio.');
    if(clipper && (!Buffer.isBuffer(req.body) || !req.body.length)) return fail(400,'Send extracted browser speech audio.');
    const preferences=language.parse(req.query);
    const port=z.coerce.number().int().min(1).max(65535).parse(process.env.LOCAL_PREVIEW_PORT ?? 5001);
    const query=new URLSearchParams({spoken:preferences.spoken,script:preferences.script});
    if(preferences.target) query.set('target',preferences.target);
    const result=await withQuota(res,async()=>{
      const user=owner(res);
      await jobLimit(res);
      const adminUser=isAdmin(res.locals.user);
      const {clipSeconds}=clipper?(adminUser?{clipSeconds:adminMaxClipSeconds}:clipperMediaLimits):await mediaLimits(user,res.locals.user);
      const clipperUsage=clipper?clipperAllowance({role:res.locals.user.role,clipperUsage:(await User.findById(user).select('clipperUsage').lean())?.clipperUsage}):undefined;
      const remaining=adminUser?adminUnlimitedSeconds:(clipperUsage?.remainingSeconds ??
        (await generationUsage(user,res.locals.user.generationCredits,res.locals.user)).remainingSeconds);
      if(!adminUser && remaining<1) return fail(429,clipper?'Monthly Clipper allowance exceeded':'Monthly subtitle generation allowance exceeded');
      const renderAccess=await readLocalRenderAccess(port).catch(()=>fail(503,'Local transcription service is unavailable'));
      const request:RequestInit & {duplex:'half'}={method:'POST',duplex:'half',
        body:clipper?new Uint8Array(req.body):Readable.toWeb(req) as ReadableStream,
        headers:{'Content-Type':contentType,Origin:req.get('Origin') ?? origin,[localRenderAccessHeader]:renderAccess,
          ...(adminUser?{'X-Admin-Unrestricted':'1'}:{}),
          'X-Generation-Allowance-Seconds':String(remaining),'X-Clip-Limit-Seconds':String(clipSeconds)},
        signal:AbortSignal.timeout(150_000)};
      const response=await fetch('http://127.0.0.1:'+port+'/api/local-preview/transcribe?'+query,request)
        .catch(()=>fail(503,'Local transcription service is unavailable'));
      const data=await response.json().catch(()=>null);
      if(!response.ok) return fail(response.status,typeof data?.error==='string'?data.error:'Local transcription failed');
      const seconds=z.number().int().min(1).max(Math.min(remaining,clipSeconds)).safeParse(data?.generationSeconds);
      const parsed=z.array(captionSchema).min(1).max(2000).safeParse(data?.captions);
      if(!seconds.success||!parsed.success) return fail(502,'Local transcription returned an invalid result');
      if(clipperUsage) {
        await User.updateOne({_id:user},{$set:{clipperUsage:{
          month:clipperUsage.month,seconds:clipperUsage.usedSeconds+seconds.data,
        }}});
        return {captions:parsed.data};
      }
      if(!project) return fail(404,'Project unavailable');
      const latest=await Project.exists({_id:project._id,owner:user,deleted:false});
      if(!latest) return fail(404,'Project unavailable');
      await Processing.create({owner:user,project:project._id,kind:'transcription',status:'completed',active:false,
        progress:100,apiCalls:1,generationSeconds:seconds.data});
      await recordAudit(req,user,'Subtitle generation completed',String(project._id),{generationSeconds:seconds.data});
      return {captions:parsed.data};
    },owner(res),180_000);
    res.json(result);
  });
  routes.post('/projects/:id/transcribe',transcribeLimit,async(req,res)=>{
    requireVerifiedEmail(res);
    const p=await findProject(req,res);
    if(!p.duration || !p.audio) return fail(409,'A processed video with audio is required');
    if(!isAdmin(res.locals.user)) requireClipDuration(p.duration,(await mediaLimits(owner(res),res.locals.user)).clipSeconds);
    res.status(202).json(await enqueue(res,String(p._id),'transcription',{...language.parse(req.body),revision:p.revision},Math.ceil(p.duration)));
  });
  async function requireExportPayment(ownerId:string,price:number|undefined,purchaseId:string|undefined){
    if(!price) return;
    if(!purchaseId || !await ExportPurchase.exists({_id:purchaseId,owner:ownerId,mode:billing.mode,open:true,paidAt:{$type:'date'}}))
      return fail(402,'Pay ₹9 to export an MP4 on Free.');
    if(await Processing.exists({exportPurchase:purchaseId})) return fail(409,'This payment already has an export.');
    return purchaseId;
  }
  routes.post('/projects/:id/export-checkout',billingLimit,async(req,res)=>{
    const project=await findProject(req,res);
    const ownerId=owner(res);
    const {mp4PricePaise,clipSeconds}=await mediaLimits(ownerId,res.locals.user);
    if(!mp4PricePaise) return res.json({required:false});
    if(!exportCheckoutAvailable) return fail(503,'MP4 checkout is unavailable. Try again later.');
    if(!accountPreview && (!project.source || !project.duration)) return fail(409,'Video is still processing');
    if(project.duration) requireClipDuration(project.duration,clipSeconds);
    const {bytes,pendingBytes}=await usage(ownerId);
    if(bytes+pendingBytes>=res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
    const {purchaseId}=z.object({purchaseId:z.string().regex(/^[a-f0-9]{24}$/).optional()}).parse(req.body);
    const result=await withQuota(res,async()=>{
      const filter={owner:ownerId,mode:billing.mode,open:true};
      const open=await ExportPurchase.findOne(purchaseId?{...filter,_id:purchaseId}:filter);
      if(purchaseId && !open) return fail(409,'This export payment is no longer available. Start a new export.');
      if(open){
        const job=await Processing.findOne({exportPurchase:open._id}).select('status active');
        if(job && (job.active || !['failed','cancelled'].includes(job.status))){
          if(job.active || purchaseId) return fail(409,'This payment already has an export. Check Export history.');
          await ExportPurchase.updateOne({_id:open._id},{$set:{open:false}});
        } else {
          if(job) await Processing.updateOne({_id:job._id,active:false,status:{$in:['failed','cancelled']}},
            {$unset:{exportPurchase:1}});
          const paid=open.paidAt || await billing.readExportOrder(open.orderId,String(open._id))
            .catch(()=>fail(503,'Could not confirm the Razorpay payment. Try again.'));
          if(paid){
            if(!open.paidAt) await ExportPurchase.updateOne({_id:open._id},{$set:{paidAt:new Date()}});
            return {required:true,paid:true,id:String(open._id)};
          }
          return {required:true,paid:false,id:String(open._id),orderId:open.orderId,key:billing.publicKey};
        }
      }
      const purchase=new Types.ObjectId();
      const orderId=await billing.createExportOrder(String(purchase)).catch(()=>fail(503,'Could not open Razorpay checkout. Try again.'));
      await ExportPurchase.create({_id:purchase,...filter,orderId});
      return {required:true,paid:false,id:String(purchase),orderId,key:billing.publicKey};
    });
    res.json(result);
  });
  routes.post('/projects/:id/exports',async(req,res)=>{
    const p=await findProject(req,res);
    if(!p.duration || !p.source) return fail(409,'Video is still processing');
    const {revision,purchaseId,...settings}=exportSettings.extend({revision:z.number().int().nonnegative(),
      purchaseId:z.string().regex(/^[a-f0-9]{24}$/).optional()}).parse(req.body);
    const {tier,clipSeconds,mp4PricePaise}=await mediaLimits(owner(res),res.locals.user);
    if(!isAdmin(res.locals.user)) requireClipDuration(p.duration,clipSeconds);
    if(!exportAllowed(tier,settings)) return fail(403,'These MP4 export settings require a higher plan');
    if(p.revision!==revision) return fail(409,'Project changed before export. Reload and try again.');
    const {bytes,pendingBytes}=await usage(owner(res));
    if(!isAdmin(res.locals.user) && bytes+pendingBytes >= res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
    const purchase=await requireExportPayment(owner(res),mp4PricePaise,purchaseId);
    res.status(202).json(await enqueue(res,String(p._id),'render',{...settings,tier,editor:p.editor,source:p.source,width:p.width,height:p.height,duration:p.duration,fpsSource:p.fps},undefined,purchase));
  });
  if(accountPreview) routes.post('/projects/:id/local-exports',async(req,res)=>{
    const project=await findProject(req,res);
    const contentType=req.get('Content-Type');
    if(!contentType || !req.is('multipart/form-data')) return fail(415,'Send video and render settings as multipart form data');
    const renderId=z.uuid().parse(req.get('X-Render-Id'));
    const ownerId=owner(res);
    const {tier,clipSeconds,mp4PricePaise}=await mediaLimits(ownerId,res.locals.user);
    const purchase=await requireExportPayment(ownerId,mp4PricePaise,req.query.purchaseId===undefined?undefined:id(req.query.purchaseId));
    const filename=z.string().min(1).max(180).parse(req.query.name)
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');
    const jobId=new Types.ObjectId();
    await mkdir(localExportDirectory,{recursive:true});
    const path=join(localExportDirectory,jobId+'.mp4');
    const abort=new AbortController();
    const stop=()=>abort.abort();
    res.once('close',stop);
    let saved=false;
    try{
      const port=z.coerce.number().int().min(1).max(65535).parse(process.env.LOCAL_PREVIEW_PORT ?? 5001);
      const renderAccess=await readLocalRenderAccess(port).catch(()=>fail(503,'Local render service is unavailable'));
      const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(730_000)]);
      const options:RequestInit & {duplex:'half'}={
        method:'POST',duplex:'half',body:Readable.toWeb(req) as ReadableStream,
        headers:{'Content-Type':contentType,'X-Render-Id':renderId,Origin:req.get('Origin')!,
          [localRenderAccessHeader]:renderAccess,'X-Export-Tier':tier,'X-Clip-Limit-Seconds':String(clipSeconds)},
        signal,
      };
      const upstream=await fetch('http://127.0.0.1:'+port+'/api/local-preview/render',options)
        .catch(()=>fail(503,'Local render service is unavailable'));
      if(!upstream.ok || !upstream.body || !upstream.headers.get('content-type')?.startsWith('video/mp4')){
        const failure=await upstream.json().catch(()=>null);
        return fail(upstream.ok?502:upstream.status,typeof failure?.error==='string'?failure.error:'Local export failed');
      }
      let bytes=0;
      const limit=new Transform({transform(chunk,_encoding,done){
        bytes+=chunk.length;
        if(bytes>1024**3) done(new HttpError(413,'The rendered video exceeds the local export limit'));
        else done(null,chunk);
      }});
      await pipeline(Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream),limit,
        createWriteStream(path,{flags:'wx'}),{signal});
      if(!bytes) return fail(502,'The renderer returned an empty video');
      await withQuota(res,async()=>{
        if(!await Project.exists({_id:project._id,owner:ownerId,deleted:false})) return fail(404,'Project unavailable');
        const {bytes:used,pendingBytes}=await usage(ownerId);
        if(used+pendingBytes+bytes>res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
        await Processing.create({_id:jobId,project:project._id,owner:ownerId,kind:'render',status:'completed',
          active:false,progress:100,bytes,localExportName:filename,exportPurchase:purchase});
      });
      saved=true;
      res.download(path,filename);
    }finally{
      res.off('close',stop);
      if(!saved) await rm(path,{force:true}).catch(()=>log.warn('Could not clean up a temporary local export'));
    }
  });
  routes.get('/projects/:id/subtitles/:format',async(req,res)=>{
    const p=await findProject(req,res);
    if (!p.width || !p.height) return fail(409,'Video is still processing');
    const format=z.enum(['srt','vtt','ass','json']).parse(req.params.format);
    res.attachment('subtitles.'+format).type(format==='json'?'application/json':'text/plain')
      .send(subtitleFile(format,editorSchema.parse(p.editor),p.width,p.height));
  });
  routes.get('/projects/:id/jobs',async(req,res)=>{
    const p=await findProject(req,res);
    const jobs=await Processing.find({project:p._id,owner:owner(res)}).select('kind status error progress createdAt').sort({createdAt:-1}).limit(30).lean();
    res.json(jobs.map(j=>({...j,id:String(j._id)})));
  });
  routes.get('/exports',async(_req,res)=>{
    const user=owner(res);
    const jobs=await Processing.find({owner:user,kind:'render',status:'completed'}).select('project createdAt bytes localExportName result').sort({createdAt:-1}).limit(100).lean();
    const projects=await Project.find({owner:user,_id:{$in:jobs.map(job=>job.project)}}).select('name deleted').lean();
    const byId=new Map(projects.map(project=>[String(project._id),project]));
    res.json(await Promise.all(jobs.map(async job=>{
      const project=byId.get(String(job.project));
      const available=accountPreview
        ? Boolean(job.localExportName && await stat(join(localExportDirectory,job._id+'.mp4')).then(file=>file.isFile(),()=>false))
        : Boolean(job.result);
      return {id:String(job._id),createdAt:job.createdAt,bytes:job.bytes,localExportName:job.localExportName,
        project:project?{id:String(project._id),name:project.name,deleted:project.deleted}:undefined,available};
    })));
  });
  routes.get(['/jobs/:id/download','/jobs/:id/playback'],async(req,res)=>{
    const job=await Processing.findOne({_id:id(req.params.id),owner:owner(res),kind:'render',status:'completed'});
    const playback=req.path.endsWith('/playback');
    res.set('Cache-Control','private, no-store');
    if(accountPreview && job?.localExportName){
      const path=join(localExportDirectory,job._id+'.mp4');
      if(!await stat(path).then(info=>info.isFile(),()=>false)) return fail(404,'Saved export file is unavailable');
      return playback ? res.sendFile(path) : res.download(path,job.localExportName);
    }
    if(accountPreview) return fail(404,'Saved export file is unavailable');
    if(!job?.result) return fail(404,'Export is unavailable');
    res.redirect(await signMedia(job.result,playback));
  });
  routes.delete('/exports/:id',async(req,res)=>{
    const target=id(req.params.id);
    const user=owner(res);
    await withQuota(res,async()=>{
      const job=await Processing.findOne({_id:target,owner:user,kind:'render',status:{$in:['completed','deleted']}});
      if(!job) return fail(404,'Export is unavailable');
      if(job.status==='deleted') return;
      if(accountPreview && job.localExportName) await rm(join(localExportDirectory,job._id+'.mp4'),{force:true});
      else if(!accountPreview && job.result) await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:job.result}));
      await Processing.updateOne({_id:target,owner:user,status:'completed'},{$set:{status:'deleted'},$unset:{result:1}});
    });
    res.json({});
  });
  routes.post('/jobs/:id/cancel',async(req,res)=>{
    const job=await Processing.findOneAndUpdate({_id:id(req.params.id),owner:owner(res),active:true,kind:{$ne:'cleanup'}},{status:'cancelling'});
    if(!job) return fail(409,'This job is no longer active');
    const queued=await queue?.[job.kind as QueueName].getJob(String(job._id));
    if(queued && ['waiting','delayed','prioritized'].includes(await queued.getState())) {
      const removed=await queued.remove().then(()=>true,()=>false);
      if(removed) await Processing.updateOne({_id:job._id,status:'cancelling'},{status:'cancelled',active:false});
    }
    res.json({});
  });
  routes.put('/admin/template-order',admin,async(req,res)=>{
    const {revision,...order}=templateOrderSchema.extend({revision:z.number().int().nonnegative()}).parse(req.body);
    const previous=await readTemplateOrder();
    const conflict=()=>fail(409,'Template order changed. Reload it before saving.');
    if(previous.revision!==revision) return conflict();
    const result=await TemplateOrderConfig.updateOne({_id:'gallery',revision},{
      $set:{...order,revision:revision+1},
      $push:{adminChanges:{actor:owner(res),action:'Template order updated',before:previous,after:order,at:new Date()}},
    },{upsert:revision===0}).catch(error=>{
      if(error.code===11000) return conflict();
      throw error;
    });
    if(!result.modifiedCount && !result.upsertedCount) return conflict();
    res.json({...order,revision:revision+1});
  });
  routes.get('/admin/onboarding',admin,async(_req,res)=>res.json(await readCatalog()));
  routes.put('/admin/onboarding',admin,async(req,res)=>{
    const {revision,videos}=z.object({revision:z.number().int().nonnegative(),videos:onboardingList}).parse(req.body);
    const previous=await readCatalog();
    if(previous.revision!==revision) return fail(409,'The catalog changed. Reload it before saving.');
    const changed=(items:typeof videos,other:typeof videos)=>items.flatMap((video,position)=>{
      const index=other.findIndex(item=>item.id===video.id);
      if(index===position&&JSON.stringify(other[index])===JSON.stringify(video)) return [];
      return [{...video,position:position+1}];
    });
    const result=await OnboardingCatalog.updateOne({_id:'onboarding',revision},{
      $set:{videos,revision:revision+1},$push:{adminChanges:{actor:owner(res),action:'Onboarding catalog updated',
        before:changed(previous.videos,videos),after:changed(videos,previous.videos),at:new Date()}},
    },{upsert:revision===0}).catch(error=>{
      if(error.code===11000) return fail(409,'The catalog changed. Reload it before saving.');
      throw error;
    });
    if(!result.modifiedCount && !result.upsertedCount) return fail(409,'The catalog changed. Reload it before saving.');
    res.json({revision:revision+1,videos});
  });
  const userFields='name email role disabled lastSeen jobLimit storageLimit generationCredits createdAt adminWebPlan deletionStartedAt';
  routes.get('/admin/users/:id/activity',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(!await User.exists({_id:target})) return fail(404,'User unavailable');
    res.json(await accountActivity(target,req.query));
  });
  routes.get('/admin/users/:id',admin,async(req,res)=>{
    const target=id(req.params.id);
    const user=await User.findById(target).select(userFields+' profile').lean() ?? fail(404,'User unavailable');
    const {generationCredits,...account}=user;
    const [generation,storage,projects,jobs,subscriptions,payments]=await Promise.all([
      generationUsage(target,generationCredits,user),usage(target),
      Project.find({owner:target,deleted:false}).select('name duration bytes updatedAt createdAt archivedAt').sort({updatedAt:-1}).limit(25).lean(),
      Processing.find({owner:target,kind:{$ne:'cleanup'}}).select('kind status progress error createdAt updatedAt project generationSeconds apiCalls')
        .sort({createdAt:-1}).limit(50).lean(),
      Subscription.find({owner:target}).select('plan status mode paidThrough cancelScheduled').sort({createdAt:-1}).limit(25).lean(),
      SubscriptionPayment.find({owner:target}).select('plan mode amount currency paidAt').sort({paidAt:-1}).limit(25).lean(),
    ]);
    res.json({user:account,generation,storage,projects,jobs,subscriptions,payments});
  });
  const adminPage=z.coerce.number().int().min(1).max(10000).default(1);
  const auditReason=z.string().trim().min(3).max(300);
  routes.get('/admin/jobs',admin,async(req,res)=>{
    const {page,kind,status,user,days,search}=z.object({page:adminPage,kind:z.enum(['metadata','render','transcription']).optional(),
      status:z.enum(['queued','running','retrying','completed','failed','cancelled','cancelling','stalled']).optional(),user:z.string().optional(),
      search:z.string().trim().max(100).default(''),
      days:z.coerce.number().int().min(1).max(365).optional()}).parse(req.query);
    const stale=status==='stalled'?{active:true,$or:[
      {status:'running',updatedAt:{$lt:new Date(Date.now()-3600000)}},
      {status:{$ne:'running'},updatedAt:{$lt:new Date(Date.now()-120000)}},
    ]}:status?{status}:{};
    const term=search?new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'):null;
    const [accounts,projects]=term?await Promise.all([
      User.distinct('_id',{email:term}),Project.distinct('_id',{name:term}),
    ]):[[],[]];
    const filter={kind:kind??{$ne:'cleanup'},...stale,...(user?{owner:id(user)}:{}),
      ...(days?{createdAt:{$gte:new Date(Date.now()-days*86400000)}}:{}),
      ...(term?{$and:[{$or:[{owner:{$in:accounts.map(String)}},{project:{$in:projects.map(String)}}]}]}:{})};
    const rows=await Processing.find(filter).select('owner project kind status progress error createdAt updatedAt apiCalls generationSeconds')
      .sort({createdAt:-1,_id:-1}).skip((page-1)*25).limit(26)
      .populate('owner','email').populate('project','name').lean();
    res.json({rows:rows.slice(0,25),more:rows.length>25,cloudProcessing:Boolean(queue)});
  });
  routes.post('/admin/jobs/:id/retry',admin,async(req,res)=>{
    if(!queue) return fail(503,'Cloud video processing is unavailable');
    const {reason}=z.object({reason:auditReason}).parse(req.body);
    const original=id(req.params.id);
    const job=await Processing.findOne({_id:original,kind:{$in:['metadata','render']},status:'failed',active:false}).lean()
      ?? fail(404,'Failed upload processing or export job unavailable');
    const target=String(job.owner);
    const kind=job.kind as 'metadata'|'render';
    const retry=await withQuota(res,async()=>{
      const existing=await Processing.findOne({retryOf:original}).select('_id').lean();
      if(existing) return {record:existing,created:false};
      const user=await User.findOne({_id:target,disabled:false}).select('jobLimit role adminWebPlan').lean();
      if(!user || !await Project.exists({_id:job.project,owner:target,deleted:false,source:{$type:'string'}}))
        return fail(409,'The account or original video is unavailable');
      if(await Processing.countDocuments({owner:target,active:true,kind:{$ne:'cleanup'}})>=(user.jobLimit ?? 2))
        return fail(409,'The account is using all its processing slots');
      const limits=await mediaLimits(target,user);
      if(kind==='render'){
        const settings=exportSettings.parse(job.snapshot);
        requireClipDuration(Number(job.snapshot.duration),limits.clipSeconds);
        if(!exportAllowed(limits.tier,settings)) return fail(403,'These MP4 export settings require a higher plan');
      }
      try {
        const record=await Processing.create({owner:job.owner,project:job.project,kind,snapshot:{...job.snapshot,...limits},retryOf:original,
          adminChange:{actor:owner(res),action:'Job retried',reason,before:{job:original},after:{kind},at:new Date()}});
        return {record,created:true};
      } catch(error) {
        if((error as {code?:number}).code===11000) return fail(409,'A job of this kind is already running for the project');
        throw error;
      }
    },target);
    const retryId=String(retry.record._id);
    if(retry.created) await addProcessingJob(queue,kind,retryId).catch(()=>log.warn({job:retryId},'Retry awaits queue recovery'));
    res.json({id:retryId});
  });
  routes.get('/admin/billing',admin,async(req,res)=>{
    const {page,mode}=z.object({page:adminPage,mode:z.enum(['test','live']).optional()}).parse(req.query);
    const filter=mode?{mode}:{};
    const [subscriptions,payments]=await Promise.all([
      Subscription.find(filter).select('owner plan status mode paidThrough cancelScheduled updatedAt').populate('owner','email')
        .sort({updatedAt:-1,_id:-1}).skip((page-1)*25).limit(26).lean(),
      SubscriptionPayment.find(filter).select('owner plan mode amount currency paidAt').populate('owner','email')
        .sort({paidAt:-1,_id:-1}).skip((page-1)*25).limit(26).lean(),
    ]);
    res.json({subscriptions:subscriptions.slice(0,25),payments:payments.slice(0,25),more:subscriptions.length>25||payments.length>25,configured:billing.configured});
  });
  routes.get('/admin/audit',admin,async(req,res)=>{
    const page=adminPage.parse(req.query.page);
    const pipeline=[
      {$unwind:'$adminChanges'},
      {$project:{target:'$email',entry:'$adminChanges'}},
      {$unionWith:{coll:OnboardingCatalog.collection.name,pipeline:[
        {$unwind:'$adminChanges'},{$project:{target:{$literal:'Onboarding videos'},entry:'$adminChanges'}},
      ]}},
      {$unionWith:{coll:TemplateOrderConfig.collection.name,pipeline:[
        {$unwind:'$adminChanges'},{$project:{target:{$literal:'Template order'},entry:'$adminChanges'}},
      ]}},
      {$unionWith:{coll:Processing.collection.name,pipeline:[
        {$match:{adminChange:{$exists:true}}},{$project:{target:{$toString:'$_id'},entry:'$adminChange'}},
      ]}},
      {$sort:{'entry.at':-1 as const,_id:-1 as const}},{$skip:(page-1)*25},{$limit:26},
      {$lookup:{from:User.collection.name,localField:'entry.actor',foreignField:'_id',as:'actors',pipeline:[{$project:{email:1}}]}},
      {$project:{target:1,entry:1,actor:{$first:'$actors.email'}}},
    ];
    const rows=await User.aggregate(pipeline);
    res.json({rows:rows.slice(0,25),more:rows.length>25});
  });
  routes.post('/admin/users/:id/credits',admin,async(req,res)=>{
    const target=id(req.params.id);
    const {key,minutes,reason}=z.object({key:z.uuid(),minutes:z.number().int().min(1).max(10000),reason:auditReason}).parse(req.body);
    const now=new Date(),month=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
    const result=await User.updateOne({_id:target,'generationCredits.key':{$ne:key}},{$push:{
      generationCredits:{key,month,minutes},adminChanges:{actor:owner(res),action:'Generation minutes granted',reason,after:{minutes,month},at:now},
    }});
    if(!result.matchedCount && !await User.exists({_id:target,'generationCredits.key':key})) return fail(404,'User unavailable');
    res.json({});
  });
  routes.post('/admin/users/:id/revoke-sessions',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(target===owner(res)) return fail(400,'Use another administrator to revoke your sessions');
    const {reason}=z.object({reason:auditReason}).parse(req.body);
    const result=await User.updateOne({_id:target},{$inc:{sessionVersion:1},
      $push:{adminChanges:{actor:owner(res),action:'Sessions revoked',reason,at:new Date()}},
    });
    if(!result.matchedCount) return fail(404,'User unavailable');
    res.json({});
  });

  routes.get('/admin',admin,async(req,res)=>{
    const page=z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page);
    const search=z.string().trim().max(100).default('').parse(req.query.search);
    const literal=search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const status=z.enum(['enabled','disabled']).optional().parse(req.query.status);
    const days=z.coerce.number().int().min(1).max(90).default(30).parse(req.query.days);
    const since=new Date(Date.now()-days*86400000);
    const plan=z.enum(['free','web-creator','web-studio']).optional().parse(req.query.plan);
    const joined=z.coerce.number().int().min(1).max(365).optional().parse(req.query.joined);
    const now=new Date();
    const paidWeb={mode:'live',plan:{$in:['web-creator','web-studio']},paidThrough:{$gt:now}};
    const [paidCreators,paidStudios]=plan?await Promise.all([
      Subscription.distinct('owner',{...paidWeb,plan:'web-creator'}),
      Subscription.distinct('owner',{...paidWeb,plan:'web-studio'}),
    ]):[[],[]];
    const planFilter:QueryFilter<InstanceType<typeof User>>=plan==='web-studio'?{$or:[{role:'admin'},{adminWebPlan:'web-studio'},{_id:{$in:paidStudios}}]}
      :plan==='web-creator'?{role:{$ne:'admin'},adminWebPlan:{$ne:'web-studio'},_id:{$nin:paidStudios},
        $or:[{adminWebPlan:'web-creator'},{_id:{$in:paidCreators}}]}
      :plan==='free'?{role:{$ne:'admin'},adminWebPlan:null,_id:{$nin:[...paidCreators,...paidStudios]}}:{};
    const filter={...(status?{disabled:status==='disabled'}:{}),...(joined?{createdAt:{$gte:new Date(Date.now()-joined*86400000)}}:{}),
      $and:[planFilter,...(search?[{$or:[{name:{$regex:literal,$options:'i'}},{email:{$regex:literal,$options:'i'}}]}]:[])]};
    const month=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
    const [users,activeUsers,projects,videos,usage,list,worker,matchingUsers,recentJobs,generation,signups,paidAccounts,exports,largestAccounts,cloud]=await Promise.all([
      User.countDocuments(),User.countDocuments({lastSeen:{$gte:new Date(Date.now()-86400000*30)},disabled:false}),
      Project.countDocuments({deleted:false}),Project.countDocuments({deleted:false,source:{$type:'string'}}),
      adminUsage(),
      User.find(filter).select(userFields).sort({createdAt:-1,_id:-1}).skip((page-1)*25).limit(25).lean(),
      queue && !(env.NODE_ENV!=='production' && queueDown.has('metadata')) ? withQueueTimeout(queue.metadata.getWorkers()).catch(()=>null) : null,
      User.countDocuments(filter),
      Processing.find({kind:{$in:['metadata','transcription','render']}}).select('owner kind status progress createdAt updatedAt')
        .sort({createdAt:-1,_id:-1}).limit(25).populate<{owner:{email:string}|null}>('owner','email').lean(),
      Processing.aggregate([{$match:{kind:'transcription',createdAt:{$gte:month}}},
        {$group:{_id:null,completed:{$sum:{$cond:[{$eq:['$status','completed']},1,0]}},
          failed:{$sum:{$cond:[{$eq:['$status','failed']},1,0]}},
          seconds:{$sum:{$cond:[{$gt:['$apiCalls',0]},{$ifNull:['$generationSeconds',0]},0]}}}}]),
      User.countDocuments({createdAt:{$gte:since}}),
      Subscription.distinct('owner',{mode:'live',paidThrough:{$gt:now}}),
      Processing.countDocuments({kind:'render',status:'completed',createdAt:{$gte:since}}),
      Project.aggregate([{$match:{deleted:false}},{$group:{_id:'$owner',bytes:{$sum:{$add:[
        {$ifNull:['$bytes',0]},{$ifNull:['$previewBytes',0]},{$ifNull:['$thumbnailBytes',0]},
      ]}}}},{$sort:{bytes:-1}},{$limit:10},{$lookup:{from:User.collection.name,localField:'_id',foreignField:'_id',as:'users',
        pipeline:[{$project:{email:1}}]}},{$project:{bytes:1,email:{$first:'$users.email'}}}]),
      queue ? Promise.all((['metadata','transcription','render'] as const).map(async kind=>{
        if(env.NODE_ENV!=='production' && queueDown.has(kind)) return {kind,unavailable:true};
        try { return {kind,...await withQueueTimeout(queue[kind].getJobCounts('waiting','active','failed'))}; }
        catch { return {kind,unavailable:true}; }
      })) : null,
    ]);
    const owners=list.map(user=>user._id);
    const [activity,plans]=await Promise.all([Processing.aggregate([
      {$match:{owner:{$in:owners},kind:{$in:['metadata','transcription','render']},
        $or:[{createdAt:{$gte:month}},{active:true}]}},
      {$set:{currentMonth:{$gte:['$createdAt',month]}}},

      {$group:{_id:'$owner',
        generated:{$sum:{$cond:[{$and:['$currentMonth',{$eq:['$kind','transcription']},{$eq:['$status','completed']}]},1,0]}},
        exported:{$sum:{$cond:[{$and:['$currentMonth',{$eq:['$kind','render']},{$eq:['$status','completed']}]},1,0]}},
        seconds:{$sum:{$cond:[{$and:['$currentMonth',{$eq:['$kind','transcription']},{$gt:['$apiCalls',0]}]},{$ifNull:['$generationSeconds',0]},0]}},
        reserved:{$sum:{$cond:[{$and:['$currentMonth','$active',{$eq:['$kind','transcription']},
          {$not:[{$gt:['$apiCalls',0]}]}]},{$ifNull:['$generationSeconds',0]},0]}},
        active:{$sum:{$cond:['$active',1,0]}}}},
    ]),Subscription.find({...paidWeb,owner:{$in:owners}}).select('plan owner').lean()]);
    const planByOwner=new Map<string,'web-creator'|'web-studio'>();
    for(const row of plans) {
      const key=String(row.owner);
      if(row.plan==='web-studio' || (row.plan==='web-creator' && !planByOwner.has(key))) planByOwner.set(key,row.plan);
    }
    const byOwner=new Map(activity.map(row=>[String(row._id),row]));
    res.json({users,activeUsers,projects,videos,...usage,matchingUsers,recentJobs,worker:worker?.length ?? null,signups,paidAccounts:paidAccounts.length,exports,largestAccounts,cloud,accountPreview,
      generation:generation[0]??{completed:0,failed:0,seconds:0},
      list:await Promise.all(list.map(async ({generationCredits,...user})=>({...user,
        activity:byOwner.get(String(user._id))??{generated:0,exported:0,seconds:0,active:0},
        plan:effectiveWebTier(user,planByOwner.get(String(user._id)) ?? 'free'),
        generation:await generationAllowance(String(user._id),generationCredits,user,now,
          byOwner.get(String(user._id))?.seconds,byOwner.get(String(user._id))?.reserved,byOwner.get(String(user._id))?.generated),
      })))});
  });
  routes.get('/admin/usage',admin,async(_req,res)=>res.json(await adminUsage()));
  routes.put('/admin/users/:id/plan',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(target===owner(res)) return fail(400,'Choose another account');
    const {plan,reason}=z.object({plan:z.enum(['web-creator','web-studio']).nullable(),reason:auditReason}).strict().parse(req.body);
    const result=await User.updateOne({_id:target,role:{$ne:'admin'},deletionStartedAt:null},{
      ...(plan?{$set:{adminWebPlan:plan}}:{$unset:{adminWebPlan:1}}),
      $push:{adminChanges:{actor:owner(res),action:'Manual web plan updated',reason,after:{plan},at:new Date()}},
    });
    if(!result.matchedCount) return fail(404,'Account unavailable for plan changes');
    res.json({ok:true});
  });
  routes.delete('/admin/users/:id',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(target===owner(res)) return fail(400,'You cannot delete the account you are using');
    const {email:confirmation}=z.object({email}).strict().parse(req.body);
    const now=new Date(), lease=randomUUID();
    const account=await User.findOneAndUpdate({_id:target,email:confirmation,
      $or:[{quotaLeaseUntil:null},{quotaLeaseUntil:{$lt:now}}]},
      {$set:{quotaLeaseUntil:new Date(now.getTime()+180_000),quotaLeaseToken:lease}},{timestamps:false});
    if(!account) return fail(409,'Confirm the account email and wait for any current request to finish');
    try {
      const [running,upload,subscription]=await Promise.all([
        Processing.exists({owner:target,active:true}),
        Project.exists({owner:target,uploadExpires:{$gt:now}}),
        Subscription.exists({owner:target,status:{$nin:['cancelled','completed','expired']}}),
      ]);
      if(running || upload) return fail(409,'Wait for active jobs and upload links to finish or expire before deleting');
      if(subscription) return fail(409,'Cancel active subscriptions before deleting this account');
      const [projects,exports]=await Promise.all([
        Project.find({owner:target}).select('_id source preview thumbnail uploadKey').lean(),
        Processing.find({owner:target,kind:'render'}).select('_id result localExportName').lean(),
      ]);
      if(accountPreview && (projects.some(p=>p.source||p.preview||p.thumbnail||p.uploadKey)||exports.some(job=>job.result)))
        return fail(409,'Delete this account through its cloud backend to remove Cloudflare media');
      const disabled=await User.updateOne({_id:target,quotaLeaseToken:lease},
        {$set:{disabled:true,deletionStartedAt:account.deletionStartedAt??now},$inc:{sessionVersion:1}});
      if(!disabled.matchedCount) return fail(409,'The account changed. Refresh and try again.');
      try {
        if(!accountPreview) await purgeAccountMedia(s3,bucket,target,AbortSignal.timeout(90_000));
        for(const job of exports) if(job.localExportName) await rm(join(localExportDirectory,job._id+'.mp4'),{force:true});
      } catch(error) {
        if(error instanceof HttpError) throw error;
        log.error({error:(error as Error).name},'Account media removal failed');
        return fail(503,'Media cleanup did not finish. The account is disabled. Retry deletion.');
      }
      const targets=[target,...projects.map(p=>String(p._id))];
      await Subscription.deleteMany({owner:target});
      await Promise.all([
        Session.deleteMany({user:target}),SubscriptionPayment.deleteMany({owner:target}),ExportPurchase.deleteMany({owner:target}),
        AuditEvent.deleteMany({$or:[{actor:target},{target:{$in:targets}}]}),
        User.updateMany({'adminChanges.actor':target},{$pull:{adminChanges:{actor:target}}}),
        TemplateOrderConfig.updateMany({'adminChanges.actor':target},{$pull:{adminChanges:{actor:target}}}),
        OnboardingCatalog.updateMany({'adminChanges.actor':target},{$pull:{adminChanges:{actor:target}}}),
        Processing.updateMany({'adminChange.actor':target},{$unset:{adminChange:1}}),
      ]);
      await Processing.deleteMany({owner:target});
      await Project.deleteMany({owner:target});
      const deleted=await User.deleteOne({_id:target,quotaLeaseToken:lease});
      if(!deleted.deletedCount) return fail(409,'The account changed. Retry deletion.');
      res.json({ok:true});
    } finally {
      await releaseAccountQuota(target,lease).catch(()=>log.warn('Account deletion lock could not be released'));
    }
  });
  routes.patch('/admin/users/:id',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(target===owner(res)) return fail(400,'Use another administrator to change your access');
    const {reason,...patch}=z.object({reason:auditReason,disabled:z.boolean().optional(),storageLimit:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
      jobLimit:z.number().int().min(0).max(10).optional()}).parse(req.body);
    if(!Object.keys(patch).length) return fail(400,'Choose an account setting to update');
    const previous=await User.findById(target).select('disabled storageLimit jobLimit updatedAt').lean() ?? fail(404,'User unavailable');
    const result=await User.updateOne({_id:target,updatedAt:previous.updatedAt,deletionStartedAt:null},{
      $set:patch,...(patch.disabled?{$inc:{sessionVersion:1}}:{}),$push:{adminChanges:{actor:owner(res),action:'Account settings updated',reason,
        before:Object.fromEntries(Object.keys(patch).map(key=>[key,previous[key as keyof typeof patch]])),after:patch,at:new Date()}},
    });
    if(!result.modifiedCount) return fail(409,'The account changed. Refresh and try again.');
    res.json({});
  });
  app.use((_req,res)=>res.status(404).json({error:'Endpoint unavailable'}));
  app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
    if(error instanceof HttpError) return res.status(error.status).json({error:error.message});
    if(error instanceof z.ZodError) return res.status(400).json({error:error.issues[0]?.message || 'Invalid request'});
    const info=error as {status?:number;code?:number;name?:string};
    if(info.status===413 || info.status===400) return res.status(info.status).json({error:'Malformed or oversized request'});
    if(info.code===11000) return res.status(409).json({error:'That record already exists'});
    log.error({error:info.name},'Request failed');
    res.status(500).json({error:'An internal error occurred'});
  });
  let stopMaintenance:(()=>Promise<void>)|undefined;
  return {
    app,
    startMaintenance:()=>{if(queue) stopMaintenance ??= startMaintenance(queue,s3,bucket,log,connection);},
    close:async()=>{
      await stopMaintenance?.();
      await Promise.all(Object.values(queue ?? {}).map(q=>q.close()));
      s3.destroy();
    },
  };
}
