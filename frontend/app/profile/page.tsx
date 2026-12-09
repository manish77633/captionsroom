'use client';

import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, message } from '../api';
import { AccountStudio, type StudioAccount } from '../studio-ui/account-studio';
import { Avatar } from '../studio-ui/shell';

const personal = [
  ['phone', 'Phone Number', '+91', 32],
  ['gender', 'Gender (optional)', '', 60],
  ['language', 'Preferred language', 'English', 60],
] as const;
const address = [
  ['address1', 'Address Line 1', 'Street address', 160],
  ['address2', 'Address Line 2 (optional)', 'Apartment, suite, floor', 160],
  ['city', 'City', 'City', 100],
  ['state', 'State (optional)', 'State or province', 100],
  ['postalCode', 'Postal Code (optional)', 'PIN or ZIP code', 24],
  ['country', 'Country', 'India', 100],
] as const;

export default function Profile() {
  return <AccountStudio>{account => <ProfileForm key={account.email} account={account} />}</AccountStudio>;
}

function ProfileForm({account}: {account:StudioAccount}) {
  const client = useQueryClient();
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  function fields(items: readonly (readonly [string,string,string,number])[]) {
    return items.map(([key,label,placeholder,limit]) => <label className="desk-field" key={key}>{label}
      <input name={key} type={key === 'phone' ? 'tel' : 'text'} placeholder={placeholder} defaultValue={account.profile?.[key] ?? ''} maxLength={limit} />
    </label>);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    data.delete('name');
    setBusy(true); setError(''); setStatus('');
    try {
      await api('/account','PATCH',{name,profile:Object.fromEntries(data)});
      await client.invalidateQueries({queryKey:['account']});
      setStatus('Profile saved.');
    } catch (problem) {setError(message(problem));}
    finally {setBusy(false);}
  }
  return <form className="desk-profile" onSubmit={save}>
    <header><Avatar name={account.name} picture={account.picture}/><div><h1>{account.name}</h1><p>{account.email} {account.googleAccount && <span className="desk-chip">via Google</span>}</p></div></header>
    <section className="desk-profile-row">
      <div><h2>Personal details</h2><p>Your name, phone number, and preferred language.</p></div>
      <div className="desk-panel desk-profile-fields">
        <label className="desk-field">Full Name<input name="name" defaultValue={account.name} maxLength={100} required /></label>
        <div className="desk-field-pair">{fields(personal)}</div>
      </div>
    </section>
    <section className="desk-profile-row">
      <div><h2>Account</h2><p>Your sign-in method and email address.</p></div>
      <div className="desk-panel desk-profile-fields"><strong>{account.email}</strong>
        {account.googleAccount ? <p>This account uses Google sign-in.</p> : <Link href="/account">Manage password and saved templates</Link>}
        {account.googleAccount && <Link href="/account">Manage saved templates</Link>}
      </div>
    </section>
    <section className="desk-profile-row">
      <div><h2>Billing address</h2><p>Your saved billing contact details.</p></div>
      <div className="desk-panel desk-profile-fields desk-field-pair">{fields(address)}</div>
    </section>
    <div className="desk-actions desk-profile-save"><button className="desk-primary" disabled={busy}>Save changes</button>
      {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
    </div>
  </form>;
}
