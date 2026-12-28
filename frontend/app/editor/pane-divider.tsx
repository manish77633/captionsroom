import { useEffect, useRef } from 'react';

export function PaneDivider({label, axis, direction=1, className, value, min, max, onResize}:{
  label:string;
  axis:'x'|'y';
  direction?:1|-1;
  className?:string;
  value:number;
  min:number;
  max:number;
  onResize:(size:number)=>void;
}){
  const drag=useRef<{position:number;size:number}|undefined>(undefined);
  const divider=useRef<HTMLDivElement>(null);
  const resizeDirection=(element:HTMLDivElement)=>getComputedStyle(element).getPropertyValue('--divider-direction').trim()==='1'?1:direction;
  const resize=(size:number)=>onResize(Math.round(Math.max(min,Math.min(max,size))));
  useEffect(()=>{
    const element=divider.current;
    const gesture=(event:WheelEvent)=>{
      if(!event.ctrlKey && !event.altKey) return;
      event.preventDefault();
      const delta=axis==='x' && !event.ctrlKey && event.deltaX?event.deltaX:event.deltaY;
      onResize(Math.round(Math.max(min,Math.min(max,value-delta*.7))));
    };
    element?.addEventListener('wheel',gesture,{passive:false});
    return ()=>element?.removeEventListener('wheel',gesture);
  },[axis,min,max,onResize,value]);
  return <div ref={divider} className={className?'pane-divider '+className:'pane-divider'} role="separator" tabIndex={0} aria-label={label}
    aria-orientation={axis==='x'?'vertical':'horizontal'}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.min(max,value)}
    onPointerDown={event=>{
      if(event.button!==0) return;
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current={position:axis==='x'?event.clientX:event.clientY,size:value};
    }}
    onPointerMove={event=>{
      if(!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const position=axis==='x'?event.clientX:event.clientY;
      resize(drag.current.size+(position-drag.current.position)*resizeDirection(event.currentTarget));
    }}
    onLostPointerCapture={()=>{drag.current=undefined;}}
    onKeyDown={event=>{
      const arrows=axis==='x'?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];
      if(event.key==='Home') resize(min);
      else if(event.key==='End') resize(max);
      else if(arrows.includes(event.key)) resize(value+(event.key===arrows[0]?-16:16)*resizeDirection(event.currentTarget));
      else return;
      event.preventDefault();
    }}/>;
}
