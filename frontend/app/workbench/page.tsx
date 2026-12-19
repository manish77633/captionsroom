import Link from 'next/link';
import {Upload} from 'lucide-react';
import {WorkbenchShell} from './shell';

export default function Workbench(){
  return <WorkbenchShell>
    <h1>Video workspace</h1>
    <section className="studio-upload" aria-label="Open a video">
      <h2>Use your own video</h2>
      <p>Sign in to Studio to upload a clip and generate subtitles.</p>
      <Link className="studio-action" href="/studio"><Upload size={17} aria-hidden="true"/>Open Studio</Link>
    </section>
    <section className="studio-block studio-demo">
      <video src="/mr-finance-demo.mp4" muted preload="metadata" aria-hidden="true"/>
      <div><h2>Sample project</h2><p>Try subtitle styles and timing on the bundled clip.</p>
        <Link className="studio-action" href="/preview">Open sample</Link>
      </div>
    </section>
  </WorkbenchShell>;
}
