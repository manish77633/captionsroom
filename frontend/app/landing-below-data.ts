import { templates, type Caption, type Style } from '../../shared/editor';

export const SAMPLE_VIDEO_SRC = '/videos/finance-0.mp4';
export const SAMPLE_POSTER_SRC = '/videos/finance-0.webp';
export const SAMPLE_WAVEFORM_SRC = '/videos/finance-waveform.png';
export const RECURRING_CAPTION_TEXT = 'Apna ghar kharidne ka dream.';

export const recurringCaption: Caption = {
  id: 'landing-recurring-cue',
  start: 0,
  end: 3.2,
  text: RECURRING_CAPTION_TEXT,
  timingSource: 'manual',
  words: [
    { text: 'Apna', start: 0, end: 0.62 },
    { text: 'ghar', start: 0.62, end: 1.24 },
    { text: 'kharidne', start: 1.24, end: 1.98 },
    { text: 'ka', start: 1.98, end: 2.44 },
    { text: 'dream.', start: 2.44, end: 3.2 },
  ],
};

export interface TemplateShowcaseItem {
  id: string;
  label: string;
  templateKey: keyof typeof templates;
  description: string;
  stillTime: number;
  style: Style;
}

export const TEMPLATE_SHOWCASE: TemplateShowcaseItem[] = [
  {
    id: 'editorial-word-rise',
    label: 'Editorial Word Rise',
    templateKey: 'Editorial Word Rise',
    description: 'Staggered rise on a single editorial caption line.',
    stillTime: 1.55,
    style: { ...templates['Editorial Word Rise'], y: 0.72 },
  },
  {
    id: 'rising-words-2-lines',
    label: 'Rising Words, 2 lines',
    templateKey: 'Rising Words, 2 lines',
    description: 'Two anchored rows that lift in cleanly word by word.',
    stillTime: 1.65,
    style: { ...templates['Rising Words, 2 lines'], y: 0.72 },
  },
  {
    id: 'liquid-glass',
    label: 'Liquid Glass',
    templateKey: 'Liquid Glass',
    description: 'Frosted pill with progressive word light-up.',
    stillTime: 1.55,
    style: { ...templates['Liquid Glass'], y: 0.8 },
  },
  {
    id: 'jade-spotlight',
    label: 'Jade Spotlight',
    templateKey: 'Jade spotlight',
    description: 'Mint spotlight accent tracking each spoken word.',
    stillTime: 1.55,
    style: { ...templates['Jade spotlight'], size: 5.4, y: 0.78 },
  },
];

export interface WorkflowStepItem {
  id: 'find' | 'refine' | 'export';
  number: string;
  label: string;
  summary: string;
}

export const WORKFLOW_STEPS: WorkflowStepItem[] = [
  {
    id: 'find',
    number: '01',
    label: 'Find the moment',
    summary: 'Mark the strongest 10–18s stretch directly on the source waveform.',
  },
  {
    id: 'refine',
    number: '02',
    label: 'Refine the captions',
    summary: 'Open the trimmed clip at 00:00 with synced words and live style controls.',
  },
  {
    id: 'export',
    number: '03',
    label: 'Export the reel',
    summary: 'Download a frame-accurate captioned MP4 or subtitle files.',
  },
];

export interface DeliveryFormatOption {
  id: 'mp4' | 'srt' | 'vtt' | 'ass';
  label: string;
  ext: string;
  meta: string;
  detail: string;
  actionLabel: string;
  href: string;
}

export const DELIVERY_FORMATS: DeliveryFormatOption[] = [
  {
    id: 'mp4',
    label: 'Captioned MP4',
    ext: '.mp4',
    meta: 'H.264 · AAC · Preview parity',
    detail: 'Burned-in captions rendered in the browser matching your selected template and timing.',
    actionLabel: 'Open export in editor',
    href: '/preview',
  },
  {
    id: 'srt',
    label: 'SRT',
    ext: '.srt',
    meta: 'SubRip · Universal timeline',
    detail: 'Clean timestamped subtitle file ready for Premiere Pro, Resolve, CapCut, or YouTube.',
    actionLabel: 'Export SRT in sample editor',
    href: '/preview',
  },
  {
    id: 'vtt',
    label: 'WebVTT',
    ext: '.vtt',
    meta: 'Web video · HTML5 tracks',
    detail: 'Standard browser caption track for web players, courses, and documentation videos.',
    actionLabel: 'Export WebVTT in sample editor',
    href: '/preview',
  },
  {
    id: 'ass',
    label: 'ASS',
    ext: '.ass',
    meta: 'Advanced SubStation · Styled',
    detail: 'Preserves font, color, alignment, and karaoke word timing for FFmpeg or desktop pipelines.',
    actionLabel: 'Export ASS in sample editor',
    href: '/preview',
  },
];

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export const LANDING_FAQ: FaqEntry[] = [
  {
    id: 'no-account',
    question: 'Can I try without an account?',
    answer:
      'Yes. Open the sample editor or Clipper right in your browser with no sign-up required. You can edit captions, test templates, trim local clips, and export subtitle files immediately.',
  },
  {
    id: 'video-files',
    question: 'What video files can I use in Clipper?',
    answer: 'Choose an MP4, MOV, or WebM file from your device. You can preview and trim it in your browser before exporting.',
  },
  {
    id: 'no-transcript',
    question: 'What if a transcript is unavailable?',
    answer:
      'Clipper can suggest ranges using audio activity. You can also drag the trim handles or enter exact start and end times in the timeline.',
  },
  {
    id: 'what-export',
    question: 'What can I export?',
    answer:
      'Export captioned MP4 videos with preview-matching templates directly in the browser (according to your account plan limits) plus standard SRT, WebVTT, and styled ASS subtitle files.',
  },
];
