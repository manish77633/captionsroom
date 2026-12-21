'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api,message } from '../api';

export default function VerifyEmail(){
  const client=useQueryClient();
  const [status,setStatus]=useState('');
  const [verified,setVerified]=useState(false);
  const [busy,setBusy]=useState(false);

  async function verify(){
    setBusy(true);
    setStatus('');
    try {
      const token=new URLSearchParams(window.location.search).get('token');
      if(!token) throw new Error('The verification link is missing.');
      await api('/auth/verify-email','POST',{token});
      await client.invalidateQueries({queryKey:['account']});
      setVerified(true);
      setStatus('Your email is verified.');
      window.history.replaceState(null,'','/verify-email');
    } catch(error) {
      setStatus(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <main className="access"><section className="panel authcard">
    <h1>Verify your email</h1>
    {status && <p role="status">{status}</p>}
    {!verified && <button className="button" disabled={busy} onClick={()=>void verify()}>Confirm email</button>}
    <Link href={verified?'/studio':'/account'}>{verified?'Open Studio':'Back to Account settings'}</Link>
  </section></main>;
}
