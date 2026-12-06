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
import { Types } from 'mongoose';
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import nodemailer from 'nodemailer';
import { User, Session, Project, Processing } from '../../shared/db.js';
import { storageEnv, redisConnection } from '../../shared/config.js';
import { storageClient } from '../../shared/storage.js';
import { defaultStyle, editorSchema, language, exportSettings, queues, styleSchema, type QueueName } from '../../shared/editor.js';
import { subtitleFile } from '../../shared/subtitles.js';
import {
  multipartPartSize, multipartThreshold, completionSchema, uploadTokenSchema, uploadFields,
  stageMultipart, signedParts, discardUpload, headUpload, confirmMultipart,
} from './uploads.js';
import { addProcessingJob, startMaintenance, type JobQueues } from './maintenance.js';

export const envSchema = storageEnv.extend({
  FRONTEND_URL:z.url(), JWT_ACCESS_SECRET:z.string().min(32), JWT_REFRESH_SECRET:z.string().min(32),
  NODE_ENV:z.enum(['development','test','production']).default('development'),
  PORT:z.coerce.number().int().min(1).default(5000),
  MAX_UPLOAD_SIZE_MB:z.coerce.number().int().min(1).max(1024).default(256),
  SIGNED_URL_EXPIRY_SECONDS:z.coerce.number().int().min(60).max(3600).default(900),
  SMTP_URL:z.string().optional(), MAIL_FROM:z.string().optional(),
  TRUST_PROXY_HOPS:z.coerce.number().int().min(0).max(3).default(0),
});
type Env = z.infer<typeof envSchema>;
class HttpError extends Error {
  constructor(readonly status:number,message:string){super(message);}
}
const fail = (status:number,message:string):never => {throw new HttpError(status,message);};
const id = (value:unknown) => z.string().regex(/^[a-f0-9]{24}$/).parse(value);
const email = z.email().max(254).transform(v=>v.toLowerCase());
const password = z.string().min(10).max(72).refine(value => Buffer.byteLength(value) <= 72);
const name = z.string().trim().min(1).max(100);
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
const mime = z.enum(['video/mp4','video/quicktime','video/webm']);
const projectList = 'name duration width height updatedAt thumbnail source';

