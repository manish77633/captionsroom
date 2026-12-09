import Link from 'next/link';
import { PublicStudio } from '../studio-ui/account-studio';

export default function Support(){
  return <PublicStudio>
    <h1>Help &amp; support</h1>
    <section className="desk-panel desk-plan">
      <h2>Common questions</h2>
      <details><summary>Where are local videos saved?</summary>
        <p>The local workspace saves the active file and edits in this browser. Open the workspace to resume or choose another file.</p>
      </details>
      <details><summary>Why can’t I generate subtitles locally?</summary>
        <p>Local generation needs the preview renderer and a configured transcription provider. You can still open the existing sample captions.</p>
      </details>
      <details><summary>Where can I see my cloud usage?</summary>
        <p>Sign in and open <Link href="/account">Account &amp; usage</Link> to view your account limits.</p>
      </details>
    </section>
  </PublicStudio>;
}

