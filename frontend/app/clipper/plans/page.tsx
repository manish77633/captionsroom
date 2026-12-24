'use client';

import {useState} from 'react';
import {Activity, Check, Crown, Diamond, Film, Rocket, Sprout} from 'lucide-react';
import {clipperMonthlyMinutes} from '../../../../shared/clipper-plan';

import { ClipperChrome, useClipperAccount } from '../clipper-chrome';
import '../clipper.css';

const plans=[
  {name:'Starter',icon:Sprout,price:1100,minutes:120},
  {name:'Individual',icon:Diamond,price:2300,minutes:300},
  {name:'Pro',icon:Rocket,price:4500,minutes:660},
  {name:'Agency',icon:Crown,price:13800,minutes:2200},
];
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});

const views=['Overview','Plans','Payment methods','Billing history'] as const;

export default function Plans(){
  const [view,setView]=useState<typeof views[number]>('Plans');
  const { account, usage } = useClipperAccount();
  return <div className="clipper-page clipper-shell clipper-dashboard-shell">
    <ClipperChrome />
    <main className="clipper-container clipper-dashboard clipper-product-page clipper-pricing">
      <header className="clipper-pricing-heading"><h1>Clipper plans</h1><p>Compare monthly subtitle allowances and manage your Clipper subscription.</p></header>
      <nav className="clipper-plan-tabs" aria-label="Clipper plans and billing">
        {views.map(label=><button key={label} type="button" aria-pressed={view===label} onClick={()=>setView(label)}>{label}</button>)}
      </nav>
      {view==='Plans' && <>
        <div className="clipper-plan-grid">
          {plans.map(({icon:Icon,...plan})=><section key={plan.name} className="clipper-card clipper-plan-option" data-featured={plan.name==='Pro'||undefined}>
            <div className="clipper-plan-mark"><Icon size={19} aria-hidden="true"/></div>
            <h2>{plan.name}</h2>
            <div className="clipper-plan-price"><strong>{money.format(plan.price)}</strong><span>/ month + 18% GST</span></div>
            <div className="clipper-plan-allowance"><Activity size={16} aria-hidden="true"/><span><b>{plan.minutes.toLocaleString('en-IN')} min</b> / month</span></div>
            <button className="clipper-plan-checkout" type="button" disabled>Checkout coming soon</button>
            <ul>
              <li><Check size={15} aria-hidden="true"/> Clip editor and caption templates</li>
              <li><Check size={15} aria-hidden="true"/> Browser MP4 export</li>
            </ul>
          </section>)}
        </div>
        <section className="clipper-card clipper-pricing-note">
          <Film size={20} aria-hidden="true"/>
          <div><h2>How subtitle minutes work</h2><p>Generating subtitles uses minutes based on the duration of the audio processed. Editing captions and applying templates use no subtitle minutes.</p></div>
        </section>
      </>}
      {view==='Overview' && <section className="clipper-card">
        <h2>Clipper Free</h2>
        <p>{clipperMonthlyMinutes} minutes of subtitle generation per month. Includes the clip editor and caption templates.</p>
        {usage.data ? (usage.data.unlimited || account.data?.role === 'admin' ? <p>Unlimited (Admin) · {(usage.data.usedSeconds / 60).toFixed(1)} minutes used this month</p> : <><p>{(usage.data.remainingSeconds / 60).toFixed(1)} minutes left this month</p>
          <progress aria-label="Clipper minutes used" value={usage.data.usedSeconds} max={usage.data.limitSeconds || 1} /></>)
          : <p>{account.data ? 'Clipper usage is currently unavailable.' : 'Sign in to view your Clipper usage.'}</p>}
        <p>Subtitle generation in the clip editor uses this allowance.</p>
      </section>}
      {view==='Payment methods' && <section className="clipper-card"><h2>Payment methods</h2><p>Available when Clipper checkout opens.</p></section>}
      {view==='Billing history' && <section className="clipper-card"><h2>Billing history</h2><p>Clipper payments will appear here once paid plans are available.</p></section>}
    </main>
  </div>;
}
