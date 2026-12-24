'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowUpRight, Captions, Check, Clapperboard, CreditCard, Diamond, LayoutGrid, MonitorPlay, Plug, Receipt, Rocket, Zap, type LucideIcon } from 'lucide-react';
import { billingPlans,freeMonthlyGenerationMinutes,type BillingPlan } from '../../../shared/billing';
import {exportPolicies,mp4ExportPricePaise} from '../../../shared/export-policy';
import {openRazorpay} from '../razorpay-checkout';
import { api, message } from '../api';
import { AccountStudio, type StudioAccount } from '../studio-ui/account-studio';

const tabs = [
  ['overview','Overview',LayoutGrid],['web','Web Plans',Zap],['plugin','Plugin Plans',Plug],
  ['payment','Payment Methods',CreditCard],['billing','Billing History',Receipt],
] as const;
type Tab = typeof tabs[number][0];
type Billing = {
  catalog: ({key:BillingPlan;available:boolean;mode?:'live'|'test'}&typeof billingPlans[BillingPlan])[];
  subscriptions:{providerId:string;plan:BillingPlan;status:string;checkoutUrl:string;paidThrough?:string;cancelScheduled?:boolean}[];
  payments:{providerId:string;amount:number;currency:string;paidAt:string;plan:BillingPlan;hasReceipt:boolean}[];
};
const money = (rupees:number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(rupees);
const publicCatalog=(Object.keys(billingPlans) as BillingPlan[]).map(key=>({key,...billingPlans[key],available:false}));

export function BillingScreen({tab}: {tab:Tab}) {
  const publicContent=tab==='web'||tab==='plugin' ? <div className="desk-container">
    <h1>Subscription</h1><p>Compare Captionroom plans.</p><BillingTabs tab={tab} />
    <PlanCatalog tab={tab} catalog={publicCatalog} signedOut />
  </div> : undefined;
  return <AccountStudio publicContent={publicContent}>{account => <BillingDetails account={account} tab={tab} />}</AccountStudio>;
}

function BillingTabs({tab}: {tab:Tab}) {
  return <nav className="desk-tabs" aria-label="Subscription">{tabs.map(([key,label,Icon]) =>
    <Link key={key} href={key==='overview'?'/subscription':'/subscription?tab='+key} aria-current={tab===key?'page':undefined}><Icon size={18} />{label}</Link>)}</nav>;
}

function PlanMark({Icon}: {Icon:LucideIcon}) {
  return <div className="desk-plan-mark" aria-hidden="true">
    <span><Icon size={25} strokeWidth={1.65}/></span>
    <svg viewBox="0 0 116 46" fill="none" aria-hidden="true">
      <path className="desk-plan-track" d="M1 8H115M1 23H115M1 38H115"/>
      <path className="desk-plan-clips" pathLength="1" d="M12 8H48M62 8H76M32 23H72M81 23H106M10 38H27M48 38H94"/>
      <path className="desk-plan-playhead" d="M46 2V44"/>
    </svg>
  </div>;
}

function PlanCatalog({tab,catalog,busy,signedOut,currentTier,onSubscribe}: {
  tab:'web'|'plugin'; catalog:Billing['catalog']; busy?:boolean; signedOut?:boolean; currentTier?:string; onSubscribe?:(plan:BillingPlan)=>void;
}) {
  const web=tab==='web';
  return <section className="desk-pricing">
    <header className="desk-pricing-heading"><span className="desk-icon">{web?<MonitorPlay size={22}/>:<Plug size={22}/>}</span>
      <div><h2>{web?'Web Plans':'Plugin Plans'}</h2>
        <p>{web?'Compare plans for editing and exporting in the browser.':'Monthly plans for video editor plugins. Installers and licensing are coming soon.'}</p></div>
    </header>
    <div className="desk-grid desk-pricing-grid" key={tab}>
      {web && <article className="desk-panel desk-price-card">
        <PlanMark Icon={Captions}/>
        <div className="desk-price-title"><h3>Free</h3><p>Start editing captions.</p></div>
        <div className="desk-price-line"><strong className="desk-price">{money(0)}</strong><span>/ month</span></div>
        <Link className="desk-button" href={signedOut?'/signup':'/studio'}>{signedOut?'Create an account':'Open studio'} <ArrowUpRight size={15}/></Link>
        <div className="desk-price-features"><strong>What’s included</strong><ul>
          <li><Check size={15}/> {freeMonthlyGenerationMinutes} minutes of transcription per month</li>
          <li><Check size={15}/> Up to {exportPolicies.free.clipSeconds} seconds per video</li>
          <li><Check size={15}/> 720p MP4 up to 30 fps · ₹{mp4ExportPricePaise/100}/export</li><li><Check size={15}/> SRT, VTT and ASS subtitle exports</li>
        </ul></div>
      </article>}
      {catalog.filter(plan => plan.product===tab).map(plan => {
        const creator=plan.key.endsWith('-creator');
        const studio=plan.key.endsWith('-studio');
        const Icon=creator?Rocket:studio?Clapperboard:Diamond;
        return <article className="desk-panel desk-price-card" data-featured={creator || undefined} key={plan.key}>
          <PlanMark Icon={Icon}/>
          <div className="desk-price-title"><h3>{plan.name}</h3><p>{studio?'For higher transcription volume.':creator?'For recurring edit work.':'For occasional plugin projects.'}</p></div>
          <div className="desk-price-line"><strong className="desk-price">{money(plan.rupees)}</strong><span>/ month</span></div>
          {currentTier===plan.key ? <span className="desk-price-status">Current plan</span>
            : plan.available ? <button type="button" className={creator?'desk-primary':undefined} disabled={busy} onClick={() => onSubscribe?.(plan.key)}>
              {plan.mode==='test'?'Open test checkout':web?'Subscribe with Razorpay':'Open test checkout'} <ArrowUpRight size={15}/></button>
              : web && signedOut ? <Link className="desk-button" href="/login">Sign in to continue <ArrowUpRight size={15}/></Link>
                : <span className="desk-price-status">{web?'Checkout unavailable':'Coming soon'}</span>}
          <div className="desk-price-features"><strong>{web?'What’s included':'Planned features'}</strong><ul>
            <li><Check size={15}/><span><b>{plan.minutes} minutes</b> of transcription per month</span></li>
            {web ? <><li><Check size={15}/> Up to {exportPolicies[studio?'web-studio':'web-creator'].clipSeconds/60} minutes per video</li>
              <li><Check size={15}/> 4K MP4 up to 60 fps</li><li><Check size={15}/> SRT, VTT and ASS subtitle exports</li></>
              : <li><Check size={15}/> Access through a plugin license</li>}
          </ul></div>
        </article>;
      })}
    </div>
    <p className="desk-pricing-note"><CreditCard size={16}/> Paid subscriptions are billed monthly for 12 cycles through Razorpay.</p>
  </section>;
}

function BillingDetails({account,tab}: {account:StudioAccount;tab:Tab}) {
  const queryClient=useQueryClient();
  const [checkoutNotice,setCheckoutNotice]=useState('');
  const [fallbackUrl,setFallbackUrl]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const query=useQuery({queryKey:['billing'],queryFn:() => api<Billing>('/billing'),refetchInterval:15000,retry:false});
  const data=query.data;
  const active=data?.subscriptions.find(sub => billingPlans[sub.plan].product==='web' && sub.paidThrough && Date.parse(sub.paidThrough)>Date.now());
  const currentTier=account.mediaLimits?.tier ?? active?.plan ?? 'free';
  async function action(work:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);setError('');
    try {
      await work();
      await Promise.all([query.refetch(),queryClient.invalidateQueries({queryKey:['account']})]);
    } catch (problem) {setError(message(problem));}
    finally {setBusy(false);}
  }
  function checkout(plan:BillingPlan){
    void action(async()=>{
      setFallbackUrl(undefined);
      setCheckoutNotice('Opening Razorpay checkout…');
      try {
        const result=await api<{url:string;key:string;subscriptionId:string}>('/billing/checkout','POST',{plan});
        const detail=billingPlans[plan];
        const finished=await openRazorpay({key:result.key,subscription_id:result.subscriptionId,
          description:detail.name+' · '+money(detail.rupees)+'/month'}).catch(problem=>{
          setFallbackUrl(result.url);
          throw problem;
        });
        if(finished) setCheckoutNotice('Payment submitted. Your plan updates after Razorpay confirms it.');
        else setCheckoutNotice('');
      } catch(problem){
        setCheckoutNotice('');
        throw problem;
      }
    });
  }
  return <div className="desk-container">
    <h1>Subscription</h1><p>Compare plans, view account limits, and manage billing.</p>
    <BillingTabs tab={tab} />
    {checkoutNotice && <p role="status">{checkoutNotice}</p>}
    {fallbackUrl && <p><a className="desk-button" href={fallbackUrl}>Open hosted checkout</a></p>}
    {query.isPending && <p role="status">Loading billing…</p>}
    {(error || query.error) && <p role="alert">{error || message(query.error)}</p>}
    {tab==='overview' && <>
      <section className="desk-panel desk-plan">
        <header><span className="desk-icon"><Zap /></span><div><p>Current web plan</p><h2>{account.role==='admin'||account.generation.unlimited?'Admin · Unrestricted':currentTier==='free'?'Free':billingPlans[currentTier].name}</h2></div></header>
        <p>{account.role==='admin'||account.generation.unlimited?'Unlimited transcription, uploads, and exports (Admin).':`${(account.generation.remainingSeconds/60).toFixed(1)} minutes of transcription remaining this month.`}</p>
        <div className="desk-actions"><Link className="desk-button desk-primary" href="/subscription?tab=web">View web plans</Link><Link className="desk-button" href="/subscription?tab=billing">Billing history</Link></div>
      </section>
      {data?.subscriptions.map(sub => <section className="desk-panel desk-plan" key={sub.providerId}>
        <h3>{billingPlans[sub.plan].name}</h3><p>{sub.cancelScheduled ? 'Ends at the close of the paid period' : sub.status}</p>
        {sub.paidThrough && <p>Paid through {new Date(sub.paidThrough).toLocaleDateString()}</p>}
        <div className="desk-actions">
          {sub.status==='created' && <button type="button" className="desk-button desk-primary" disabled={busy} onClick={()=>checkout(sub.plan)}>Resume checkout</button>}
          {!sub.cancelScheduled && !['cancelled','completed','expired'].includes(sub.status) &&
            <button type="button" disabled={busy} onClick={() => {
              if (window.confirm('Cancel this subscription? Any paid time remains available through the end of its period.'))
                void action(async () => {await api('/billing/cancel','POST',{id:sub.providerId});});
            }}>Cancel subscription</button>}
        </div>
      </section>)}
    </>}
    {(tab==='web'||tab==='plugin') && <PlanCatalog tab={tab} catalog={data?.catalog??publicCatalog} busy={busy}
      currentTier={currentTier} onSubscribe={checkout} />}
    {tab==='payment' && <section className="desk-payment">
      <h2>Payment Methods</h2>
      <div className="desk-panel desk-empty"><span className="desk-icon"><CreditCard /></span><h3>Managed in Razorpay Checkout</h3>
        <p>Choose your payment method when you start a subscription.</p><Link href="/subscription?tab=web" className="desk-button">View web plans</Link>
      </div>
    </section>}
    {tab==='billing' && <section>
      <h2>Billing History</h2><p>Your latest subscription payments.</p>
      {data?.payments.length ? <div className="desk-panel desk-plan admin-table"><table>
        <thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Payment reference</th><th>Receipt</th></tr></thead>
        <tbody>{data.payments.map(payment => <tr key={payment.providerId}>
          <td>{new Date(payment.paidAt).toLocaleDateString()}</td><td>{billingPlans[payment.plan].name}</td>
          <td>{money(payment.amount/100)}</td><td>{payment.providerId}</td>
          <td>{payment.hasReceipt && <button type="button" disabled={busy} onClick={() => void action(async () => {
            const {url}=await api<{url:string}>('/billing/payments/'+payment.providerId+'/receipt');
            window.location.assign(url);
          })}>Open receipt</button>}</td>
        </tr>)}</tbody>
      </table></div> : data && <div className="desk-panel desk-empty"><span className="desk-icon"><Receipt /></span><h3>No billing history yet</h3></div>}
    </section>}
  </div>;
}
