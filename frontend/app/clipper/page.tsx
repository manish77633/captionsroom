import { Suspense } from 'react';
import { ClipperWorkspace } from './clipper-workspace';

export default function Page() {
  return (
    <Suspense fallback={<main className="clipper-page" style={{ padding: 24 }}>Loading Clipper…</main>}>
      <ClipperWorkspace browserBeta={process.env.CAPTIONROOM_BROWSER_BETA === '1'} />
    </Suspense>
  );
}