export function createApp(env:Env) {
  const app = express();
  const log = pino();
  const origin = new URL(env.FRONTEND_URL).origin;
  const bucket = env.R2_BUCKET_NAME;
  const s3 = storageClient(env);
  const connection = {...redisConnection(env.REDIS_URL),maxRetriesPerRequest:1,commandTimeout:5000};
  const queue = Object.fromEntries(queues.map(kind=>[kind,new Queue(kind,{connection})])) as JobQueues;
  for (const q of Object.values(queue)) q.on('error', err=>log.error({error:err.name,queue:q.name},'Queue connection failed'));
  const secure = env.NODE_ENV === 'production';
  const cookie = {httpOnly:true,secure,sameSite:'lax' as const,path:'/'};
  const accessAge = 15*60;
  const refreshAge = 14*24*3600;
  const signMedia = (key:string) => getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key}),
    {expiresIn:env.SIGNED_URL_EXPIRY_SECONDS});
  const sessionKey = (token:string) => hash(env.JWT_REFRESH_SECRET + ':' + token);
  async function issue(res:Response,userId:string) {
    const refresh = randomBytes(48).toString('base64url');
    const session = await Session.create({user:userId,tokenHash:sessionKey(refresh),expires:new Date(Date.now()+refreshAge*1000)});
    res.cookie('cr_access',jwt.sign({sid:String(session._id)},env.JWT_ACCESS_SECRET,{subject:userId,algorithm:'HS256',expiresIn:accessAge}),{...cookie,maxAge:accessAge*1000});
    res.cookie('cr_refresh',refresh,{...cookie,maxAge:refreshAge*1000});
  }
  const auth = async (req:Request,res:Response,next:NextFunction) => {
    let claims:jwt.JwtPayload;
    try { claims = jwt.verify(req.cookies.cr_access || '',env.JWT_ACCESS_SECRET,{algorithms:['HS256']}) as jwt.JwtPayload; }
    catch { return fail(401,'Sign in to continue'); }
    const session = await Session.exists({_id:claims.sid,user:claims.sub,expires:{$gt:new Date()}});
    const user = session && await User.findOne({_id:claims.sub,disabled:false});
    if (!user) return fail(401,'Sign in to continue');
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
  const mediaProject = async (project:Awaited<ReturnType<typeof findProject>>) => ({
    id:String(project._id),name:project.name,revision:project.revision,editor:project.editor,transcript:project.transcript,
    duration:project.duration,width:project.width,height:project.height,audio:project.audio,
    uploaded:Boolean(project.source), video:project.preview ? await signMedia(project.preview) : null,
  });
  async function withQuota<T>(res:Response,operation:()=>Promise<T>) {
    const user=owner(res);
    const token=randomUUID();
    const lease=await User.updateOne({_id:user,disabled:false,$or:[
      {quotaLeaseUntil:null},{quotaLeaseUntil:{$lt:new Date()}},
    ]},{$set:{quotaLeaseUntil:new Date(Date.now()+120_000),quotaLeaseToken:token}},{timestamps:false});
    if(!lease.modifiedCount) return fail(409,'Your account is handling another request. Try again.');
    try {
      return await operation();
    } finally {
      await User.updateOne({_id:user,quotaLeaseToken:token},
        {$unset:{quotaLeaseUntil:1,quotaLeaseToken:1}},{timestamps:false})
        .catch(()=>log.warn('Account quota lock could not be released'));
    }
  }
  async function enqueue(res:Response, project:string, kind:QueueName,snapshot:unknown) {
    let job;
    const create=()=>Processing.create({owner:owner(res),project,kind,snapshot});
    try {
      job=kind==='cleanup' ? await create() : await withQuota(res,async()=>{
        await jobLimit(res);
        if(!await Project.exists({_id:project,owner:owner(res),deleted:false})) return fail(404,'Project unavailable');
        return create();
      });
    }
    catch (error) {
      if ((error as {code?:number}).code === 11000) return fail(409,'This operation is already queued');
      throw error;
    }
    try {
      await addProcessingJob(queue,kind,String(job._id));
    } catch {
      log.warn({job:String(job._id),kind},'Processing is recorded and awaits queue recovery');
    }
    return {id:String(job._id),status:'queued'};
  }
  async function jobLimit(res:Response) {
    if(await Processing.countDocuments({owner:owner(res),active:true,kind:{$ne:'cleanup'}}) >= res.locals.user.jobLimit) {
      fail(429,'Your processing slots are in use');
    }
  }
  async function usage(user:string,excludePending?:Types.ObjectId) {
    const owner=new Types.ObjectId(user);
    const reservation={ $and:[{$gt:['$uploadExpires',new Date()]},
      ...(excludePending ? [{$ne:['$_id',excludePending]}] : [])] };
    const [projects,jobs] = await Promise.all([
      Project.aggregate<{sourceBytes:number;previewBytes:number;pendingBytes:number}>([
        {$match:{owner,deleted:false}},
        {$group:{_id:null,sourceBytes:{$sum:'$bytes'},
          previewBytes:{$sum:{$add:[{$ifNull:['$previewBytes',0]},{$ifNull:['$thumbnailBytes',0]}]}},
          pendingBytes:{$sum:{$cond:[reservation,{$ifNull:['$uploadBytes',0]},0]}}}},
      ]),
      Processing.aggregate<{jobs:number;exportBytes:number;activeJobs:number;transcriptionTokens:number;transcriptionCalls:number}>([
        {$match:{owner,kind:{$in:['render','transcription']}}},
        {$group:{_id:null,jobs:{$sum:1},exportBytes:{$sum:{$cond:[{$eq:['$status','completed']},{$ifNull:['$bytes',0]},0]}},
          activeJobs:{$sum:{$cond:['$active',1,0]}},
          transcriptionTokens:{$sum:{$ifNull:['$apiTokens','$usage.totalTokenCount',0]}},
          transcriptionCalls:{$sum:{$ifNull:['$apiCalls',{$cond:[{$eq:['$kind','transcription']},{$cond:['$usage',1,0]},0]}]}}}},
      ]),
    ]);
    const {sourceBytes=0,previewBytes=0,pendingBytes=0}=projects[0] || {};
    const {exportBytes=0,activeJobs=0,jobs:count=0,transcriptionTokens=0,transcriptionCalls=0}=jobs[0] || {};
    return {bytes:sourceBytes+previewBytes+exportBytes,sourceBytes,previewBytes,exportBytes,pendingBytes,activeJobs,jobs:count,transcriptionTokens,transcriptionCalls};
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
  app.use(helmet(),express.json({limit:'4mb'}),cookieParser());
  app.use('/api',(req,res,next)=>{
    if(req.headers.origin === origin) {
      res.set('Access-Control-Allow-Origin',origin).set('Access-Control-Allow-Credentials','true').vary('Origin');
    }
    if (req.method === 'OPTIONS') {
      if(req.headers.origin !== origin) return fail(403,'Origin rejected');
      res.set('Access-Control-Allow-Methods','GET, POST, PATCH, PUT, DELETE').set('Access-Control-Allow-Headers','Content-Type');
      return res.sendStatus(204);
    }
    if (!['GET','HEAD'].includes(req.method) && req.headers.origin !== origin) return fail(403,'Origin rejected');
    next();
  });
  app.use('/api',rateLimit({windowMs:60000,limit:240,message:{error:'Too many requests'}}));
  app.get(['/api/health','/api/v1/health'], async (_req,res)=>{
    await queue.metadata.waitUntilReady();
    await Project.db.db!.admin().ping();
    res.json({status:'ok'});
  });
  const routes = express.Router();
  app.use(['/api/v1','/api'],routes);
  const slow = rateLimit({windowMs:15*60000,limit:30,message:{error:'Too many authentication attempts'}});
  routes.post('/auth/signup',slow,async(req,res)=>{
    const fields = z.object({email,name,password}).parse(req.body);
    if (await User.exists({email:fields.email})) return fail(409,'That email is already registered');
    const user=await User.create({email:fields.email,name:fields.name,hash:await bcrypt.hash(fields.password,12),lastSeen:new Date()});
    await issue(res,String(user._id));
    res.status(201).json({name:user.name});
  });
  routes.post('/auth/login',slow,async(req,res)=>{
    const fields=z.object({email,password:z.string().max(72)}).parse(req.body);
    const user=await User.findOne({email:fields.email,disabled:false}).select('+hash');
    if(!user || !await bcrypt.compare(fields.password,user.hash)) return fail(401,'Email or password is incorrect');
    await issue(res,String(user._id));
    await User.updateOne({_id:user._id},{lastSeen:new Date()});
    res.json({name:user.name});
  });
  routes.post('/auth/refresh',async(req,res)=>{
    const previous=await Session.findOneAndDelete({tokenHash:sessionKey(req.cookies.cr_refresh || ''),expires:{$gt:new Date()}});
    if(!previous || !await User.exists({_id:previous.user,disabled:false})) return fail(401,'Session expired');
    await issue(res,String(previous.user));
    res.json({});
  });
  routes.post('/auth/logout',async(req,res)=>{
    await Session.deleteOne({tokenHash:sessionKey(req.cookies.cr_refresh || '')});
    res.clearCookie('cr_access',cookie).clearCookie('cr_refresh',cookie).json({});
  });
  routes.post('/auth/forgot',slow,async(req,res)=>{
    const address=z.object({email}).parse(req.body).email;
    if(!env.SMTP_URL || !env.MAIL_FROM) return fail(503,'Password recovery email is unavailable');
    const token=randomBytes(32).toString('hex');
    const user=await User.findOneAndUpdate({email:address,disabled:false},{resetHash:hash(token),resetExpiry:new Date(Date.now()+1800000)});
    if(user) await nodemailer.createTransport(env.SMTP_URL).sendMail({from:env.MAIL_FROM,to:address,subject:'Reset your Captionroom password',
      text:'Reset your password within 30 minutes: '+origin+'/reset-password?token='+token});
    res.json({});
  });
  routes.post('/auth/reset',slow,async(req,res)=>{
    const fields=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),password}).parse(req.body);
    const user=await User.findOneAndUpdate({resetHash:hash(fields.token),resetExpiry:{$gt:new Date()},disabled:false},
      {$set:{hash:await bcrypt.hash(fields.password,12)},$unset:{resetHash:1,resetExpiry:1}});
    if(!user) return fail(400,'Reset link is invalid or expired');
    await Session.deleteMany({user:user._id});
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
  routes.use(auth);
  routes.get('/account',async(_req,res)=>{
    const user=res.locals.user;
    res.json({name:user.name,email:user.email,role:user.role,templates:user.templates,...await usage(owner(res)),
      storageLimit:user.storageLimit,jobLimit:user.jobLimit});
  });
  routes.get('/account/usage',async(_req,res)=>res.json(await usage(owner(res))));
  routes.patch('/account',async(req,res)=>{
    await User.updateOne({_id:owner(res)},z.object({name}).parse(req.body));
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
    if(!user || !await bcrypt.compare(data.current,user.hash)) return fail(400,'Current password is incorrect');
    await User.updateOne({_id:user._id},{hash:await bcrypt.hash(data.password,12)});
    await Session.deleteMany({user:user._id});
    await issue(res,String(user._id));
    res.json({});
  });
  routes.get('/projects',async(req,res)=>{
    const {search,sort,page}=z.object({search:z.string().max(100).default(''),sort:z.enum(['recent','name']).default('recent'),page:z.coerce.number().int().min(1).max(1000).default(1)}).parse(req.query);
    const filter={owner:owner(res),deleted:false,...(search ? {name:{$regex:search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'}} : {})};
    const docs=await Project.find(filter).select(projectList).sort(sort==='name'?{name:1,_id:1}:{updatedAt:-1,_id:1}).skip((page-1)*24).limit(25).lean();
    const slotOccupied=docs.length>0 || Boolean(await Project.exists({owner:owner(res),deleted:false}));
    res.json({more:docs.length>24,slotOccupied,projects:await Promise.all(docs.slice(0,24).map(async p=>({
      id:String(p._id),name:p.name,duration:p.duration,updatedAt:p.updatedAt,
      thumbnail:p.thumbnail ? await signMedia(p.thumbnail) : null,status:p.duration ? 'Ready' : p.source ? 'Processing' : 'Awaiting video',
    })))});
  });
  routes.post('/projects',async(req,res)=>{
    const fields=z.object({name}).parse(req.body);
    const p=await withQuota(res,async()=>{
      if(await Project.exists({owner:owner(res),deleted:false})) return fail(409,'Delete your existing project before creating another.');
      return Project.create({...fields,owner:owner(res),editor:{captions:[],style:defaultStyle}});
    });
    res.status(201).json({id:String(p._id)});
  });
  routes.get('/projects/:id',async(req,res)=>res.json(await mediaProject(await findProject(req,res))));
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
      return await Project.findOneAndUpdate({_id:p._id,deleted:false},{$set:{deleted:true}}) ?? fail(404,'Project unavailable');
    });
    if(latest.uploadKey) {
      try {
        await discardUpload(s3,bucket,latest.uploadKey,latest.uploadMultipartId);
        await Project.updateOne({_id:p._id,uploadKey:latest.uploadKey},{$unset:uploadFields});
      } catch { log.warn('Project staging cleanup will be retried'); }
    }
    const keys=[latest.source,latest.preview,latest.thumbnail].filter(Boolean);
    await enqueue(res,String(p._id),'cleanup',{keys});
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
  routes.post('/projects/:id/upload',async(req,res)=>{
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
        if(await Project.exists({_id:{$ne:p._id},owner:owner(res),deleted:false})) return fail(409,'Delete your other projects before uploading a video.');
        const {bytes,pendingBytes}=await usage(owner(res),p._id);
        if(data.bytes+bytes+pendingBytes>res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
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
    const p=await findProject(req,res);
    const {uploadToken,parts}=completionSchema.parse(req.body || {});
    await jobLimit(res);
    if(!p.source) {
      if(await Project.exists({_id:{$ne:p._id},owner:owner(res),deleted:false})) return fail(409,'Delete your other projects before uploading a video.');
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
    res.status(202).json(await enqueue(res,String(p._id),'metadata',{}));
  });
  routes.post('/projects/:id/transcribe',async(req,res)=>{
    const p=await findProject(req,res);
    if(!p.duration || !p.audio) return fail(409,'A processed video with audio is required');
    res.status(202).json(await enqueue(res,String(p._id),'transcription',{...language.parse(req.body),revision:p.revision}));
  });
  routes.post('/projects/:id/exports',async(req,res)=>{
    const p=await findProject(req,res);
    if(!p.duration || !p.source) return fail(409,'Video is still processing');
    const {bytes,pendingBytes}=await usage(owner(res));
    if(bytes+pendingBytes >= res.locals.user.storageLimit) return fail(413,'Storage allowance exceeded');
    const {revision,...settings}=exportSettings.extend({revision:z.number().int().nonnegative()}).parse(req.body);
    if(p.revision!==revision) return fail(409,'Project changed before export. Reload and try again.');
    res.status(202).json(await enqueue(res,String(p._id),'render',{...settings,editor:p.editor,source:p.source,width:p.width,height:p.height,duration:p.duration}));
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
    const jobs=await Processing.find({owner:owner(res),kind:'render',status:'completed'}).select('project createdAt bytes').sort({createdAt:-1}).limit(100).lean();
    res.json(jobs.map(j=>({...j,id:String(j._id)})));
  });
  routes.get('/jobs/:id/download',async(req,res)=>{
    const job=await Processing.findOne({_id:id(req.params.id),owner:owner(res),kind:'render',status:'completed'});
    if(!job?.result) return fail(404,'Export is unavailable');
    res.redirect(await signMedia(job.result));
  });
  routes.post('/jobs/:id/cancel',async(req,res)=>{
    const job=await Processing.findOneAndUpdate({_id:id(req.params.id),owner:owner(res),active:true,kind:{$ne:'cleanup'}},{status:'cancelling'});
    if(!job) return fail(409,'This job is no longer active');
    const queued=await queue[job.kind as QueueName].getJob(String(job._id));
    if(queued && ['waiting','delayed','prioritized'].includes(await queued.getState())) {
      const removed=await queued.remove().then(()=>true,()=>false);
      if(removed) await Processing.updateOne({_id:job._id,status:'cancelling'},{status:'cancelled',active:false});
    }
    res.json({});
  });
  routes.get('/admin',admin,async(_req,res)=>{
    const [users,activeUsers,projects,videos,usage,list,worker]=await Promise.all([
      User.countDocuments(),User.countDocuments({lastSeen:{$gte:new Date(Date.now()-86400000*30)},disabled:false}),
      Project.countDocuments({deleted:false}),Project.countDocuments({deleted:false,source:{$type:'string'}}),
      adminUsage(),
      User.find().select('name email role disabled lastSeen jobLimit storageLimit').limit(100).lean(),
      queue.metadata.getWorkers(),
    ]);
    res.json({users,activeUsers,projects,videos,...usage,list,worker:worker.length});
  });
  routes.get('/admin/usage',admin,async(_req,res)=>res.json(await adminUsage()));
  routes.patch('/admin/users/:id',admin,async(req,res)=>{
    const target=id(req.params.id);
    if(target===owner(res)) return fail(400,'Use another administrator to change your access');
    const patch=z.object({disabled:z.boolean().optional(),storageLimit:z.number().int().min(0).optional(),jobLimit:z.number().int().min(0).max(10).optional()}).parse(req.body);
    if(!await User.findByIdAndUpdate(target,patch)) return fail(404,'User unavailable');
    if(patch.disabled) await Session.deleteMany({user:target});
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
    startMaintenance:()=>{stopMaintenance ??= startMaintenance(queue,s3,bucket,log);},
    close:async()=>{
      await stopMaintenance?.();
      await Promise.all(Object.values(queue).map(q=>q.close()));
      s3.destroy();
    },
  };
}

