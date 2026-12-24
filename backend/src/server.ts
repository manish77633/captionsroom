import mongoose from 'mongoose';
import { createApp,envSchema } from './app.js';
import { resolveEnvAdminCredentials, syncMongoEnvAdmin } from './mongo-admin.js';
import { User, Session, Project, Processing, ExportPurchase, Subscription, SubscriptionPayment } from '../../shared/db.js';

const config=envSchema.safeParse(process.env);
if(!config.success) throw new Error('Invalid configuration: '+config.error.issues.map(i=>i.path.join('.')).join(', '));
await mongoose.connect(config.data.MONGODB_URI);
await Promise.all([User.init(),Session.init(),Project.init(),Processing.init(),ExportPurchase.init(),Subscription.init(),SubscriptionPayment.init()]);
const adminCredentials=resolveEnvAdminCredentials(process.env,config.data.NODE_ENV);
if(await syncMongoEnvAdmin(User,adminCredentials)) console.info('Captionroom API: synced administrator account '+adminCredentials!.email);
const {app,close,startMaintenance}=createApp(config.data);
startMaintenance();
const server=app.listen(config.data.PORT,'0.0.0.0',()=>console.info('Captionroom API listening on '+config.data.PORT));
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(async()=>{
  await close();
  await mongoose.disconnect();
}));

