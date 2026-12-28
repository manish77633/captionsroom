'use client';

import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowDown,ArrowUp,GripVertical,RotateCcw,Trash2,Play} from 'lucide-react';
import {useRef,useState} from 'react';
import {defaultStyle,templates} from '../../../shared/editor';
import {TemplateSample} from '../editor/template-gallery';
import {getTemplate} from '../../../shared/templates';
import {
  defaultSectionOrder,
  defaultTemplateOrder,
  layoutToOrderLists,
  motionKey,
  parseTemplateKey,
  presetKey,
  resolveGallerySections,
  templateOrderQueryKey,
  type TemplateOrderSettings,
  type TemplateSection,
} from '../../../shared/template-order';
import {api,message} from '../api';

const sectionLabels:Record<TemplateSection,string>={
  presets:'Built-in presets',
  motion:'Motion templates',
};

export function TemplateOrderEditor(){
  const client=useQueryClient();
  const query=useQuery({queryKey:templateOrderQueryKey,queryFn:()=>api<TemplateOrderSettings>('/template-order'),retry:false});
  const [draft,setDraft]=useState<TemplateOrderSettings>();
  const [group,setGroup]=useState<TemplateSection>('presets');
  const [playing,setPlaying]=useState<string>();
  const [status,setStatus]=useState('');
  const dragIndex=useRef<number|null>(null);
  const [dropIndex,setDropIndex]=useState<number|null>(null);
  const settings=draft??query.data;
  const save=useMutation({
    mutationFn:(value:TemplateOrderSettings)=>api<TemplateOrderSettings>('/admin/template-order','PUT',value),
    onSuccess:value=>{
      client.setQueryData(templateOrderQueryKey,value);
      setDraft(undefined);
      setStatus('Template gallery changes saved.');
    },
  });

  if(!settings) return <p role={query.error?'alert':'status'}>{query.error?message(query.error):'Loading template order…'}</p>;

  const sections=resolveGallerySections(settings,true);
  const layout={
    presets:sections.presets.map(entry=>entry.key),
    motion:sections.motion.map(entry=>entry.key),
  };
  const currentList=layout[group];
  const sectionOrder=sections.sectionOrder;

  function commit(nextSectionOrder:TemplateSection[],nextLayout:{presets:string[];motion:string[]}, removed=settings?.removed??[]){
    if(!settings) return;
    const flat=layoutToOrderLists(nextLayout);
    setDraft({
      revision:settings.revision,
      presets:flat.presets,
      motion:flat.motion,
      sectionOrder:nextSectionOrder,
      layout:nextLayout,
      removed,
    });
    setStatus('');
    save.reset();
  }
  function moveItem(from:number,to:number){
    if(save.isPending || from===to || to<0 || to>=currentList.length) return;
    const items=[...currentList];
    const [item]=items.splice(from,1);
    if(!item) return;
    items.splice(to,0,item);
    commit(sectionOrder,{...layout,[group]:items});
  }
  function moveToSection(key:string,target:TemplateSection){
    if(save.isPending || target===group) return;
    const nextFrom=layout[group].filter(item=>item!==key);
    const nextTo=[...layout[target],key];
    commit(sectionOrder,{...layout,[group]:nextFrom,[target]:nextTo});
  }
  function moveSection(index:number,direction:-1|1){
    const target=index+direction;
    if(save.isPending || target<0 || target>=sectionOrder.length) return;
    const next=[...sectionOrder];
    const [item]=next.splice(index,1);
    if(!item) return;
    next.splice(target,0,item);
    commit(next,layout);
  }
  function resetAll(){
    commit([...defaultSectionOrder],{
      presets:defaultTemplateOrder.presets.map(presetKey),
      motion:defaultTemplateOrder.motion.map(motionKey),
    },[]);
  }
  function switchGroup(next:TemplateSection){
    dragIndex.current=null;
    setDropIndex(null);
    setGroup(next);
  }

  return <section className="owner-panel" aria-label="Template order and sections">
    <div className="owner-heading">
      <p>Manage template section order, move any template between sections, and drag rows to set exact positions shown in the editor.</p>
      <button type="button" className="desk-button desk-primary" disabled={!draft || save.isPending}
        onClick={()=>save.mutate(settings)}>{save.isPending?'Saving…':'Save changes'}</button>
    </div>

    <div className="owner-form">
      <h3>Section order in editor</h3>
      <ol className="owner-template-order" aria-label="Template section order">
        {sectionOrder.map((id,index)=><li key={id}>
          <span className="owner-template-name">{sectionLabels[id]} <small>({layout[id].length})</small></span>
          <div className="owner-template-arrows">
            <button type="button" className="desk-button" title="Move section up" aria-label={'Move '+sectionLabels[id]+' section up'}
              disabled={save.isPending || index===0} onClick={()=>moveSection(index,-1)}><ArrowUp size={16}/></button>
            <button type="button" className="desk-button" title="Move section down" aria-label={'Move '+sectionLabels[id]+' section down'}
              disabled={save.isPending || index===sectionOrder.length-1} onClick={()=>moveSection(index,1)}><ArrowDown size={16}/></button>
          </div>
        </li>)}
      </ol>
    </div>

    <div className="owner-actions" role="group" aria-label="Template section">
      {sectionOrder.map(id=><button key={id} type="button" className="desk-button"
        aria-pressed={id===group} disabled={save.isPending} onClick={()=>switchGroup(id)}>
        {sectionLabels[id]} ({layout[id].length})
      </button>)}
    </div>

    {currentList.length ? <ol className="owner-template-order" aria-label={sectionLabels[group]+' order'}>
      {currentList.map((key,index)=>{
        const entry=parseTemplateKey(key);
        const name=entry?.kind==='motion'?getTemplate(entry.id)?.name??entry.id:entry?.id??key;
        const removed=settings.removed?.includes(key)??false;
        const previewStyle=entry?.kind==='preset'?templates[entry.id]:{...defaultStyle,templateId:entry?.id as typeof defaultStyle.templateId};
        const kindLabel=entry?.kind==='motion'?'Motion':'Preset';
        return <li key={key} data-drop-target={dropIndex===index || undefined}
          onDragOver={event=>{
            if(dragIndex.current===null || save.isPending) return;
            event.preventDefault();event.dataTransfer.dropEffect='move';setDropIndex(index);
          }}
          onDrop={event=>{
            event.preventDefault();
            const from=dragIndex.current;
            dragIndex.current=null;setDropIndex(null);
            if(from!==null) moveItem(from,index);
          }}>
          <span className="owner-template-grip" title="Drag to reorder" draggable={!save.isPending}
            onDragStart={event=>{
              dragIndex.current=index;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',key);
            }}
            onDragEnd={()=>{dragIndex.current=null;setDropIndex(null);}}>
            <GripVertical size={18} aria-hidden="true"/>
          </span>
          <button type="button" className="owner-template-preview" aria-label={'Play preview for '+name}
            aria-pressed={playing===key} onClick={()=>setPlaying(playing===key?undefined:key)}>
            <TemplateSample style={previewStyle} active={playing===key}/>
            {playing!==key && <Play size={14} aria-hidden="true"/>}
          </button>
          <span className="owner-template-name">
            {name} <small className="owner-template-kind">{kindLabel}{removed?' · Removed':''}</small>
          </span>
          <label className="owner-template-section-select" aria-label={'Section for '+name}>
            <select value={group} disabled={save.isPending}
              onChange={event=>moveToSection(key,event.target.value as TemplateSection)}>
              <option value="presets">{sectionLabels.presets}</option>
              <option value="motion">{sectionLabels.motion}</option>
            </select>
          </label>
          <button type="button" className="desk-button" disabled={save.isPending}
            aria-label={(removed?'Restore ':'Remove ')+name}
            onClick={()=>commit(sectionOrder,layout,removed?(settings.removed??[]).filter(id=>id!==key):[...(settings.removed??[]),key])}>
            {removed?<RotateCcw size={15}/>:<Trash2 size={15}/>} {removed?'Restore':'Remove'}
          </button>
          <div className="owner-template-arrows">
            <button type="button" className="desk-button" title="Move up" aria-label={'Move '+name+' up'}
              disabled={save.isPending || index===0} onClick={()=>moveItem(index,index-1)}><ArrowUp size={16}/></button>
            <button type="button" className="desk-button" title="Move down" aria-label={'Move '+name+' down'}
              disabled={save.isPending || index===currentList.length-1} onClick={()=>moveItem(index,index+1)}><ArrowDown size={16}/></button>
          </div>
        </li>;
      })}
    </ol> : <p className="owner-empty">No templates in this section. Move a template here using its section dropdown.</p>}

    <div className="owner-actions">
      <button type="button" className="desk-button" disabled={save.isPending}
        onClick={resetAll}><RotateCcw size={15}/> Reset all defaults</button>
      {draft && <button type="button" className="desk-button" disabled={save.isPending}
        onClick={()=>{setDraft(undefined);save.reset();setStatus('');void query.refetch();}}>Discard changes</button>}
    </div>
    {status && <p role="status">{status}</p>}
    {save.error && <p role="alert">{message(save.error)}</p>}
  </section>;
}
