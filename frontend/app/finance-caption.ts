import words from './finance-words.json';

export const financeCues = Array.from({ length: 7 }, (_, clip) => {
  const offset = clip * 5;
  const local = words.filter(word => word.end > offset && word.start < offset + 8)
    .map(word => ({ ...word, start: Math.max(0, word.start - offset), end: Math.min(8, word.end - offset) }));
  const cues: (typeof local)[] = [];
  for (const word of local) {
    const previous = cues.at(-1);
    if (!previous || previous.length >= 5 || word.start - previous.at(-1)!.end > .45) cues.push([word]);
    else previous.push(word);
  }
  return cues.map(cue => ({ start: cue[0].start, end: cue.at(-1)!.end, words: cue }));
});

export function financeCaption(clip: number, time: number) {
  return financeCues[clip].find(cue => time >= cue.start && time < cue.end);
}

export function subtitleClock(time: number) {
  const milliseconds = Math.round(time * 1000);
  return '00:00:' + String(Math.floor(milliseconds / 1000)).padStart(2, '0') + ',' +
    String(milliseconds % 1000).padStart(3, '0');
}
