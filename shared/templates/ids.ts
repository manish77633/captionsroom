export const templateIds = [
  'pop-single','karaoke-sweep','pill-marker','typewriter','spring-bounce','editorial-softline',
  'neon-glow','heavy-outline','stacked-two-line','minimal-clean',
] as const;

export type CaptionTemplateId = typeof templateIds[number];
