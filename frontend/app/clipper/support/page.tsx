'use client';

import { ClipperChrome } from '../clipper-chrome';
import '../clipper.css';

export default function Support(){
  return <div className="clipper-page clipper-shell clipper-dashboard-shell">
    <ClipperChrome />
    <main className="clipper-container clipper-dashboard clipper-product-page">
      <h1>Clipper help &amp; support</h1>
      <section className="clipper-card">
        <h2>Common questions</h2>
        <details><summary>Where are my clips saved?</summary><p>Your video and draft stay in this browser. Open Clip workspace here to resume.</p></details>
        <details><summary>How do I edit a clip?</summary><p>Choose Open in editor on a suggested clip to edit its captions and apply templates. Use Back to Clipper when done.</p></details>
        <details><summary>Which allowance does subtitle generation use?</summary><p>Subtitle generation for clips uses the monthly allowance shown in Clipper Plans &amp; usage.</p></details>
      </section>
    </main>
  </div>;
}
