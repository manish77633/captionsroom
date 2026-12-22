import { PreviewWorkspace } from './workspace';

export default function Page() {
  return <PreviewWorkspace browserBeta={process.env.CAPTIONROOM_BROWSER_BETA==='1'}/>;
}
