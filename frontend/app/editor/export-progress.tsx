import { CheckCheck, Clapperboard, Download, Film, Upload, WandSparkles } from 'lucide-react';
import { formatApproxEta } from '../preview/browser-export/auto-quality';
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
  const eta=formatApproxEta(progress.etaSeconds);
  const meterRight=percent===undefined?'':(eta?`${percent}% · ${eta} left`:`${percent}%`);
  return <div className="export-run">
    <div className="export-art" aria-hidden="true"><i/><i/><div key={progress.stage}><Icon size={40} strokeWidth={1.45}/></div></div>
    <div className="export-meter"><span>Processing</span><strong>{meterRight}</strong>
      <progress aria-label="Export progress" max={100} value={percent} />
    </div>
    <div className="export-stage" key={progress.stage} role="status"><h3>{title}</h3><p>{progress.detail??text}</p></div>
    <button type="button" disabled={cancelling} onClick={onCancel}>{cancelling?'Cancelling…':'Cancel export'}</button>
  </div>;
}

export function GenerationProgressCard({onCancel}: {onCancel:()=>void}) {
  return <div className="export-run generation-run">
    <div className="generation-art" aria-hidden="true">
      <div className="generation-wave">{[12,24,18,38,26,48,35,56,31,44,24,37,18,23,12].map((height,index)=>
        <i key={index} style={{height,animationDelay:`${index * -85}ms`}}/>)}</div>
      <div className="generation-glyph"><WandSparkles size={20} strokeWidth={1.6}/></div>
      <div className="generation-caption-lines"><i/><i/></div>
    </div>
    <p className="media-progress-description" role="status">Listening to your audio and timing the subtitles.</p>
    <button type="button" onClick={onCancel}>Cancel generation</button>
  </div>;
}
