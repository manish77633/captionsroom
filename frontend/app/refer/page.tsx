'use client';

import { Copy, Users } from 'lucide-react';
import { useState } from 'react';
import { AccountStudio } from '../studio-ui/account-studio';

export default function Refer() {
  const [status,setStatus] = useState('');
  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(new URL('/signup',window.location.origin).href);
      setStatus('Invitation link copied.');
    } catch {setStatus('Copy the link from the field below.');}
  }
  return <AccountStudio>{() => <div className="desk-container">
    <h1>Invite an editor</h1><p>Send a teammate a link to create their own Captionroom account.</p>
    <section className="desk-panel desk-empty">
      <span className="desk-icon"><Users /></span><h2>Share Captionroom</h2>
      <button type="button" onClick={() => void copyInvitation()}><Copy size={17} /> Copy invitation link</button>
      {status && <><p role="status">{status}</p><label className="desk-field">Invitation link<input readOnly value={new URL('/signup',window.location.origin).href} onFocus={event => event.target.select()} /></label></>}
    </section>
  </div>}</AccountStudio>;
}
