import { CheckCheck, Clapperboard, Download, Film, Upload } from 'lucide-react';
import type { PreviewExportProgress } from './studio';
import './export-progress.css';

const stages = {
  preparing: {Icon: Film, title:'Preparing video', text:'Checking your video and caption settings.'},
  uploading: {Icon: Upload, title:'Sending video', text:'Transferring the source to the renderer.'},
  rendering: {Icon: Clapperboard, title:'Rendering captions', text:'Embedding the edited captions in your video.'},
  finalizing: {Icon: CheckCheck, title:'Finalizing MP4', text:'Finishing the video and audio tracks.'},
  downloading: {Icon: Download, title:'Receiving MP4', text:'Your finished video is on its way.'},
};

export function ExportProgressCard({progress,onCancel,cancelling}: {
  progress:PreviewExportProgress;onCancel:()=>void;cancelling?:boolean;
}) {
  const {Icon,title,text}=stages[progress.stage];
  const percent=progress.percent===undefined?undefined:Math.max(0,Math.min(100,Math.round(progress.percent)));
  return <div className="export-run">
    <div className="export-art" aria-hidden="true"><i/><i/><div key={progress.stage}><Icon size={48} strokeWidth={1.45}/></div></div>
    <div className="export-meter"><span>Processing</span><strong>{percent===undefined?'':percent+'%'}</strong>
      <progress aria-label="Export progress" max={100} value={percent} />
    </div>
    <div className="export-stage" key={progress.stage} role="status"><h3>{title}</h3><p>{progress.detail??text}</p></div>
    <button type="button" disabled={cancelling} onClick={onCancel}>{cancelling?'Please wait…':'Cancel export'}</button>
  </div>;
}
