import {z} from 'zod';
import {templates,type BuiltInTemplate} from './editor.ts';
import {templateCatalog,type CaptionTemplateId} from './templates/index.ts';

export const defaultTemplateOrder={
  presets:Object.keys(templates) as BuiltInTemplate[],
  motion:templateCatalog.map(template=>template.id) as CaptionTemplateId[],
};
const orderList=<T extends string>(names:T[])=>z.array(z.enum(names)).length(names.length)
  .refine(order=>new Set(order).size===names.length,'Include each template exactly once');
export const templateOrderSchema=z.object({
  presets:orderList(defaultTemplateOrder.presets),
  motion:orderList(defaultTemplateOrder.motion),
});
export type TemplateOrder=z.infer<typeof templateOrderSchema>;
export type TemplateOrderSettings=TemplateOrder & {revision:number};
export const templateOrderQueryKey=['template-order'] as const;

function completeOrder<T extends string>(saved:readonly string[],defaults:T[]):T[]{
  return [...new Set([...saved,...defaults])].filter((name):name is T=>defaults.some(item=>item===name));
}
export function resolveTemplateOrder(saved?:{presets?:string[];motion?:string[]} | null):TemplateOrder{
  return {
    presets:completeOrder(saved?.presets??[],defaultTemplateOrder.presets),
    motion:completeOrder(saved?.motion??[],defaultTemplateOrder.motion),
  };
}
