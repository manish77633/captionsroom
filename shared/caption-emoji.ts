import { estimateWordTimings, tokenizeCaption, untimedWordStyles, type Caption } from './editor.ts';

export const COMMON_EMOJIS = [
  '🔥', '💰', '📈', '🏠', '⏰', '💡', '🚀', '✅', '⚠️', '❤️', '🎯', '🎥', '📱', '🤯', '✨', '🏆', '👇', '💯',
] as const;

const EMOJI_RULES: ReadonlyArray<{ emoji: string; words: readonly string[] }> = [
  { emoji: '💰', words: ['money', 'cash', 'paisa', 'paise', 'rupee', 'rupees', 'price', 'cost', 'budget', 'loan', 'income', 'salary', 'profit', 'rich', 'wealth', 'paiso', 'पैसा', 'पैसे', 'पैसों', 'रुपये', 'रुपए', 'कीमत', 'लोन', 'कमाई', 'मुनाफा'] },
  { emoji: '📈', words: ['grow', 'growth', 'profit', 'increase', 'scale', 'double', 'viral', 'views', 'reach', 'boost', 'invest', 'stock', 'finance', 'return', 'बढ़े', 'ग्रोथ', 'निवेश', 'रिटर्न'] },
  { emoji: '🏠', words: ['home', 'house', 'ghar', 'makaan', 'flat', 'property', 'room', 'plot', 'villa', 'bhk', 'rent', 'buy', 'घर', 'मकान', 'फ्लैट', 'प्रॉपर्टी', 'कमरा', 'प्लॉट'] },
  { emoji: '🔥', words: ['fire', 'aag', 'hot', 'lit', 'epic', 'crazy', 'insane', 'trending', 'viral', 'best', 'killer', 'power', 'आग', 'कमाल', 'धमाका', 'जबरदस्त'] },
  { emoji: '⏰', words: ['time', 'waqt', 'samay', 'clock', 'hour', 'minute', 'second', 'fast', 'quick', 'jaldi', 'today', 'now', 'deadline', 'wait', 'समय', 'वक्त', 'जल्दी', 'आज', 'अभी', 'इंतजार'] },
  { emoji: '💡', words: ['idea', 'tip', 'tips', 'secret', 'trick', 'hack', 'plan', 'soch', 'smart', 'learn', 'mind', 'dimag', 'reason', 'आइडिया', 'टिप्स', 'सीक्रेट', 'ट्रिक', 'सोच', 'दिमाग', 'तरीका'] },
  { emoji: '🚀', words: ['launch', 'start', 'rocket', 'future', 'next', 'level', 'upgrade', 'build', 'create', 'shuru', 'शुरू', 'लॉन्च', 'भविष्य', 'आगे'] },
  { emoji: '✅', words: ['done', 'yes', 'right', 'correct', 'sahi', 'true', 'confirmed', 'ready', 'complete', 'approved', 'free', 'easy', 'simple', 'सही', 'तैयार', 'पूरा', 'आसान', 'फ्री'] },
  { emoji: '⚠️', words: ['warning', 'careful', 'mistake', 'danger', 'stop', 'avoid', 'never', 'wrong', 'loss', 'risk', 'galti', 'khatra', 'dhyan', 'galat', 'savdhaan', 'गलती', 'खतरा', 'ध्यान', 'नुकसान', 'गलत', 'रुक'] },
  { emoji: '❤️', words: ['love', 'heart', 'pyaar', 'dil', 'care', 'family', 'dream', 'sapna', 'sapne', 'happy', 'khush', 'pasand', 'प्यार', 'दिल', 'परिवार', 'सपना', 'सपने', 'खुश', 'पसंद'] },
  { emoji: '🎯', words: ['goal', 'target', 'focus', 'point', 'main', 'exact', 'perfect', 'plan', 'result', 'mission', 'लक्ष्य', 'फोकस', 'सटीक', 'रिजल्ट'] },
  { emoji: '🎥', words: ['video', 'reel', 'reels', 'shorts', 'shoot', 'camera', 'edit', 'editor', 'creator', 'youtube', 'instagram', 'film', 'clip', 'वीडियो', 'शूट', 'कैमरा', 'एडिट', 'रील', 'फिल्म'] },
  { emoji: '📱', words: ['phone', 'mobile', 'app', 'link', 'bio', 'follow', 'subscribe', 'share', 'dm', 'comment', 'click', 'tap', 'website', 'online', 'फोन', 'मोबाइल', 'ऐप', 'फॉलो', 'सब्सक्राइब', 'शेयर', 'कमेंट'] },
  { emoji: '🏔️', words: ['travel', 'trip', 'hill', 'hills', 'mountain', 'munnar', 'scenic', 'view', 'nature', 'safar', 'route', 'road', 'pahad', 'nazaara', 'पहाड़', 'पहाड़ों', 'सफर', 'नज़ारा', 'रास्ता', 'मुन्नार'] },
  { emoji: '🏆', words: ['win', 'winner', 'top', 'number', 'award', 'champion', 'success', 'jeet', 'successful', 'achieve', 'जीत', 'सफल', 'सफलता', 'बेस्ट'] },
  { emoji: '✨', words: ['new', 'style', 'magic', 'clean', 'smooth', 'luxury', 'premium', 'beautiful', 'naya', 'sundar', 'नया', 'खूबसूरत', 'शानदार', 'प्रीमियम'] },
  { emoji: '🤖', words: ['ai', 'bot', 'agent', 'auto', 'automatic', 'prompt', 'tool', 'software', 'tech', 'code', 'coding', 'एआई', 'ऑटो', 'टेक', 'कोड'] },
  { emoji: '💯', words: ['100', 'percent', 'hundred', 'guaranteed', 'sure', 'real', 'honest', 'sach', 'asli', 'pakka', 'सच', 'असली', 'पक्का'] },
  { emoji: '👇', words: ['below', 'here', 'watch', 'check', 'see', 'neeche', 'dekho', 'yahan', 'नीचे', 'देखो', 'यहाँ', 'यहां'] },
];

