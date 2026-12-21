'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { api,message } from '../api';

export function EmailVerification({account}:{account:{email:string;verificationEmailSentAt?:string}}){
  const client=useQueryClient();
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  const lastSent=account.verificationEmailSentAt;
  const recentlySent=sent || Boolean(lastSent);

  async function send(){
    setBusy(true);
    setError('');
    try {
      await api('/account/verification','POST');
      setSent(true);
      await client.invalidateQueries({queryKey:['account']});
    } catch(err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return <section className="desk-panel desk-verification" aria-label="Email verification">
    <Mail size={20} aria-hidden="true"/>
    <div>
      <h2>{recentlySent?'Check your inbox':'Verify your email'}</h2>
      <p role="status">{recentlySent
        ? <>Verification link sent to <strong>{account.email}</strong>. Check Spam if it doesn’t appear.</>
        : <>Send a verification link to <strong>{account.email}</strong> to unlock uploads and transcription.</>}</p>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
    <button type="button" className="desk-button" disabled={busy} onClick={()=>void send()}>
      {busy?'Sending…':recentlySent?'Resend email':'Send verification email'}
    </button>
  </section>;
}
