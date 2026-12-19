import {useRef,useState} from 'react';

type Range={start:number;end:number};
export type ClipMode='move'|'start'|'end';

export function TimelineCaptionClip({text,range,duration,selected,current,onSelect,onAdjust,onCommit}:{
  text:string;range:Range;duration:number;selected:boolean;current?:boolean;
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
    return onAdjust(state.mode,Math.round((x-state.x)/state.scale*100)/100);
  }
  return <button type="button" aria-label={text} title={text+' · Drag center to move, or drag either edge to trim'}
    aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+Shift+ArrowLeft Alt+Shift+ArrowRight Alt+Control+ArrowLeft Alt+Control+ArrowRight"
    className={['timeline-caption-clip',selected?'selected':'',current?'current-clip':''].join(' ')}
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
    {text}
    <span className="timeline-clip-edge" data-trim="start" aria-hidden="true"/>
    <span className="timeline-clip-edge" data-trim="end" aria-hidden="true"/>
  </button>;
}
