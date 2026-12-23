import { CaptionroomLanding } from './captionroom-landing';

export default function Home() {
  return <CaptionroomLanding browserBeta={process.env.CAPTIONROOM_BROWSER_BETA==='1'}/>;
}
