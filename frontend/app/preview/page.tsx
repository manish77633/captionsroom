import { PreviewWorkspace } from './workspace';

export default async function Page({ searchParams }: { searchParams?: Promise<{ from?: string; clipId?: string }> }) {
  const params = searchParams ? await searchParams : undefined;
  const fromClipper = params?.from === 'clipper';
  const browserBeta = process.env.CAPTIONROOM_BROWSER_BETA === '1' || fromClipper;
  return (
    <PreviewWorkspace
      browserBeta={browserBeta}
      storageScopeOverride={fromClipper ? 'captionroom-clipper-draft' : undefined}
      clipperClipId={fromClipper ? params?.clipId : undefined}
    />
  );
}
