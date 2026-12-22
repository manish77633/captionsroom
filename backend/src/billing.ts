import {createHmac, timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {Subscription, SubscriptionPayment} from '../../shared/db.js';
import {mp4ExportPricePaise} from '../../shared/export-policy.js';
import {billingPlans, type BillingPlan} from '../../shared/billing.js';
import {isRazorpayHostedUrl, isReasonableEpoch} from './security.js';

export const billingEnv = z.object({
  RAZORPAY_KEY_ID:z.string().trim().optional(),
  RAZORPAY_KEY_SECRET:z.string().trim().optional(),
  RAZORPAY_WEBHOOK_SECRET:z.string().trim().optional(),
  RAZORPAY_WEB_CREATOR_PLAN_ID:z.string().trim().optional(),
  RAZORPAY_WEB_STUDIO_PLAN_ID:z.string().trim().optional(),
  RAZORPAY_PLUGIN_EDITOR_PLAN_ID:z.string().trim().optional(),
  RAZORPAY_PLUGIN_CREATOR_PLAN_ID:z.string().trim().optional(),
  RAZORPAY_PLUGIN_STUDIO_PLAN_ID:z.string().trim().optional(),
});
type BillingEnv = z.infer<typeof billingEnv>;
const planKey = z.enum(Object.keys(billingPlans) as [BillingPlan,...BillingPlan[]]);
const providerId = z.string().regex(/^sub_[a-zA-Z0-9]+$/);
const paymentId = z.string().regex(/^pay_[a-zA-Z0-9]+$/);
const hostedUrl = z.url().refine(isRazorpayHostedUrl);
const exportOrderId=z.string().regex(/^order_[a-zA-Z0-9]+$/);
const exportOrder=z.object({id:exportOrderId,receipt:z.string(),amount:z.literal(mp4ExportPricePaise),currency:z.literal('INR'),
  amount_paid:z.number().int().nonnegative(),status:z.enum(['created','attempted','paid'])});
const subscriptionEntity = z.object({
  id:providerId, plan_id:z.string(), status:z.enum(['created','authenticated','active','pending','halted','cancelled','completed','expired','paused','resumed']),
  current_end:z.number().int().positive().nullish(), has_scheduled_changes:z.boolean().optional(),
  short_url:hostedUrl.nullish(),
});
const paymentEntity = z.object({
  id:paymentId, subscription_id:providerId.nullish(), amount:z.number().int().positive(),
  status:z.literal('captured'), currency:z.literal('INR'), created_at:z.number().int().positive(),
  invoice_id:z.string().regex(/^inv_[a-zA-Z0-9]+$/).nullish(),
});
const recurringEvents = new Set(['subscription.authenticated','subscription.activated','subscription.charged','subscription.pending',
  'subscription.halted','subscription.cancelled','subscription.completed','subscription.paused','subscription.resumed','subscription.updated']);

export function verifyRazorpaySignature(body: Buffer, supplied: string, secret: string) {
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  return timingSafeEqual(createHmac('sha256',secret).update(body).digest(),Buffer.from(supplied,'hex'));
}

export function createBilling(env: BillingEnv) {
  const plans: Record<BillingPlan,string|undefined> = {
    'web-creator':env.RAZORPAY_WEB_CREATOR_PLAN_ID,
    'web-studio':env.RAZORPAY_WEB_STUDIO_PLAN_ID,
    'plugin-editor':env.RAZORPAY_PLUGIN_EDITOR_PLAN_ID,
    'plugin-creator':env.RAZORPAY_PLUGIN_CREATOR_PLAN_ID,
    'plugin-studio':env.RAZORPAY_PLUGIN_STUDIO_PLAN_ID,
  };
  const mode:'live'|'test' = env.RAZORPAY_KEY_ID?.startsWith('rzp_live_') ? 'live' : 'test';
  const configured = Boolean(/^rzp_(test|live)_/.test(env.RAZORPAY_KEY_ID ?? '') && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
  const available = (key: BillingPlan) => configured && /^plan_[a-zA-Z0-9]+$/.test(plans[key] ?? '')
    && (billingPlans[key].product === 'web' || mode==='test');
  const catalog = (Object.keys(billingPlans) as BillingPlan[]).map(key => ({key,...billingPlans[key],available:available(key)}));
  const terminal = ['cancelled','completed','expired'];
  const conditions = (owner: string) => ({owner,mode,$or:[{status:{$nin:terminal}},{paidThrough:{$gt:new Date()}}]});

  async function request(path: string, body?: object) {
    const auth = Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1'+path,{
      method:body ? 'POST' : 'GET', headers:{Authorization:'Basic '+auth,'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined, signal:AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Razorpay returned HTTP '+response.status);
    return response.json() as Promise<unknown>;
  }

  return {
    configured,
    mode,
    publicKey:configured?env.RAZORPAY_KEY_ID:undefined,
    async createExportOrder(reference:string){
      const order=exportOrder.parse(await request('/orders',{amount:mp4ExportPricePaise,currency:'INR',receipt:reference,partial_payment:false}));
      if(order.receipt!==reference || order.status!=='created') throw new Error('Unexpected export order');
      return order.id;
    },
    async readExportOrder(id:string,reference:string){
      const order=exportOrder.parse(await request('/orders/'+exportOrderId.parse(id)));
      if(order.id!==id || order.receipt!==reference) throw new Error('Unexpected export order reference');
      return order.status==='paid' && order.amount_paid===mp4ExportPricePaise;
    },
    catalog,
    planKey,
    providerId,
    paymentId,
    available,
    async webTier(owner: string, now: Date, liveOnly=false):Promise<'free'|'web-creator'|'web-studio'> {
      if (!configured || (liveOnly && mode!=='live')) return 'free';
      const paid = await Subscription.find({owner,mode,plan:{$in:['web-creator','web-studio']},paidThrough:{$gt:now}}).select('plan').lean();
      if(paid.some(row=>row.plan==='web-studio')) return 'web-studio';
      return paid.some(row=>row.plan==='web-creator')?'web-creator':'free';
    },
    async account(owner: string) {
      if (!configured) return {catalog,subscriptions:[],payments:[]};
      const [subscriptions,payments] = await Promise.all([
        Subscription.find(conditions(owner)).select('providerId plan status checkoutUrl paidThrough cancelScheduled').sort({createdAt:-1}).lean(),
        SubscriptionPayment.find({owner,mode}).select('providerId plan amount currency paidAt invoiceId').sort({paidAt:-1}).limit(100).lean(),
      ]);
      return {catalog,subscriptions,payments:payments.map(({invoiceId,...payment})=>({...payment,hasReceipt:Boolean(invoiceId)}))};
    },
    async receipt(owner: string, id: string) {
      if(!configured) return null;
      const payment = await SubscriptionPayment.findOne({owner,mode,providerId:id}).select('invoiceId').lean();
      if(!payment?.invoiceId) return null;
      const invoice=z.object({short_url:hostedUrl.nullish()}).parse(await request('/invoices/'+payment.invoiceId));
      return invoice.short_url ?? null;
    },
    async checkout(owner: string, key: BillingPlan) {
      const plan = billingPlans[key];
      const keys = Object.keys(billingPlans).filter(id => billingPlans[id as BillingPlan].product===plan.product);
      let existing = await Subscription.findOne({...conditions(owner),plan:{$in:keys}}).sort({createdAt:-1});
      if (existing && ['created','authenticated'].includes(existing.status)) {
        const current = subscriptionEntity.parse(await request('/subscriptions/'+existing.providerId));
        if (current.status !== existing.status) {
          await Subscription.updateOne({_id:existing._id,status:existing.status},{$set:{status:current.status}});
          existing = await Subscription.findOne({...conditions(owner),plan:{$in:keys}}).sort({createdAt:-1});
        }
      }
      if (existing) return existing.plan===key && existing.status==='created' ? {url:existing.checkoutUrl,key:env.RAZORPAY_KEY_ID,subscriptionId:existing.providerId} : null;
      const ref = plans[key]!;
      z.object({period:z.literal('monthly'),interval:z.literal(1),item:z.object({
        currency:z.literal('INR'),amount:z.literal(plan.rupees*100),
      })}).parse(await request('/plans/'+ref));
      const remote = subscriptionEntity.parse(await request('/subscriptions',{
        plan_id:ref,total_count:12,quantity:1,customer_notify:true,
        expire_by:Math.floor(Date.now()/1000)+1800,
      }));
      if (remote.plan_id!==ref || !remote.short_url) throw new Error('Razorpay checkout details are incomplete');
      // The hosted URL is returned only after its owner mapping is persisted.
      await Subscription.create({owner,mode,providerId:remote.id,plan:key,providerPlanId:ref,checkoutUrl:remote.short_url,status:remote.status});
      return {url:remote.short_url,key:env.RAZORPAY_KEY_ID,subscriptionId:remote.id};
    },
    async cancel(owner: string, id: string) {
      const row = await Subscription.findOne({owner,mode,providerId:id,status:{$nin:terminal}});
      if (!row) return false;
      const atPeriodEnd = Boolean(row.paidThrough && row.paidThrough > new Date());
      const remote = subscriptionEntity.parse(await request('/subscriptions/'+id+'/cancel',{cancel_at_cycle_end:atPeriodEnd}));
      await Subscription.updateOne({_id:row._id,status:row.status},{$set:{status:remote.status,cancelScheduled:atPeriodEnd}});
      return true;
    },
    async webhook(body: Buffer, signature: string) {
      if (!env.RAZORPAY_WEBHOOK_SECRET || !verifyRazorpaySignature(body,signature,env.RAZORPAY_WEBHOOK_SECRET)) return false;
      let parsed:unknown;
      try {parsed=JSON.parse(body.toString('utf8'));}
      catch {return false;}
      const envelope=z.object({event:z.string(),created_at:z.number().int().positive(),
        payload:z.object({subscription:z.object({entity:subscriptionEntity}).optional(),payment:z.object({entity:z.unknown()}).optional()})}).parse(parsed);
      if (!recurringEvents.has(envelope.event) || !envelope.payload.subscription) return true;
      const entity=envelope.payload.subscription.entity;
      const row=await Subscription.findOne({mode,providerId:entity.id,providerPlanId:entity.plan_id});
      if (!row) return true;
      if (envelope.event==='subscription.charged') {
        const payment=paymentEntity.parse(envelope.payload.payment?.entity);
        if (payment.subscription_id && payment.subscription_id!==entity.id) throw new Error('Mismatched Razorpay subscription charge');
        const plan=billingPlans[row.plan as BillingPlan];
        if (payment.amount!==plan.rupees*100 || !entity.current_end || !isReasonableEpoch(entity.current_end,1,45,envelope.created_at*1000)) throw new Error('Unexpected Razorpay subscription charge');
        await SubscriptionPayment.updateOne({providerId:payment.id},{$setOnInsert:{
          owner:row.owner,mode,providerId:payment.id,subscriptionId:row.providerId,plan:row.plan, amount:payment.amount,
          currency:payment.currency,paidAt:new Date(payment.created_at*1000),invoiceId:payment.invoice_id ?? undefined,
        }},{upsert:true});
        const updated=await Subscription.updateOne({_id:row._id},{$max:{paidThrough:new Date(entity.current_end*1000)}});
        if(updated.matchedCount===0) await SubscriptionPayment.deleteOne({owner:row.owner,providerId:payment.id});
      }
      await Subscription.updateOne({_id:row._id,eventTime:{$lte:envelope.created_at},status:{$nin:terminal}},{$set:{
        status:entity.status,eventTime:envelope.created_at,...(entity.has_scheduled_changes===undefined ? {} : {cancelScheduled:entity.has_scheduled_changes}),
      }});
      return true;
    },
  };
}
