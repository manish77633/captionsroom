import {popSingle} from './pop-single.ts';
import {karaokeSweep} from './karaoke-sweep.ts';
import {pillMarker} from './pill-marker.ts';
import {typewriter} from './typewriter.ts';
import {springBounce} from './spring-bounce.ts';
import {editorial} from './editorial-softline.ts';
import {neonGlow} from './neon-glow.ts';
import {heavyOutline} from './heavy-outline.ts';
import {stackedTwoLine} from './stacked-two-line.ts';
import {minimalClean} from './minimal-clean.ts';
import type {CaptionTemplate} from './types.ts';

export type {CaptionTemplate} from './types.ts';
export {templateIds,type CaptionTemplateId} from './ids.ts';

export const templateCatalog = [
  popSingle,karaokeSweep,pillMarker,typewriter,springBounce,editorial,neonGlow,heavyOutline,stackedTwoLine,minimalClean,
] as const satisfies readonly CaptionTemplate[];

const templatesById:ReadonlyMap<string,CaptionTemplate>=new Map(templateCatalog.map(template=>[template.id,template]));

export function getTemplate(id:string|null|undefined):CaptionTemplate|undefined {
  return id ? templatesById.get(id) : undefined;
}