const BROLL_TOPICS: ReadonlyArray<{ keyword: string; label: string; words: readonly string[] }> = [
  { keyword: 'finance-money', label: 'Finance / Currency', words: ['money', 'cash', 'paisa', 'paise', 'paiso', 'budget', 'loan', 'income', 'salary', 'profit', 'invest', 'पैसा', 'पैसे', 'पैसों', 'लोन', 'कमाई', 'निवेश'] },
  { keyword: 'real-estate', label: 'Home / Property', words: ['home', 'house', 'ghar', 'makaan', 'flat', 'property', 'room', 'plot', 'villa', 'bhk', 'घर', 'मकान', 'फ्लैट', 'प्रॉपर्टी'] },
  { keyword: 'travel-hills', label: 'Travel / Scenic Hills', words: ['travel', 'trip', 'hill', 'hills', 'mountain', 'munnar', 'scenic', 'view', 'road', 'route', 'safar', 'पहाड़', 'पहाड़ों', 'नज़ारा', 'सफर'] },
  { keyword: 'video-editing', label: 'Creator / Editing Desk', words: ['video', 'reel', 'shorts', 'camera', 'shoot', 'edit', 'creator', 'youtube', 'वीडियो', 'कैमरा', 'एडिट', 'शूट'] },
  { keyword: 'tech-ai', label: 'Tech / AI Workflow', words: ['ai', 'software', 'app', 'code', 'phone', 'mobile', 'online', 'website', 'tool', 'एआई', 'मोबाइल', 'ऐप', 'कोड'] },
  { keyword: 'clock-time', label: 'Time / Urgency', words: ['time', 'waqt', 'samay', 'fast', 'deadline', 'jaldi', 'minute', 'hour', 'समय', 'वक्त', 'जल्दी'] },
  { keyword: 'growth-chart', label: 'Business / Growth', words: ['growth', 'grow', 'scale', 'viral', 'views', 'reach', 'success', 'business', 'ग्रोथ', 'सफलता'] },
];

