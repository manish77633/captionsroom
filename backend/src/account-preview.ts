import {randomBytes} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseEnv} from 'node:util';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {createApp,envSchema} from './app.js';
import {User, Session, Project, Processing} from '../../shared/db.js';

const mockMode=process.env.CAPTIONROOM_ADAPTER_MODE==='mock';
const mockMongo=process.env.MOCK_MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
if(mockMode && !/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/)?$/.test(mockMongo))
  throw new Error('Mock database must use a credential-free loopback MongoDB endpoint');
const credentialsPath=resolve('backend/.env.account-preview');
if(!existsSync(credentialsPath)) writeFileSync(credentialsPath,
  'ADMIN_EMAIL=admin@captionroom.example\nADMIN_PASSWORD='+randomBytes(18).toString('base64url')+'\n',{flag:'wx',mode:0o600});
const credentials=parseEnv(readFileSync(credentialsPath,'utf8'));
const {ADMIN_EMAIL:adminEmail,ADMIN_PASSWORD:adminPassword}=credentials;
if(!adminEmail || !adminPassword) throw new Error('The local account preview requires ADMIN_EMAIL and ADMIN_PASSWORD');
const env=envSchema.parse({
  NODE_ENV:'development',
  MONGODB_URI:mockMode?mockMongo:process.env.MONGODB_URI,
  FRONTEND_URL:process.env.ACCOUNT_PREVIEW_FRONTEND_URL ?? 'http://localhost:3000',
  PORT:process.env.ACCOUNT_PREVIEW_PORT,
  REDIS_URL:'redis://127.0.0.1:6379',
  R2_ENDPOINT:'https://account-preview.example.invalid',
  R2_ACCESS_KEY_ID:'account-preview',
  R2_SECRET_ACCESS_KEY:'account-preview',
  R2_BUCKET_NAME:'account-preview',
  JWT_ACCESS_SECRET:randomBytes(48).toString('base64url'),
  JWT_REFRESH_SECRET:randomBytes(48).toString('base64url'),
});
await mongoose.connect(env.MONGODB_URI,{dbName:process.env.ACCOUNT_PREVIEW_DB ?? 'captionroom_local_account_preview',serverSelectionTimeoutMS:6000});
await Promise.all([User.init(),Session.init(),Project.init(),Processing.init()]);
await User.updateOne({email:adminEmail},{$set:{
  name:'Preview Administrator', role:'admin', disabled:false, hash:await bcrypt.hash(adminPassword,12),
}},{upsert:true});

if(mockMode) await User.updateOne({email:'demo@example.com'},{$setOnInsert:{name:'Demo User',role:'user',disabled:false}},{upsert:true});
const {app,close}=createApp(env,{accountPreview:true,mockMode});
const server=app.listen(env.PORT,'127.0.0.1',()=>console.info('Account preview listening on http://127.0.0.1:'+env.PORT));
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(async()=>{
  await close();
  await mongoose.disconnect();
}));
