'use client';

import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowDown,ArrowUp,GripVertical,RotateCcw} from 'lucide-react';
import {useRef,useState} from 'react';
import {getTemplate} from '../../../shared/templates';
import {defaultTemplateOrder,templateOrderQueryKey,type TemplateOrderSettings} from '../../../shared/template-order';
import {api,message} from '../api';

type Group='presets'|'motion';
const groups=[['presets','Built-in presets'],['motion','Motion templates']] as const;

export function TemplateOrderEditor(){
  const client=useQueryClient();
  const query=useQuery({queryKey:templateOrderQueryKey,queryFn:()=>api<TemplateOrderSettings>('/template-order'),retry:false});
  const [draft,setDraft]=useState<TemplateOrderSettings>();
  const [group,setGroup]=useState<Group>('presets');
  const [status,setStatus]=useState('');
  const dragIndex=useRef<number|null>(null);
  const [dropIndex,setDropIndex]=useState<number|null>(null);
  const settings=draft??query.data;
  const save=useMutation({
    mutationFn:(value:TemplateOrderSettings)=>api<TemplateOrderSettings>('/admin/template-order','PUT',value),
    onSuccess:value=>{
      client.setQueryData(templateOrderQueryKey,value);
      setDraft(undefined);
      setStatus('Template order saved.');
    },
  });

  function change(next:TemplateOrderSettings){
    setDraft(next);
    setStatus('');
    save.reset();
  }
  function move(from:number,to:number){
    if(!settings || save.isPending || from===to || to<0 || to>=settings[group].length) return;
    const items=[...settings[group]];
    const [item]=items.splice(from,1);
    if(item===undefined) return;
    items.splice(to,0,item);
    change({...settings,[group]:items});
  }
  function switchGroup(next:Group){
    dragIndex.current=null;
    setDropIndex(null);
    setGroup(next);
  }
  if(!settings) return <p role={query.error?'alert':'status'}>{query.error?message(query.error):'Loading template order…'}</p>;

  return <section className="owner-panel" aria-label="Template order">
    <div className="owner-heading">
      <p>Drag rows or use the arrows to set the order shown in the editor.</p>
      <button type="button" className="desk-button desk-primary" disabled={!draft || save.isPending}
        onClick={()=>save.mutate(settings)}>{save.isPending?'Saving…':'Save order'}</button>
    </div>
    <div className="owner-actions" role="group" aria-label="Template group">
      {groups.map(([id,label])=><button key={id} type="button" className="desk-button"
        aria-pressed={id===group} disabled={save.isPending} onClick={()=>switchGroup(id)}>{label}</button>)}
    </div>
    <ol className="owner-template-order" aria-label={group==='presets'?'Built-in preset order':'Motion template order'}>
      {settings[group].map((id,index)=>{
        const name=group==='motion'?getTemplate(id)?.name??id:id;
        return <li key={id} data-drop-target={dropIndex===index || undefined}
          onDragOver={event=>{
            if(dragIndex.current===null || save.isPending) return;
            event.preventDefault();event.dataTransfer.dropEffect='move';setDropIndex(index);
          }}
          onDrop={event=>{
            event.preventDefault();
            const from=dragIndex.current;
            dragIndex.current=null;setDropIndex(null);
            if(from!==null) move(from,index);
          }}>
          <span className="owner-template-grip" title="Drag to reorder" draggable={!save.isPending}
            onDragStart={event=>{
              dragIndex.current=index;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);
            }}
            onDragEnd={()=>{dragIndex.current=null;setDropIndex(null);}}>
            <GripVertical size={18} aria-hidden="true"/>
          </span>
          <span className="owner-template-name">{name}</span>
          <div className="owner-template-arrows">
            <button type="button" className="desk-button" title="Move up" aria-label={'Move '+name+' up'}
              disabled={save.isPending || index===0} onClick={()=>move(index,index-1)}><ArrowUp size={16}/></button>
            <button type="button" className="desk-button" title="Move down" aria-label={'Move '+name+' down'}
              disabled={save.isPending || index===settings[group].length-1} onClick={()=>move(index,index+1)}><ArrowDown size={16}/></button>
          </div>
        </li>;
      })}
    </ol>
    <div className="owner-actions">
      <button type="button" className="desk-button" disabled={save.isPending}
        onClick={()=>change({...settings,[group]:[...defaultTemplateOrder[group]]})}><RotateCcw size={15}/> Reset this group</button>
      {draft && <button type="button" className="desk-button" disabled={save.isPending}
        onClick={()=>{setDraft(undefined);save.reset();setStatus('');void query.refetch();}}>Discard changes</button>}
    </div>
    {status && <p role="status">{status}</p>}
    {save.error && <p role="alert">{message(save.error)}</p>}
  </section>;
}
