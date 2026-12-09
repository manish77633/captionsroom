import {describe,expect,it} from 'vitest';
import {defaultStyle,styleSchema} from '../editor.ts';
import {getTemplate,templateCatalog,templateIds} from './index.ts';

describe('caption template catalog',()=>{
  it('has one specification per persisted ID and distinct grouping, highlight and motion combinations',()=>{
    expect(templateCatalog.map(template=>template.id)).toEqual(templateIds);
    expect(new Set(templateIds).size).toBe(10);
    expect(new Set(templateCatalog.map(template=>[
      template.phraseMode,template.maxWordsPerGroup,template.lineBreakRule,template.active,template.entry.kind,template.exit.kind,
    ].join(':'))).size).toBe(10);
    expect(getTemplate('removed-template')).toBeUndefined();
  });

  it.each(templateCatalog)('$name uses a valid visual style and decorative motion budget',template=>{
    expect(getTemplate(template.id)).toBe(template);
    expect(styleSchema.safeParse({...defaultStyle,...template.style,font:template.fontStack[0],
      fontWeight:template.fontWeight,textCase:template.textCase,x:template.position.x,y:template.position.y,
      alignment:template.position.alignment,templateId:template.id}).success).toBe(true);
    expect(template.fontStack[1]).toBe('Noto Sans Devanagari');
    expect(template.entry.leadMs).toBeLessThanOrEqual(template.entry.durationMs);
    expect(template.exit.leadMs).toBe(0);
    expect(template.emphasis.soft.color).not.toBe(template.emphasis.strong.color);
    expect(template.tags.callout.color).not.toBe(template.tags.escalate.color);
    expect(template.longWord).toBe('wrap-graphemes');
    expect(template.hindiConjuncts).toBe('keep-graphemes');
  });
});
