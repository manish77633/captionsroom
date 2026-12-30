import {useRef,useState,type RefObject} from 'react';

type Range={start:number;end:number};
export type ClipMode='move'|'start'|'end';

function snapRange(next:Range,mode:ClipMode,threshold:number,duration:number,snapPoints?:number[]):Range{
  if(!snapPoints?.length || threshold<=0) return next;
  let bestStart=next.start, bestDist=threshold, snappedStart=false;
  let bestEnd=next.end, bestEndDist=threshold, snappedEnd=false;
  for(const p of snapPoints){
    if(mode==='move' || mode==='start'){
      const d=Math.abs(next.start-p);
      if(d<bestDist){bestDist=d;bestStart=p;snappedStart=true;}
    }
    if(mode==='move' || mode==='end'){
      const d=Math.abs(next.end-p);
      if(d<bestEndDist){bestEndDist=d;bestEnd=p;snappedEnd=true;}
    }
  }
  const minLength=Math.min(.05,next.end-next.start);
  if(mode==='start' && snappedStart) return {start:Math.min(next.end-minLength,Math.max(0,bestStart)),end:next.end};
  if(mode==='end' && snappedEnd) return {start:next.start,end:Math.max(next.start+minLength,Math.min(duration,bestEnd))};
  if(mode==='move'){
    const len=next.end-next.start;
    if(snappedStart && (!snappedEnd || bestDist<=bestEndDist)){
      const s=Math.max(0,Math.min(duration-len,bestStart));
      return {start:s,end:s+len};
    }
    if(snappedEnd){
      const e=Math.min(duration,Math.max(len,bestEnd));
      return {start:e-len,end:e};
    }
  }
  return next;
}

export function TimelineCaptionClip({text,range,duration,selected,current,missing,snapPoints,playheadRef,onSelect,onAdjust,onCommit}:{
  text:string;range:Range;duration:number;selected:boolean;current?:boolean;missing?:boolean;snapPoints?:number[];playheadRef?:RefObject<number>;
  onSelect:()=>void;onAdjust:(mode:ClipMode,delta:number)=>Range;onCommit:(range:Range)=>void;
}){
  const [draft,setDraft]=useState<Range>();
  const drag=useRef<{x:number;scale:number;mode:ClipMode;moved:boolean}|undefined>(undefined);
  const suppressClick=useRef(false);
  const clip=draft??range;
  function move(x:number){
    const state=drag.current;
    if(!state || (!state.moved && Math.abs(x-state.x)<3)) return;
    state.moved=true;
    const raw=onAdjust(state.mode,Math.round((x-state.x)/state.scale*100)/100);
    const points=playheadRef?snapPoints?[playheadRef.current,...snapPoints]:[playheadRef.current]:snapPoints;
    return snapRange(raw,state.mode,6/Math.max(1,state.scale),duration,points);
  }
  const label=missing?`${text} (Media missing on this device)`:text;
  return <button type="button" aria-label={label} title={missing?'Media missing on this device':text+' · Drag center to move, or drag either edge to trim'}
    aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+Shift+ArrowLeft Alt+Shift+ArrowRight Alt+Control+ArrowLeft Alt+Control+ArrowRight"
    className={['timeline-caption-clip',selected?'selected':'',current?'current-clip':'',missing?'missing':''].filter(Boolean).join(' ')}
    style={{left:clip.start/duration*100+'%',width:(clip.end-clip.start)/duration*100+'%'}}
    onKeyDown={event=>{
      if(!event.altKey || (event.key!=='ArrowLeft' && event.key!=='ArrowRight')) return;
      event.preventDefault();
      onCommit(onAdjust(event.shiftKey?'start':event.ctrlKey?'end':'move',event.key==='ArrowLeft'?-.05:.05));
    }}
    onPointerDown={event=>{
      if(event.button!==0) return;
      const edge=event.target instanceof HTMLElement?event.target.dataset.trim:undefined;
      const mode=edge==='start' || edge==='end'?edge:'move';
      drag.current={x:event.clientX,scale:event.currentTarget.parentElement!.getBoundingClientRect().width/duration,mode,moved:false};
      suppressClick.current=false;
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId)) setDraft(move(event.clientX));}}
    onPointerUp={event=>{
      const next=move(event.clientX);
      suppressClick.current=Boolean(next);
      drag.current=undefined;
      setDraft(undefined);
      if(next) onCommit(next);
    }}
    onPointerCancel={()=>{drag.current=undefined;setDraft(undefined);}}
    onClick={event=>{event.stopPropagation();if(!suppressClick.current || event.detail===0) onSelect();suppressClick.current=false;}}>
    {missing?`⚠ ${text}`:text}
    <span className="timeline-clip-edge" data-trim="start" aria-hidden="true"/>
    <span className="timeline-clip-edge" data-trim="end" aria-hidden="true"/>
  </button>;
}