const stripPunctuation = (value: string) =>
  value.toLowerCase().replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

export function suggestEmojiForWord(word: string): string | undefined {
  const clean = stripPunctuation(word);
  if (!clean) return undefined;
  for (const rule of EMOJI_RULES) {
    if (rule.words.includes(clean)) return rule.emoji;
  }
  return undefined;
}

export function suggestCaptionEmojis(caption: Pick<Caption, 'text'>, maxPerCue = 2) {
  const tokens = tokenizeCaption(caption.text);
  const picks: { index: number; word: string; emoji: string }[] = [];
  const used = new Set<string>();
  tokens.forEach((word, index) => {
    if (picks.length >= maxPerCue) return;
    const emoji = suggestEmojiForWord(word);
    if (!emoji || used.has(emoji)) return;
    used.add(emoji);
    picks.push({ index, word, emoji });
  });
  return picks;
}

export function applySuggestedEmojisToCaption(caption: Caption, maxPerCue = 2): Caption {
  const picks = suggestCaptionEmojis(caption, maxPerCue);
  if (!picks.length) return caption;
  const words = (caption.words ?? estimateWordTimings(caption)).map(word => ({ ...word }));
  let changed = false;
  for (const pick of picks) {
    const entry = words[pick.index];
    if (!entry || entry.style?.emoji) continue;
    entry.style = { ...entry.style, emoji: pick.emoji };
    changed = true;
  }
  if (!changed) return caption;
  return caption.words ? { ...caption, words } : { ...caption, untimedWordStyles: untimedWordStyles(words) };
}

export function autoApplyEmojis(captions: Caption[], maxPerCue = 2): { captions: Caption[]; added: number } {
  let added = 0;
  const next = captions.map(caption => {
    const before = (caption.words ?? estimateWordTimings(caption)).filter(word => word.style?.emoji).length;
    const updated = applySuggestedEmojisToCaption(caption, maxPerCue);
    const after = (updated.words ?? estimateWordTimings(updated)).filter(word => word.style?.emoji).length;
    added += Math.max(0, after - before);
    return updated;
  });
  return { captions: next, added };
}

function stripEmojiFromStyle<T extends Record<string, unknown>>(style: T | undefined): T | undefined {
  if (!style || !('emoji' in style)) return style;
  const rest = Object.fromEntries(Object.entries(style).filter(([key, value]) => key !== 'emoji' && value !== undefined));
  return Object.keys(rest).length ? (rest as T) : undefined;
}

export function clearCaptionEmojis(caption: Caption): Caption {
  const words = caption.words?.map(word => ({ ...word, style: stripEmojiFromStyle(word.style) }));
  const untimed = caption.untimedWordStyles?.flatMap(mark => {
    const style = stripEmojiFromStyle(mark.style);
    return style ? [{ ...mark, style }] : [];
  });
  return {
    ...caption,
    ...(words ? { words } : {}),
    untimedWordStyles: untimed?.length ? untimed : undefined,
  };
}

export function clearAllEmojis(captions: Caption[]): { captions: Caption[]; removed: number } {
  let removed = 0;
  const next = captions.map(caption => {
    const count = caption.words
      ? caption.words.filter(word => word.style?.emoji).length
      : (caption.untimedWordStyles?.filter(mark => mark.style.emoji).length ?? 0);
    removed += count;
    return count ? clearCaptionEmojis(caption) : caption;
  });
  return { captions: next, removed };
}

export function suggestBrollKeywords(caption: Pick<Caption, 'text'>): { keyword: string; label: string }[] {
  const tokens = new Set(tokenizeCaption(caption.text).map(stripPunctuation).filter(Boolean));
  const matches: { keyword: string; label: string }[] = [];
  for (const topic of BROLL_TOPICS) {
    if (topic.words.some(word => tokens.has(word))) {
      matches.push({ keyword: topic.keyword, label: topic.label });
    }
  }
  return matches;
}
