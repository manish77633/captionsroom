import nodemailer from 'nodemailer';
import {AuditEvent} from './audit-event.js';
import {defaultTemplateOrder} from '../../shared/template-order.js';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { ExportPurchase, OnboardingCatalog, Processing, Project, Session, Subscription, SubscriptionPayment, TemplateOrderConfig, User } from '../../shared/db.js';

vi.mock('bullmq',()=>({
  Queue:class {
    on(){}
    async close(){}
  },
}));
import { createApp, envSchema } from './app.js';

const origin='http://localhost:3000';
const testEnv=envSchema.parse({
  BROWSER_FIRST_MEDIA:'0',
  FRONTEND_URL:origin,JWT_ACCESS_SECRET:'test-access-secret-not-for-production',
  JWT_REFRESH_SECRET:'test-refresh-secret-not-for-production',NODE_ENV:'test',
  MONGODB_URI:'mongodb://127.0.0.1:27017/captionroom',
  REDIS_URL:'redis://127.0.0.1:6379',R2_ENDPOINT:'https://example.invalid',
  R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',
});
const {app,close}=createApp(testEnv);
afterAll(close);

describe('API boundaries',()=>{
  it('requires a verified ₹9 order for a Free MP4 and rejects a replayed or foreign purchase',async()=>{
    const deployment=createApp({...testEnv,NODE_ENV:'development',RAZORPAY_KEY_ID:'rzp_test_example',
      RAZORPAY_KEY_SECRET:'test-secret',RAZORPAY_WEBHOOK_SECRET:'test-webhook'});
    const owner='0123456789abcdef01234567',project='0123456789abcdef01234568',job='0123456789abcdef01234569';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const account={_id:owner,role:'user',storageLimit:1000000,emailVerifiedAt:new Date(),adminWebPlan:undefined as string|undefined};
    let purchase:{_id:string;owner:string;orderId:string;paidAt?:Date}|undefined;
    let captured=false;
    let used=false;
    let amountPaid=900;
    const razorpay=vi.spyOn(globalThis,'fetch').mockImplementation(async (url,options)=>{
      if(options?.method==='POST'){
        const order=JSON.parse(String(options.body));
        expect(order).toMatchObject({amount:900,currency:'INR',partial_payment:false});
        return Response.json({id:'order_Example',receipt:order.receipt,amount:900,currency:'INR',amount_paid:0,status:'created'});
      }
      expect(String(url)).toMatch(/\/orders\/order_Example$/);
      return Response.json({id:'order_Example',receipt:purchase?._id,amount:900,currency:'INR',amount_paid:captured?amountPaid:0,
        status:captured?'paid':'attempted'});
    });
    const mocks=[razorpay,
      vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never),
      vi.spyOn(User,'findOne').mockResolvedValue(account as never),
      vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never),
      vi.spyOn(Project,'findOne').mockResolvedValue({_id:project,source:'example.mp4',duration:45,revision:0,editor:{}} as never),
      vi.spyOn(Project,'exists').mockResolvedValue({_id:project} as never),
      vi.spyOn(Project,'aggregate').mockResolvedValue([]),vi.spyOn(Processing,'aggregate').mockResolvedValue([]),
      vi.spyOn(Processing,'countDocuments').mockResolvedValue(0),
      vi.spyOn(Processing,'findOne').mockReturnValue({select:async()=>null} as never),
      vi.spyOn(Processing,'exists').mockImplementation(()=>Promise.resolve(used?{_id:job}:null) as never),
      vi.spyOn(Processing,'create').mockImplementation(value=>{
        if((value as {exportPurchase?:string}).exportPurchase) used=true;
        return Promise.resolve({_id:job}) as never;
      }),
      vi.spyOn(Subscription,'find').mockReturnValue({select:()=>({lean:async()=>[]})} as never),
      vi.spyOn(ExportPurchase,'findOne').mockImplementation(()=>Promise.resolve(purchase) as never),
      vi.spyOn(ExportPurchase,'create').mockImplementation(value=>{
        const record=value as unknown as NonNullable<typeof purchase>;
        purchase={...record,_id:String(record._id)};
        return Promise.resolve(purchase) as never;
      }),
      vi.spyOn(ExportPurchase,'updateOne').mockImplementation(()=>{
        if(purchase) purchase.paidAt=new Date();
        return Promise.resolve({modifiedCount:1}) as never;
      }),
      vi.spyOn(ExportPurchase,'exists').mockImplementation(filter=>{
        const query=filter as unknown as {_id:string;owner:string};
        return Promise.resolve(purchase?.paidAt && purchase._id===query._id && purchase.owner===query.owner?{_id:purchase._id}:null) as never;
      }),
    ];
    const post=(route:string)=>request(deployment.app).post('/api/projects/'+project+route).set('Origin',origin).set('Cookie','cr_access='+access);
    const render=(purchaseId?:string)=>post('/exports').send({revision:0,resolution:'720',quality:'standard',fps:'30',purchaseId});
    try {
      expect((await render()).status).toBe(402);
      const order=await post('/export-checkout').send({});
      expect(order.body).toMatchObject({required:true,paid:false,orderId:'order_Example'});
      expect((await render(order.body.id)).status).toBe(402);
      captured=true;amountPaid=899;
      expect((await post('/export-checkout').send({purchaseId:order.body.id})).body.paid).toBe(false);
      expect((await render(order.body.id)).status).toBe(402);
      amountPaid=900;
      expect((await post('/export-checkout').send({purchaseId:order.body.id})).body).toMatchObject({paid:true,id:order.body.id});
      expect((await render('0123456789abcdef01234560')).status).toBe(402);
      expect((await render(order.body.id)).status).toBe(202);
      expect((await render(order.body.id)).status).toBe(409);
      account.adminWebPlan='web-creator';
      expect((await render()).status).toBe(202);
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
      await deployment.close();
    }
  });

  it('only lets administrators grant or remove a manual web plan',async()=>{
    const actor='0123456789abcdef01234567', target='0123456789abcdef01234568';
    const cookie='cr_access='+jwt.sign({sid:actor},testEnv.JWT_ACCESS_SECRET,{subject:actor});
    const account={_id:actor,role:'user'};
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:actor} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue(account as never);
    const update=vi.spyOn(User,'updateOne').mockResolvedValue({matchedCount:1} as never);
    const put=()=>request(app).put('/api/admin/users/'+target+'/plan').set('Origin',origin).set('Cookie',cookie);
    try {
      expect((await put().send({plan:'web-studio',reason:'Test grant'})).status).toBe(403);
      expect(update).not.toHaveBeenCalled();
      account.role='admin';
      expect((await put().send({plan:'web-creator',role:'admin',reason:'Test grant'})).status).toBe(400);
      expect((await put().send({plan:'web-creator',reason:'Test grant'})).status).toBe(200);
      expect(update).toHaveBeenCalledWith(expect.objectContaining({_id:target}),expect.objectContaining({$set:{adminWebPlan:'web-creator'}}));
      expect((await put().send({plan:null,reason:'Test revoke'})).status).toBe(200);
      expect(update).toHaveBeenCalledWith(expect.objectContaining({_id:target}),expect.objectContaining({$unset:{adminWebPlan:1}}));
    } finally {
      session.mockRestore();user.mockRestore();update.mockRestore();
    }
  });

  it('guards account deletion and removes only the confirmed account records',async()=>{
    const {app:preview,close:closePreview}=createApp(testEnv,{accountPreview:true});
    const actor='0123456789abcdef01234567', target='0123456789abcdef01234568';
    const cookie='cr_access='+jwt.sign({sid:actor},testEnv.JWT_ACCESS_SECRET,{subject:actor});
    const account={_id:actor,role:'user'};
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:actor} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue(account as never);
    const lock=vi.spyOn(User,'findOneAndUpdate').mockResolvedValue({_id:target} as never);
    const pending=vi.spyOn(Processing,'exists').mockResolvedValueOnce({_id:target} as never).mockResolvedValue(null);
    const deletes=[vi.spyOn(Session,'deleteMany'),vi.spyOn(Subscription,'deleteMany'),vi.spyOn(SubscriptionPayment,'deleteMany'),vi.spyOn(ExportPurchase,'deleteMany'),
      vi.spyOn(Processing,'deleteMany'),vi.spyOn(Project,'deleteMany')];
    const purge=vi.spyOn(User,'deleteOne').mockResolvedValue({deletedCount:1} as never);
    const mocks=[session,user,lock,pending,purge,...deletes.map(mock=>mock.mockResolvedValue({deletedCount:1} as never)),
      vi.spyOn(Project,'exists').mockResolvedValue(null),vi.spyOn(Subscription,'exists').mockResolvedValue(null),
      vi.spyOn(Project,'find').mockReturnValue({select:()=>({lean:async()=>[]})} as never),
      vi.spyOn(Processing,'find').mockReturnValue({select:()=>({lean:async()=>[]})} as never),
      vi.spyOn(User,'updateOne').mockResolvedValue({matchedCount:1} as never),
      vi.spyOn(AuditEvent,'deleteMany').mockResolvedValue({deletedCount:0} as never),
      ...[User,TemplateOrderConfig,OnboardingCatalog,Processing].map(model=>vi.spyOn(model,'updateMany').mockResolvedValue({} as never)),
    ];
    const remove=(id=target)=>request(preview).delete('/api/admin/users/'+id).set('Origin',origin).set('Cookie',cookie)
      .send({email:'fixture@example.com'});
    try {
      expect((await remove()).status).toBe(403);
      account.role='admin';
      expect((await remove(actor)).status).toBe(400);
      expect(lock).not.toHaveBeenCalled();
      expect((await remove()).status).toBe(409);
      expect(purge).not.toHaveBeenCalled();
      expect((await remove()).status).toBe(200);
      expect(lock).toHaveBeenCalledWith(expect.objectContaining({_id:target,email:'fixture@example.com'}),expect.anything(),expect.anything());
      expect(deletes[0]).toHaveBeenCalledWith({user:target});
      for(const deletion of deletes.slice(1)) expect(deletion).toHaveBeenCalledWith({owner:target});
      expect(purge).toHaveBeenCalledWith(expect.objectContaining({_id:target}));
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
      await closePreview();
    }
  });

  it('restricts template order changes to admins and returns the saved gallery order',async()=>{
    const id='0123456789abcdef01234567';
    const access=jwt.sign({sid:id},testEnv.JWT_ACCESS_SECRET,{subject:id});
    let role='user';
    let saved:{revision:number;presets:string[];motion:string[]}|null=null;
    const mocks=[
      vi.spyOn(Session,'exists').mockResolvedValue({_id:id} as never),
      vi.spyOn(User,'findOne').mockImplementation(()=>Promise.resolve({_id:id,role}) as never),
      vi.spyOn(TemplateOrderConfig,'findById').mockReturnValue({select:()=>({lean:async()=>saved})} as never),
      vi.spyOn(TemplateOrderConfig,'updateOne').mockImplementation((_filter,update)=>{
        saved=(update as unknown as {$set:NonNullable<typeof saved>}).$set;
        return Promise.resolve({upsertedCount:1}) as never;
      }),
    ];
    const save=()=>request(app).put('/api/admin/template-order').set('Origin',origin).set('Cookie','cr_access='+access);
    const order={...defaultTemplateOrder,presets:[...defaultTemplateOrder.presets].reverse(),
      removed:['preset:'+defaultTemplateOrder.presets[0]],revision:0};
    try {
      expect((await request(app).get('/api/template-order')).body.presets).toEqual(defaultTemplateOrder.presets);
      expect((await save().send(order)).status).toBe(403);
      role='admin';
      expect((await save().send({...order,presets:[order.presets[0]]})).status).toBe(400);
      expect((await save().send(order)).status).toBe(200);
      expect((await save().send(order)).status).toBe(409);
      expect((await request(app).get('/api/template-order')).body).toEqual({...order,revision:1});
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
    }
  });

  it('sends a signup verification link and gates uploads and transcription until it is redeemed',async()=>{
    const deployment=createApp({...testEnv,SMTP_URL:'smtp://localhost:2525',MAIL_FROM:'studio@example.com'});
    const id='0123456789abcdef01234567', project='0123456789abcdef01234569';
    const account={_id:id,email:'editor@example.com',role:'user',emailVerifiedAt:undefined as Date|undefined};
    let pendingHash:string|undefined;
    const send=vi.fn().mockResolvedValue({});
    const mocks=[
      vi.spyOn(nodemailer,'createTransport').mockReturnValue({sendMail:send} as never),
      vi.spyOn(User,'exists').mockResolvedValue(null),
      vi.spyOn(User,'create').mockResolvedValue(account as never),
      vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never),
      vi.spyOn(Session,'create').mockResolvedValue({_id:id} as never),
      vi.spyOn(Session,'exists').mockResolvedValue({_id:id} as never),
      vi.spyOn(User,'findOne').mockResolvedValue(account as never),
      vi.spyOn(Project,'findOne').mockResolvedValue(null),
      vi.spyOn(User,'findOneAndUpdate').mockImplementation((filter,update)=>{
        const fields=update as {$set:{emailVerificationHash?:string;emailVerifiedAt?:Date}};
        if(fields.$set.emailVerificationHash) pendingHash=fields.$set.emailVerificationHash;
        else {
          const query=filter as unknown as {emailVerificationHash?:string;emailVerificationExpires?:object};
          if(!pendingHash || query.emailVerificationHash!==pendingHash) return Promise.resolve(null) as never;
          expect(query.emailVerificationExpires).toEqual({$gt:expect.any(Date)});
          account.emailVerifiedAt=fields.$set.emailVerifiedAt;
          pendingHash=undefined;
        }
        return Promise.resolve(account) as never;
      }),
    ];
    const client=request.agent(deployment.app);
    const post=(path:string)=>client.post('/api'+path).set('Origin',origin);
    try {
      const signup=await post('/auth/signup').send({email:account.email,name:'Editor',password:'test-password'});
      expect(signup.status).toBe(201);
      expect(signup.body.redirectTo).toBe('/account');
      expect(send).toHaveBeenCalledOnce();
      const token=String(send.mock.calls[0][0].text).match(/token=([a-f0-9]{64})/)?.[1];
      expect(token).toBeDefined();
      expect((await post('/projects/'+project+'/upload').send({})).status).toBe(403);
      expect((await post('/projects/'+project+'/transcribe').send({})).status).toBe(403);
      expect((await post('/auth/verify-email').send({token:'0'.repeat(64)})).status).toBe(400);
      expect((await post('/auth/verify-email').send({token})).status).toBe(200);
      expect((await post('/auth/verify-email').send({token})).status).toBe(400);
      expect((await post('/projects/'+project+'/upload').send({})).status).toBe(404);
      expect((await post('/projects/'+project+'/transcribe').send({})).status).toBe(404);
      expect((await post('/auth/signup').send({email:'test@mailinator.com',name:'Editor',password:'test-password'})).status).toBe(400);
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
      await deployment.close();
    }
  });

  it('enforces plan-specific export and generation limits at the account API',async()=>{
    const owner='0123456789abcdef01234567',project='0123456789abcdef01234569';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const deployment=createApp({...testEnv,RAZORPAY_KEY_ID:'rzp_test_key',RAZORPAY_KEY_SECRET:'unit-test-secret',RAZORPAY_WEBHOOK_SECRET:'test-webhook-secret'});
    const media={_id:project,source:'original.mp4',audio:true,duration:60,revision:0};
    const account={_id:owner,storageLimit:0,role:'user',adminWebPlan:undefined as string|undefined};
    let tier='free';
    const mocks=[vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never),
      vi.spyOn(User,'findOne').mockResolvedValue(account as never),
      vi.spyOn(Project,'findOne').mockImplementation(()=>Promise.resolve(media) as never),
      vi.spyOn(Project,'aggregate').mockResolvedValue([]),
      vi.spyOn(Processing,'aggregate').mockResolvedValue([]),
      vi.spyOn(Subscription,'find').mockReturnValue({select:()=>({lean:async()=>tier==='free'?[]:[{plan:tier}]})} as never)];
    const post=(path:string)=>request(deployment.app).post('/api/projects/'+project+path).set('Origin',origin).set('Cookie','cr_access='+access);
    const render=(resolution:string,quality:string,fps:string)=>post('/exports').send({resolution,quality,fps,revision:0});
    try {
      expect((await render('4k','maximum','60')).status).toBe(403);
      media.duration=61;
      expect((await render('720','standard','30')).status).toBe(422);
      expect((await post('/transcribe').send({spoken:'Hindi',script:'original'})).status).toBe(422);
      tier='web-creator';
      media.duration=300;
      expect((await render('4k','maximum','60')).status).toBe(403);
      expect((await render('1080','high','60')).body.error).toBe('Storage allowance exceeded');
      media.duration=301;
      expect((await render('1080','high','60')).status).toBe(422);
      tier='web-studio';
      media.duration=900;
      expect((await render('4k','maximum','60')).body.error).toBe('Storage allowance exceeded');
      media.duration=901;
      expect((await render('4k','maximum','60')).status).toBe(422);
      tier='free';
      account.role='admin';
      media.duration=901;
      const adminCreate=vi.spyOn(Processing,'create').mockResolvedValue({_id:project} as never);
      const adminLease=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
      const adminExists=vi.spyOn(Project,'exists').mockResolvedValue({_id:project} as never);
      try {
        expect((await render('4k','maximum','60')).status).toBe(202);
      } finally {
        adminCreate.mockRestore();adminLease.mockRestore();adminExists.mockRestore();
      }
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
      await deployment.close();
    }
  });

  it('scopes export deletion to its owner and preserves billed bytes and job history',async()=>{
    const preview=createApp(testEnv,{accountPreview:true});
    const owner='0123456789abcdef01234567';
    const exportId='0123456789abcdef01234568';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'user'} as never);
    const lease=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const find=vi.spyOn(Processing,'findOne').mockResolvedValueOnce(null)
      .mockResolvedValueOnce({status:'completed',bytes:1024} as never)
      .mockResolvedValueOnce({status:'deleted',bytes:1024} as never);
    const change=vi.spyOn(Processing,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const remove=()=>request(preview.app).delete('/api/exports/'+exportId).set('Origin',origin).set('Cookie','cr_access='+access);
    try {
      expect((await remove()).status).toBe(404);
      expect(change).not.toHaveBeenCalled();
      expect((await remove()).status).toBe(200);
      expect(find.mock.calls[1]?.[0]).toMatchObject({owner,kind:'render'});
      expect(change).toHaveBeenCalledWith(expect.objectContaining({owner,status:'completed'}),
        {$set:{status:'deleted'},$unset:{result:1}});
      expect((await remove()).status).toBe(200);
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      session.mockRestore();user.mockRestore();lease.mockRestore();find.mockRestore();change.mockRestore();
      await preview.close();
    }
  });

  it('requires an account for billing and scopes profile writes to the authenticated owner',async()=>{
    expect((await request(app).get('/api/billing')).status).toBe(401);
    const owner='0123456789abcdef01234567';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'user'} as never);
    const update=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    try {
      const result=await request(app).patch('/api/account').set('Origin',origin).set('Cookie','cr_access='+access)
        .send({name:'Test Editor',role:'admin',owner:'aaaaaaaaaaaaaaaaaaaaaaaa',profile:{city:'Pune'}});
      expect(result.status).toBe(200);
      expect(update).toHaveBeenCalledWith({_id:owner},{$set:{name:'Test Editor','profile.city':'Pune'}});
    } finally { session.mockRestore(); user.mockRestore(); update.mockRestore(); }
  });
  it('authenticates Razorpay webhook bytes and records the paid period under the matched subscription owner',async()=>{
    const webhookSecret='test-webhook-secret';
    const deployment=createApp({...testEnv,RAZORPAY_KEY_ID:'rzp_test_key',RAZORPAY_KEY_SECRET:'unit-test-secret',RAZORPAY_WEBHOOK_SECRET:webhookSecret});
    const owner='0123456789abcdef01234567';
    const subscription=vi.spyOn(Subscription,'findOne').mockResolvedValue({_id:owner,owner,plan:'web-creator',providerId:'sub_123'} as never);
    const payment=vi.spyOn(SubscriptionPayment,'updateOne').mockResolvedValue({} as never);
    const update=vi.spyOn(Subscription,'updateOne').mockResolvedValue({} as never);
    const timestamp=1800000000;
    const payload={event:'subscription.charged',created_at:timestamp,payload:{
      subscription:{entity:{id:'sub_123',plan_id:'plan_123',status:'active',current_end:timestamp+2592000}},
      payment:{entity:{id:'pay_123',amount:49900,currency:'INR',status:'captured',created_at:timestamp,invoice_id:'inv_123'}},
    }};
    const post=(body:string,signature:string)=>request(deployment.app).post('/api/billing/razorpay/webhook').set('Content-Type','application/json')
      .set('X-Razorpay-Signature',signature).send(body);
    const signed=(body:string)=>createHmac('sha256',webhookSecret).update(body).digest('hex');
    try {
      const body=JSON.stringify(payload,null,2);
      expect((await post(body,signed(body)+'0')).status).toBe(400);
      expect(payment).not.toHaveBeenCalled();
      expect((await post(body,signed(body))).status).toBe(204);
      expect((await post(body,signed(body))).status).toBe(204);
      expect(subscription).toHaveBeenCalledWith({mode:'test',providerId:'sub_123',providerPlanId:'plan_123'});
      expect(payment).toHaveBeenCalledWith({providerId:'pay_123'},{$setOnInsert:expect.objectContaining({owner,amount:49900,invoiceId:'inv_123'})},{upsert:true});
      expect(update).toHaveBeenCalledWith({_id:owner},{$max:{paidThrough:new Date((timestamp+2592000)*1000)}});
    } finally { subscription.mockRestore(); payment.mockRestore(); update.mockRestore(); await deployment.close(); }
  });
  it('denies admin reports and management to signed-in regular users',async()=>{
    const id='0123456789abcdef01234567';
    const access=jwt.sign({sid:id},testEnv.JWT_ACCESS_SECRET,{subject:id});
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:id} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:id,role:'user'} as never);
    try {
      expect((await request(app).get('/api/admin').set('Cookie',`cr_access=${access}`)).status).toBe(403);
      expect((await request(app).patch('/api/admin/users/'+id).set('Origin',origin)
        .set('Cookie',`cr_access=${access}`).send({disabled:true})).status).toBe(403);
    } finally {
      session.mockRestore();
      user.mockRestore();
    }
  });
  it('protects admin reads and writes across API prefixes',async()=>{
    const id='0123456789abcdef01234567';
    const tab='a'.repeat(32);
    const readPaths=['/admin','/admin/usage','/admin/billing','/admin/jobs','/admin/audit','/admin/onboarding',
      '/admin/users/'+id,'/admin/users/'+id+'/activity'];
    const writes=[['put','/admin/onboarding'],['patch','/admin/users/'+id],
      ['post','/admin/users/'+id+'/credits'],['post','/admin/users/'+id+'/revoke-sessions'],['post','/admin/jobs/'+id+'/retry']] as const;
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:id} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:id,role:'user'} as never);
    try {
      for(const prefix of ['/api','/api/v1','/api/tab/'+tab]) {
        const scoped=prefix.endsWith(tab);
        const access=jwt.sign({sid:id,...(scoped?{tab}:{})},testEnv.JWT_ACCESS_SECRET,{subject:id});
        const cookie=(scoped?'cr_tab_access':'cr_access')+'='+access;
        for(const path of readPaths) {
          expect((await request(app).get(prefix+path)).status).toBe(401);
          expect((await request(app).get(prefix+path).set('Cookie',cookie)).status).toBe(403);
        }
        for(const [method,path] of writes) {
          expect((await request(app)[method](prefix+path).set('Origin',origin).send({})).status).toBe(401);
          expect((await request(app)[method](prefix+path).set('Origin',origin).set('Cookie',cookie).send({})).status).toBe(403);
        }
      }
    } finally { session.mockRestore();user.mockRestore(); }
  });
  it('requires ownership for private project, subtitle and export reads, and prevents cross-tab token reuse',async()=>{
    const owner='0123456789abcdef01234567', foreign='123456789abcdef012345678', tab='a'.repeat(32);
    const prefix='/api/tab/'+tab;
    const access=jwt.sign({sid:owner,tab},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const cookie='cr_tab_access='+access;
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'user'} as never);
    const project=vi.spyOn(Project,'findOne').mockResolvedValue(null);
    const job=vi.spyOn(Processing,'findOne').mockResolvedValue(null);
    try {
      expect((await request(app).get('/api/tab/'+'b'.repeat(32)+'/account').set('Cookie',cookie)).status).toBe(401);
      expect(session).not.toHaveBeenCalled();
      for(const suffix of ['', '/jobs', '/subtitles/srt']) {
        const response=await request(app).get(prefix+'/projects/'+foreign+suffix).set('Cookie',cookie);
        expect(response.status).toBe(404);
        expect(response.headers['cache-control']).toBe('private, no-store');
        expect(project).toHaveBeenLastCalledWith({_id:foreign,owner,deleted:false});
      }
      expect((await request(app).get(prefix+'/jobs/'+foreign+'/download').set('Cookie',cookie)).status).toBe(404);
      expect(job).toHaveBeenCalledWith({_id:foreign,owner,kind:'render',status:'completed'});
      expect((await request(app).patch(prefix+'/projects/'+foreign).set('Cookie',cookie).set('Origin',origin).send({name:'Other'})).status).toBe(404);
    } finally { session.mockRestore();user.mockRestore();project.mockRestore();job.mockRestore(); }
  });
  it('rejects an empty administrator retry body before looking up the job',async()=>{
    const owner='0123456789abcdef01234567';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'admin'} as never);
    const job=vi.spyOn(Processing,'findOne');
    try {
      const response=await request(app).post('/api/admin/jobs/'+owner+'/retry').set('Origin',origin).set('Cookie','cr_access='+access);
      expect(response.status).toBe(400);
      expect(job).not.toHaveBeenCalled();
    } finally { session.mockRestore();user.mockRestore();job.mockRestore(); }
  });
  it('records a cloud project deletion before attempting a cleanup job handoff',async()=>{
    const owner='0123456789abcdef01234567', projectId='123456789abcdef012345678';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const session=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'user'} as never);
    const lease=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const project=vi.spyOn(Project,'findOne').mockResolvedValue({_id:projectId,owner} as never);
    const deleted=vi.spyOn(Project,'findOneAndUpdate').mockResolvedValue({_id:projectId,owner} as never);
    const pending=vi.spyOn(Project,'exists').mockResolvedValue({_id:projectId} as never);
    const active=vi.spyOn(Processing,'exists').mockResolvedValue(null);
    const insert=vi.spyOn(Processing,'create').mockRejectedValue(new Error('Test write unavailable'));
    try {
      const response=await request(app).delete('/api/projects/'+projectId).set('Origin',origin).set('Cookie','cr_access='+access);
      expect(response.status).toBe(200);
      expect(deleted).toHaveBeenCalledWith({_id:projectId,deleted:false},{$set:{deleted:true,cleanupPending:true}});
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({owner,project:projectId,kind:'cleanup'}));
      expect(deleted.mock.invocationCallOrder[0]).toBeLessThan(insert.mock.invocationCallOrder[0]);
    } finally {
      session.mockRestore();user.mockRestore();lease.mockRestore();project.mockRestore();deleted.mockRestore();
      pending.mockRestore();active.mockRestore();insert.mockRestore();
    }
  });
  it('keeps Google sign-in disabled until both credentials are configured',async()=>{
    expect((await request(app).get('/api/auth/options')).body).toEqual({google:false});
    expect((await request(app).get('/api/auth/google')).status).toBe(503);
  });
  it('binds the Google callback to the browser that started sign-in',async()=>{
    const google=createApp({...testEnv,GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'test-secret'});
    try {
      const start=await request(google.app).get('/api/auth/google');
      const redirect=new URL(start.headers.location);
      expect(redirect.searchParams.get('redirect_uri')).toBe(origin+'/api/auth/google/callback');
      expect(redirect.searchParams.get('code_challenge_method')).toBe('S256');
      const callback=await request(google.app).get('/api/auth/google/callback?state=wrong&code=unused')
        .set('Cookie',String(start.headers['set-cookie'][0]).split(';')[0]);
      expect(callback.headers.location).toBe(origin+'/login?google=failed');
    } finally {
      await google.close();
    }
  });
  it.each([false,true])('creates the verified Google session with tab isolation=%s',async scoped=>{
    const deployment=createApp({...testEnv,GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'test-secret'});
    const account='0123456789abcdef01234567';
    const user=vi.spyOn(User,'findOne').mockResolvedValue({_id:account,disabled:false} as never);
    const update=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const session=vi.spyOn(Session,'create').mockResolvedValue({_id:account} as never);
    const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:'mock-token'}))
      .mockResolvedValueOnce(Response.json({sub:'verified-google-id',email:'editor@example.com',email_verified:true}));
    vi.stubGlobal('fetch',fetcher);
    try {
      const prefix=scoped?'/api/tab/'+'a'.repeat(32):'/api';
      const start=await request(deployment.app).get(prefix+'/auth/google');
      const state=new URL(start.headers.location).searchParams.get('state');
      const cookies=start.headers['set-cookie'] as unknown as string[];
      const callback=await request(deployment.app).get('/api/auth/google/callback').query({state,code:'mock-code'})
        .set('Cookie',cookies[0].split(';')[0]);
      expect(callback.status).toBe(302);
      expect(callback.headers.location).toBe(origin+'/dashboard');
      expect(user).toHaveBeenCalledWith({googleSubject:'verified-google-id'});
      expect(session).toHaveBeenCalledWith(expect.objectContaining({user:account}));
      const names=scoped?['cr_tab_access','cr_tab_refresh']:['cr_access','cr_refresh'];
      const cookiesSet=callback.headers['set-cookie'] as unknown as string[];
      for(const name of names) {
        const entry=cookiesSet.find(value=>value.startsWith(name+'='));
        expect(entry).toBeDefined();
        expect(entry).toContain('Path='+(scoped?prefix:'/')+';');
        expect(entry).toContain('HttpOnly');
      }
    } finally { vi.unstubAllGlobals(); user.mockRestore(); update.mockRestore(); session.mockRestore(); await deployment.close(); }
  });
  it('publishes template usage totals without exposing account data',async()=>{
    const aggregate=vi.spyOn(Processing,'aggregate').mockResolvedValue([{_id:'Reading focus',users:4}]);
    try {
      const response=await request(app).get('/api/templates/usage');
      expect(response.status).toBe(200);
      expect(response.body).toEqual({'Reading focus':4});
    }finally{
      aggregate.mockRestore();
    }
  });
  it('rejects mutation requests from an external origin before handling credentials',async()=>{
    const response=await request(app).post('/api/auth/login').set('Origin','https://other.invalid').send({});
    expect(response.status).toBe(403);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('permits a credentialed preflight from the configured frontend',async()=>{
    const response=await request(app).options('/api/projects').set('Origin',origin);
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });
  it('requires authentication for project and media reads',async()=>{
    for(const endpoint of ['/api/projects','/api/v1/projects','/api/jobs/0123456789abcdef01234567/download','/api/admin']){
      const response=await request(app).get(endpoint);
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Sign in to continue');
    }
  });
  it('validates signup inputs before database access',async()=>{
    const response=await request(app).post('/api/auth/signup').set('Origin',origin).send({name:'Editor',email:'bad-email',password:'short'});
    expect(response.status).toBe(400);
    expect(response.body.error).toBeTruthy();
  });
  it('reports that recovery is unavailable without mail configuration',async()=>{
    const response=await request(app).post('/api/auth/forgot').set('Origin',origin).send({email:'editor@example.com'});
    expect(response.status).toBe(503);
    expect(response.body.error).toBe('Password recovery email is unavailable');
  });
  it('keeps a signed-in account to one active project',async()=>{
    const owner='0123456789abcdef01234567', project='0123456789abcdef01234569';
    const access=jwt.sign({sid:'0123456789abcdef01234568'},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const sessionMock=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const userMock=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner} as never);
    const leaseMock=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const slotMock=vi.spyOn(Project,'exists').mockResolvedValueOnce(null).mockResolvedValueOnce({_id:project} as never);
    const createMock=vi.spyOn(Project,'create').mockResolvedValue({_id:project} as never);
    const createProject=()=>request(app).post('/api/projects').set('Origin',origin)
      .set('Cookie',`cr_access=${access}`).send({name:'My clip'});
    try {
      expect((await createProject()).status).toBe(201);
      const blocked=await createProject();
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toContain('Save or discard your current project');
      expect(slotMock).toHaveBeenCalledWith({owner,deleted:false,archivedAt:null});
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(leaseMock).toHaveBeenCalledTimes(4);
    } finally {
      [sessionMock,userMock,leaseMock,slotMock,createMock].forEach(mock=>mock.mockRestore());
    }
  });
  it('records only successful signed-in local generations within the account allowance',async()=>{
    const preview=createApp(testEnv,{accountPreview:true});
    const owner='0123456789abcdef01234567',project='0123456789abcdef01234569';
    const access=jwt.sign({sid:owner},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const find=vi.spyOn(Project,'findOne').mockResolvedValueOnce(null).mockResolvedValue({_id:project} as never);
    const aggregate=vi.spyOn(Processing,'aggregate').mockResolvedValueOnce([{usedSeconds:300}]).mockResolvedValue([{usedSeconds:292}]);
    const create=vi.spyOn(Processing,'create').mockResolvedValue({} as never);
    const mocks=[vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never),
      vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,jobLimit:2} as never),
      vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never),
      vi.spyOn(Project,'exists').mockResolvedValue({_id:project} as never),
      vi.spyOn(Processing,'countDocuments').mockResolvedValue(0)];
    const renderer=vi.fn().mockResolvedValueOnce(Response.json({error:'Clip exceeds monthly allowance'},{status:429}))
      .mockResolvedValueOnce(Response.json({generationSeconds:8,captions:[{id:'test',start:0,end:1,text:'Demo'}]}));
    vi.stubGlobal('fetch',renderer);
    const generate=()=>request(preview.app).post('/api/projects/'+project+'/local-transcribe?spoken=Hindi&script=original')
      .set('Origin',origin).set('Cookie','cr_access='+access).set('Content-Type','application/octet-stream').send(Buffer.from('video'));
    try {
      expect((await generate()).status).toBe(404);
      expect(find).toHaveBeenCalledWith({_id:project,owner,deleted:false});
      expect((await generate()).status).toBe(429);
      expect(renderer).not.toHaveBeenCalled();
      expect((await generate()).status).toBe(429);
      expect(create).not.toHaveBeenCalled();
      expect((await generate()).status).toBe(200);
      expect(renderer.mock.calls[1][1].headers['X-Generation-Allowance-Seconds']).toBe('8');
      expect(create).toHaveBeenCalledOnce();
      expect(create).toHaveBeenCalledWith(expect.objectContaining({owner,project,kind:'transcription',status:'completed',generationSeconds:8,apiCalls:1}));
    } finally {
      vi.unstubAllGlobals();
      [find,aggregate,create,...mocks].forEach(mock=>mock.mockRestore());
      await preview.close();
    }
  });
  it('rejects concurrent generations and accounts for reserved minutes',async()=>{
    const owner='0123456789abcdef01234567', project='0123456789abcdef01234569';
    const access=jwt.sign({sid:'0123456789abcdef01234568'},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const mocks=[
      vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never),
      vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,jobLimit:2} as never),
      vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never),
      vi.spyOn(Project,'findOne').mockResolvedValue({_id:project,duration:30,audio:true,revision:0} as never),
      vi.spyOn(Project,'exists').mockResolvedValue({_id:project} as never),
      vi.spyOn(Processing,'countDocuments').mockResolvedValue(0),
      vi.spyOn(Processing,'exists').mockResolvedValueOnce({_id:project} as never).mockResolvedValueOnce(null),
    ];
    const aggregate=vi.spyOn(Processing,'aggregate').mockResolvedValue([{usedSeconds:1760,reservedSeconds:20,completed:3}]);
    const generate=()=>request(app).post('/api/projects/'+project+'/transcribe').set('Origin',origin)
      .set('Cookie',`cr_access=${access}`).send({spoken:'mixed Hindi-English',script:'Roman Hindi'});
    try {
      expect((await generate()).status).toBe(409);
      expect((await generate()).status).toBe(429);
      expect(aggregate.mock.calls[0][0]?.[0]).toMatchObject({$match:{owner:expect.objectContaining({}),kind:'transcription'}});
    } finally {
      [...mocks,aggregate].forEach(mock=>mock.mockRestore());
    }
  });
  it('defaults to local media, preserves legacy drafts and rejects cloud processing',async()=>{
    const browserApp=createApp(envSchema.parse({...testEnv,BROWSER_FIRST_MEDIA:undefined}));
    const owner='0123456789abcdef01234567', localId='0123456789abcdef01234561', r2Id='0123456789abcdef01234562';
    const access=jwt.sign({sid:'0123456789abcdef01234568'},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const mocks=[
      vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never),
      vi.spyOn(User,'findOne').mockResolvedValue({_id:owner,role:'admin',jobLimit:2,storageLimit:1000000} as never),
      vi.spyOn(Project,'findOne')
        .mockResolvedValueOnce({_id:localId,owner,name:'Local Clip',revision:0,editor:{captions:[],style:{}}} as never)
        .mockResolvedValueOnce({_id:r2Id,owner,name:'Old R2 Clip',source:'users/x/orig',revision:1,editor:{captions:[],style:{}}} as never),
    ];
    try {
      const localRes=await request(browserApp.app).get('/api/projects/'+localId).set('Cookie',`cr_access=${access}`);
      expect(localRes.status).toBe(200);
      expect(localRes.body.accountPreview).toBe(true);
      expect(localRes.body.browserProject).toBe(true);
      const r2Res=await request(browserApp.app).get('/api/projects/'+r2Id).set('Cookie',`cr_access=${access}`);
      expect(r2Res.status).toBe(200);
      expect(r2Res.body).toMatchObject({name:'Old R2 Clip',revision:1,editor:{captions:[]},
        accountPreview:true,browserProject:true,uploaded:false,video:null});
      for(const path of ['upload','upload/complete','transcribe','export-checkout','exports']){
        const response=await request(browserApp.app).post('/api/projects/'+r2Id+'/'+path)
          .set('Cookie',`cr_access=${access}`).set('Origin',testEnv.FRONTEND_URL).send({});
        expect(response.status,path).toBe(410);
      }
    } finally {
      mocks.forEach(mock=>mock.mockRestore());
      await browserApp.close();
    }
  });
});

