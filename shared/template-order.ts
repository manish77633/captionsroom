import {z} from 'zod';
import {templates,type BuiltInTemplate} from './editor.ts';
import {templateCatalog,type CaptionTemplateId} from './templates/index.ts';

export const templateSections=['presets','motion'] as const;
export type TemplateSection=typeof templateSections[number];
export const defaultSectionOrder:TemplateSection[]=['presets','motion'];

export const defaultTemplateOrder={
  presets:Object.keys(templates) as BuiltInTemplate[],
  motion:templateCatalog.map(template=>template.id) as CaptionTemplateId[],
};

export type TemplateEntry=
  | {kind:'preset';id:BuiltInTemplate;key:`preset:${BuiltInTemplate}`}
  | {kind:'motion';id:CaptionTemplateId;key:`motion:${CaptionTemplateId}`};

export const presetKey=(name:BuiltInTemplate)=>`preset:${name}` as const;
export const motionKey=(id:CaptionTemplateId)=>`motion:${id}` as const;
const allPresetKeys=defaultTemplateOrder.presets.map(presetKey);
const allMotionKeys=defaultTemplateOrder.motion.map(motionKey);
const allTemplateKeys=[...allPresetKeys,...allMotionKeys] as [string,...string[]];

const orderList=<T extends string>(names:T[])=>z.array(z.enum(names)).length(names.length)
  .refine(order=>new Set(order).size===names.length,'Include each template exactly once');

const sectionOrderSchema=z.array(z.enum(templateSections)).length(templateSections.length)
  .refine(order=>new Set(order).size===templateSections.length,'Include each section exactly once');

const layoutSchema=z.object({
  presets:z.array(z.enum(allTemplateKeys)),
  motion:z.array(z.enum(allTemplateKeys)),
}).refine(layout=>{
  const combined=[...layout.presets,...layout.motion];
  return combined.length===allTemplateKeys.length && new Set(combined).size===allTemplateKeys.length;
},'Include each template in exactly one section');

export const templateOrderSchema=z.object({
  presets:orderList(defaultTemplateOrder.presets),
  motion:orderList(defaultTemplateOrder.motion),
  sectionOrder:sectionOrderSchema.optional(),
  layout:layoutSchema.optional(),
  removed:z.array(z.enum(allTemplateKeys)).max(allTemplateKeys.length).optional(),
});
export type TemplateOrder=z.infer<typeof templateOrderSchema>;
export type TemplateOrderSettings=TemplateOrder & {revision:number};
export type TemplateLayout={presets:string[];motion:string[]};
export const templateOrderQueryKey=['template-order'] as const;

function completeOrder<T extends string>(saved:readonly string[],defaults:T[]):T[]{
  return [...new Set([...saved,...defaults])].filter((name):name is T=>defaults.some(item=>item===name));
}

export function resolveTemplateOrder(saved?:{
  presets?:string[];
  motion?:string[];
  sectionOrder?:string[];
  removed?:string[];
  layout?:{presets?:string[];motion?:string[]};
} | null):TemplateOrder{
  const presets=completeOrder(saved?.presets??[],defaultTemplateOrder.presets);
  const motion=completeOrder(saved?.motion??[],defaultTemplateOrder.motion);
  const sectionOrder=completeOrder(saved?.sectionOrder??[],defaultSectionOrder);

  const validKeys=new Set<string>(allTemplateKeys);
  const seen=new Set<string>();
  const take=(list:readonly string[]|undefined)=>{
    const out:string[]=[];
    for(const key of list??[]){
      if(validKeys.has(key) && !seen.has(key)){seen.add(key);out.push(key);}
    }
    return out;
  };
  const layoutPresets=saved?.layout?take(saved.layout.presets):presets.map(presetKey);
  const layoutMotion=saved?.layout?take(saved.layout.motion):motion.map(motionKey);
  if(saved?.layout){
    for(const name of presets){
      const key=presetKey(name);
      if(!seen.has(key)){seen.add(key);layoutPresets.push(key);}
    }
    for(const id of motion){
      const key=motionKey(id);
      if(!seen.has(key)){seen.add(key);layoutMotion.push(key);}
    }
  }
  return {
    presets,
    motion,
    removed:[...new Set(saved?.removed??[])].filter(key=>validKeys.has(key)),
    ...(saved?.sectionOrder?{sectionOrder}:{}),
    ...(saved?.layout?{layout:{presets:layoutPresets,motion:layoutMotion}}:{}),
  };
}

export function parseTemplateKey(key:string):TemplateEntry|undefined{
  if(key.startsWith('preset:')){
    const name=key.slice(7) as BuiltInTemplate;
    if(defaultTemplateOrder.presets.includes(name)) return {kind:'preset',id:name,key:`preset:${name}`};
  } else if(key.startsWith('motion:')){
    const id=key.slice(7) as CaptionTemplateId;
    if(defaultTemplateOrder.motion.includes(id)) return {kind:'motion',id,key:`motion:${id}`};
  }
}

export function resolveGallerySections(order?:TemplateOrder|null, includeRemoved=false):{
  sectionOrder:TemplateSection[];
  presets:TemplateEntry[];
  motion:TemplateEntry[];
}{
  const resolved=resolveTemplateOrder(order);
  const sectionOrder=completeOrder(resolved.sectionOrder??[],defaultSectionOrder);
  const removed=new Set(includeRemoved?[]:resolved.removed);
  const rawPresets=resolved.layout?.presets??resolved.presets.map(presetKey);
  const rawMotion=resolved.layout?.motion??resolved.motion.map(motionKey);
  return {
    sectionOrder,
    presets:rawPresets.filter(key=>!removed.has(key)).map(parseTemplateKey).filter((entry):entry is TemplateEntry=>Boolean(entry)),
    motion:rawMotion.filter(key=>!removed.has(key)).map(parseTemplateKey).filter((entry):entry is TemplateEntry=>Boolean(entry)),
  };
}

export function layoutToOrderLists(layout:TemplateLayout):{presets:BuiltInTemplate[];motion:CaptionTemplateId[]}{
  const all=[...layout.presets,...layout.motion];
  const presets=completeOrder(
    all.filter(k=>k.startsWith('preset:')).map(k=>k.slice(7)),
    defaultTemplateOrder.presets,
  );
  const motion=completeOrder(
    all.filter(k=>k.startsWith('motion:')).map(k=>k.slice(7)),
    defaultTemplateOrder.motion,
  );
  return {presets,motion};
}
