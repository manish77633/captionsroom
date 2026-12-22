import { describe, expect, it } from 'vitest';
import { editorSchema, templates, type Caption } from '../../../../shared/editor.js';
import { templateIds } from '../../../../shared/templates/ids.js';
import { browserExportIssue } from './client.js';

const creator = { tier: 'web-creator' as const, clipSeconds: 300 };
const baseSettings = { resolution: '720' as const, quality: 'standard' as const, fps: '30' as const };

const baseCaption: Caption = {
  id: 'c1',
  start: 0,
  end: 2,
  text: 'Save paisa 🔥 now',
  timingSource: 'manual',
  words: [
    { text: 'Save', start: 0, end: 0.4, emphasis: 'strong' },
    { text: 'paisa', start: 0.4, end: 1.0, style: { color: '#ff3366', highlightColor: '#00ffcc', emoji: '💰', scale: 1.2, tilt: -4 } },
    { text: '🔥', start: 1.0, end: 1.4 },
    { text: 'now', start: 1.4, end: 2.0, style: { motionIn: 'pop', motionHold: 'pulse', position: { x: 0.5, y: 0.4 } } },
  ],
};

describe('browserExportIssue', () => {
  it('allows every built-in template, motion template, per-word style, emoji, and custom font', () => {
    for (const [name, style] of Object.entries(templates)) {
      const editor = editorSchema.parse({
        style,
        builtInTemplate: name,
        customFonts: [{ id: 'cf-brand1', family: 'Brand Sans', ext: 'ttf', assScale: 1.4 }],
        captions: [baseCaption],
      });
      expect(browserExportIssue(editor, baseSettings, creator), name).toBeUndefined();
    }
    for (const templateId of templateIds) {
      const editor = editorSchema.parse({
        style: { ...templates.Classic, templateId },
        captions: [baseCaption],
      });
      expect(browserExportIssue(editor, baseSettings, creator), templateId).toBeUndefined();
    }
  });

  it('allows image/video B-Roll when attached, clip transforms/audio/speed, and guards missing files or unmasked Head Accent', () => {
    const withImageBroll = editorSchema.parse({
      style: templates.Classic,
      video: {
        zoomX: 120, zoomY: 120, x: 5, y: -5, rotation: 90, flipX: true, flipY: false,
        left: 2, right: 2, top: 0, bottom: 0, softness: 2, rounded: 6, opacity: 90, volume: 65, muted: false,
      },
      captions: [{
        ...baseCaption,
        broll: { id: 'br1', name: 'chart.png', kind: 'image', mode: 'pip', start: 0, end: 2 },
      }],
    });
    expect(browserExportIssue(withImageBroll, { ...baseSettings, speed: 1.25, cleanAudio: true }, creator)).toMatch(/Re-attach/);
    const brollFiles = new Map([['br1', new File([new Uint8Array([1])], 'chart.png', { type: 'image/png' })]]);
    const rep = new File([new Uint8Array([1])], 'voice.wav', { type: 'audio/wav' });
    expect(browserExportIssue(withImageBroll, { ...baseSettings, speed: 1.25, cleanAudio: true }, creator, rep, { brollFiles })).toBeUndefined();

    const withVideoBroll = editorSchema.parse({
      style: templates.Classic,
      captions: [{
        ...baseCaption,
        broll: { id: 'br2', name: 'clip.mp4', kind: 'video', mode: 'cutaway', start: 0, end: 2 },
      }],
    });
    expect(browserExportIssue(withVideoBroll, baseSettings, creator)).toMatch(/Re-attach/);
    const vidFiles = new Map([['br2', new File([new Uint8Array([1])], 'clip.mp4', { type: 'video/mp4' })]]);
    expect(browserExportIssue(withVideoBroll, baseSettings, creator, undefined, { brollFiles: vidFiles })).toBeUndefined();

    const headAccent = editorSchema.parse({
      style: templates.Classic,
      captions: [{
        ...baseCaption,
        subjectAccent: { word: 0, manual: true, x: 0.5, y: 0.3, size: 10 },
      }],
    });
    expect(browserExportIssue(headAccent, baseSettings, creator)).toMatch(/subject mask/i);
    expect(browserExportIssue(headAccent, baseSettings, creator, undefined, {
      subjectMask: new Blob([new Uint8Array([1])], { type: 'video/mp4' }),
    })).toBeUndefined();
  });

  it('enforces 4K 60fps access for Creator and Studio only and blocks Free accounts', () => {
    const editor = editorSchema.parse({ style: templates.Classic, captions: [baseCaption] });
    const uhd60High = { resolution: '4k' as const, quality: 'high' as const, fps: '60' as const };
    const uhd60Max = { resolution: '4k' as const, quality: 'maximum' as const, fps: '60' as const };
    const free = { tier: 'free' as const, clipSeconds: 60 };
    const studio = { tier: 'web-studio' as const, clipSeconds: 900 };

    expect(browserExportIssue(editor, uhd60High, free)).toMatch(/Creator or Studio/i);
    expect(browserExportIssue(editor, uhd60High, creator)).toBeUndefined();
    expect(browserExportIssue(editor, uhd60Max, creator)).toMatch(/plan does not include/i);
    expect(browserExportIssue(editor, uhd60Max, studio)).toBeUndefined();
  });
});
