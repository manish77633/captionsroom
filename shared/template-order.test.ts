import {describe,expect,it} from 'vitest';
import {
  defaultTemplateOrder,
  layoutToOrderLists,
  motionKey,
  presetKey,
  resolveGallerySections,
  resolveTemplateOrder,
  templateOrderSchema,
} from './template-order.js';

describe('template order and sections',()=>{
  it('stays backward compatible with saved {presets, motion} objects',()=>{
    const legacy={
      presets:[...defaultTemplateOrder.presets].reverse(),
      motion:[...defaultTemplateOrder.motion].reverse(),
    };
    const parsed=templateOrderSchema.parse(legacy);
    const sections=resolveGallerySections(parsed);
    expect(sections.sectionOrder).toEqual(['presets','motion']);
    expect(sections.presets.map(e=>e.id)).toEqual(legacy.presets);
    expect(sections.motion.map(e=>e.id)).toEqual(legacy.motion);
  });

  it('supports reordering sections and moving templates between sections',()=>{
    const movedPreset=presetKey(defaultTemplateOrder.presets[0]);
    const movedMotion=motionKey(defaultTemplateOrder.motion[0]);
    const layout={
      presets:[...defaultTemplateOrder.presets.slice(1).map(presetKey),movedMotion],
      motion:[movedPreset,...defaultTemplateOrder.motion.slice(1).map(motionKey)],
    };
    const flat=layoutToOrderLists(layout);
    const parsed=templateOrderSchema.parse({
      presets:flat.presets,
      motion:flat.motion,
      sectionOrder:['motion','presets'],
      layout,
    });
    const sections=resolveGallerySections(parsed);
    expect(sections.sectionOrder).toEqual(['motion','presets']);
    expect(sections.motion[0]).toEqual({kind:'preset',id:defaultTemplateOrder.presets[0],key:movedPreset});
    expect(sections.presets.at(-1)).toEqual({kind:'motion',id:defaultTemplateOrder.motion[0],key:movedMotion});
    expect(resolveTemplateOrder(parsed).layout).toEqual(layout);
  });

  it('rejects duplicate or missing templates across sections',()=>{
    const dupPreset=presetKey(defaultTemplateOrder.presets[0]);
    expect(()=>templateOrderSchema.parse({
      ...defaultTemplateOrder,
      layout:{
        presets:[...defaultTemplateOrder.presets.map(presetKey),dupPreset],
        motion:defaultTemplateOrder.motion.map(motionKey),
      },
    })).toThrow();
  });
});
