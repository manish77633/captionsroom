import {randomBytes} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseEnv} from 'node:util';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {createApp,envSchema} from './app.js';
import {billingEnv} from './billing.js';
import {User, Session, Project, Processing, ExportPurchase} from '../../shared/db.js';

const mockMode=process.env.CAPTIONROOM_ADAPTER_MODE==='mock';
const mockMongo=process.env.MOCK_MONGODB_URI ?? 'mongodb://127.0.0.1:27017';
if(mockMode && !/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/)?$/.test(mockMongo))
  throw new Error('Mock database must use a credential-free loopback MongoDB endpoint');
const credentialsPath=resolve('backend/.env.account-preview');
if(!existsSync(credentialsPath)) writeFileSync(credentialsPath,
  'ADMIN_EMAIL=admin@captionroom.example\nADMIN_PASSWORD='+randomBytes(18).toString('base64url')+'\n',{flag:'wx',mode:0o600});
const credentials=parseEnv(readFileSync(credentialsPath,'utf8'));
const adminEmail=credentials.ADMIN_EMAIL?.trim().toLowerCase();
const demoEmail=credentials.DEMO_EMAIL?.trim().toLowerCase();
const {ADMIN_PASSWORD:adminPassword,DEMO_PASSWORD:demoPassword}=credentials;
if(!adminEmail || !adminPassword) throw new Error('The local account preview requires ADMIN_EMAIL and ADMIN_PASSWORD');
if(Boolean(demoEmail)!==Boolean(demoPassword) || demoEmail===adminEmail)
  throw new Error('Configure both demo credentials with an email distinct from the administrator');
if([adminPassword,demoPassword].some(password=>password && Buffer.byteLength(password)>72))
  throw new Error('Preview passwords must be at most 72 bytes');
const testBilling = !mockMode && process.env.RAZORPAY_KEY_ID?.trim().startsWith('rzp_test_')
  ? billingEnv.parse(process.env)
  : {};
const env=envSchema.parse({
  ...testBilling,
  NODE_ENV:'development',
  MONGODB_URI:mockMode?mockMongo:process.env.MONGODB_URI,
  FRONTEND_URL:process.env.ACCOUNT_PREVIEW_FRONTEND_URL ?? 'http://localhost:3000',
  PORT:process.env.ACCOUNT_PREVIEW_PORT,
  SMTP_URL:mockMode?undefined:process.env.SMTP_URL,
  MAIL_FROM:mockMode?undefined:process.env.MAIL_FROM,
  GOOGLE_CLIENT_ID:process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET:process.env.GOOGLE_CLIENT_SECRET,
  REDIS_URL:'redis://127.0.0.1:6379',
  R2_ENDPOINT:'https://account-preview.example.invalid',
  R2_ACCESS_KEY_ID:'account-preview',
  R2_SECRET_ACCESS_KEY:'account-preview',
  R2_BUCKET_NAME:'account-preview',
  JWT_ACCESS_SECRET:randomBytes(48).toString('base64url'),
  JWT_REFRESH_SECRET:randomBytes(48).toString('base64url'),
});
await mongoose.connect(env.MONGODB_URI,{dbName:process.env.ACCOUNT_PREVIEW_DB ?? 'captionroom_local_account_preview',serverSelectionTimeoutMS:6000});
await Promise.all([User.init(),Session.init(),Project.init(),Processing.init(),ExportPurchase.init()]);
await User.updateOne({email:adminEmail},{$set:{
  name:'Preview Administrator', role:'admin', disabled:false, hash:await bcrypt.hash(adminPassword,12),
}},{upsert:true});

if(demoEmail && demoPassword){
  if(await User.exists({email:demoEmail,role:'admin'})) throw new Error('The demo email already belongs to an administrator');
  await User.updateOne({email:demoEmail,role:'user'},{
    $set:{disabled:false,hash:await bcrypt.hash(demoPassword,12)},
    $setOnInsert:{name:'Demo User'},
  },{upsert:true});
} else if(mockMode) {
  await User.updateOne({email:'demo@example.com'},{$setOnInsert:{name:'Demo User',role:'user',disabled:false}},{upsert:true});
}
const {app,close}=createApp(env,{accountPreview:true,mockMode});
const server=app.listen(env.PORT,'127.0.0.1',()=>console.info('Account preview listening on http://127.0.0.1:'+env.PORT));
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(async()=>{
  await close();
  await mongoose.disconnect();
}));
