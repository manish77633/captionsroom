'use client';
import { EditorSelect } from './editor-select';

import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, CopyCheck, Highlighter, Italic, Layers, Minus, Palette,
  Plus, RotateCcw, Scissors, Search, Smile, Sparkles, Square, Trash2, Type, Underline, X,
} from 'lucide-react';
import { COMMON_EMOJIS, suggestEmojiForWord } from '../../../shared/caption-emoji';
import { fonts, type Caption, type CaptionWord, type CustomFontMeta, type Style, type WordEmphasis } from '../../../shared/editor';

type WordStyle = NonNullable<CaptionWord['style']>;

export function WordPopover({
  caption,
  wordIndex,
  wordText,
  wordStyle,
  captionColor,
  emphasis,
  isHeroWord,
  onToggleHeroWord,
  scope = 'word',
  emphasizedCount = 0,
  customFonts = [],
  applyNotice,
  onScopeChange,
  onApplyToAllEmphasized,
  onRenameWord,
  onEmphasis,
  onUpdateStyle,
  onResetWord,
  onMask,
  onSplit,
  onFind,
  onDelete,
  onMove,
  canMovePrevious,
  canMoveNext,
  onTrack,
  onClose,
  children,
}: {
  caption: Caption;
  wordIndex: number;
  wordText: string;
  wordStyle?: WordStyle;
  captionColor: string;
  emphasis: WordEmphasis;
  isHeroWord?: boolean;
  onToggleHeroWord?: () => void;
  scope?: 'word' | 'emphasized';
  emphasizedCount?: number;
  customFonts?: CustomFontMeta[];
  applyNotice?: string;
  onScopeChange?: (scope: 'word' | 'emphasized') => void;
  onApplyToAllEmphasized?: () => void;
  onRenameWord: (nextText: string) => void;
  onEmphasis: (next: WordEmphasis) => void;
  onUpdateStyle: (patch: WordStyle | undefined) => void;
  onResetWord: () => void;
  onMask?: () => void;
  onSplit: () => void;
  onFind: () => void;
  onDelete: () => void;
  onMove: (direction: -1 | 1) => void;
  canMovePrevious: boolean;
  canMoveNext: boolean;
  onTrack: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState(wordText);
  const [emojiOpen, setEmojiOpen] = useState(false);

  useEffect(() => {
    setDraft(wordText);
  }, [wordText, caption.id, wordIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const suggested = suggestEmojiForWord(wordText);
  const currentEmoji = wordStyle?.emoji;
  const currentScale = wordStyle?.scale ?? 1;
  const isSpotlight = Boolean(wordStyle?.spotlight ?? (wordStyle?.highlightColor || currentScale >= 1.18));

  const submitWord = () => {
    const cleaned = draft.trim().replace(/\s+/g, '');
    if (cleaned && cleaned !== wordText) onRenameWord(cleaned);
  };

  return (
    <section
      className="word-inspector-dock"
      aria-label={`Quick edit word ${wordText}`}
    >
      <div className="word-popover-head">
        <div>
          <small>{scope === 'emphasized' ? `All emphasized (${emphasizedCount})` : 'Selected word'}</small>
          <h3>{wordText}</h3>
        </div>
        <button type="button" aria-label="Clear word selection" onClick={onClose}><X size={14} /></button>
      </div>

      {onScopeChange && (
        <div className="word-scope-bar">
          <div className="text-segment word-scope-segment" role="group" aria-label="Apply word effects to">
            <button
              type="button"
              aria-pressed={scope === 'word'}
              title="Edit only this specific word"
              onClick={() => onScopeChange('word')}
            >
              <Type size={13} /> This word
            </button>
            <button
              type="button"
              aria-pressed={scope === 'emphasized'}
              title="Edit all emphasized words together"
              onClick={() => onScopeChange('emphasized')}
            >
              <Sparkles size={13} /> All emphasized{emphasizedCount ? ` (${emphasizedCount})` : ''}
            </button>
          </div>
          {onApplyToAllEmphasized && (
            <button
              type="button"
              className="word-apply-all-btn"
              title="Copy this word's color, font, box, size & motion to all emphasized words"
              onClick={onApplyToAllEmphasized}
            >
              <CopyCheck size={13} /> Apply to all emphasized{emphasizedCount ? ` (${emphasizedCount})` : ''}
            </button>
          )}
          {applyNotice && <p className="hint word-apply-notice" role="status">{applyNotice}</p>}
        </div>
      )}

      <form
        className="word-popover-rename"
        onSubmit={event => {
          event.preventDefault();
          submitWord();
        }}
      >
        <input
          aria-label="Word text"
          value={draft}
          maxLength={120}
          onChange={event => setDraft(event.currentTarget.value)}
          onBlur={submitWord}
        />
        <button type="submit" className="accent">Save</button>
      </form>

      <div className="word-popover-row" role="group" aria-label="Word emphasis">
        {(['none', 'soft', 'strong'] as const).map(level => (
          <button
            key={level}
            type="button"
            aria-pressed={emphasis === level}
            onClick={() => onEmphasis(level)}
          >
            {level === 'none' ? 'Normal' : level === 'soft' ? 'Emphasize' : 'Strong'}
          </button>
        ))}
      </div>

      <div className="word-popover-row">
        {onToggleHeroWord && (
          <button
            type="button"
            aria-pressed={Boolean(isHeroWord)}
            title={isHeroWord ? 'Clear Hero Stack hero word for this cue' : 'Set as Hero Stack hero word for this cue'}
            onClick={onToggleHeroWord}
          >
            <Sparkles size={13} /> {isHeroWord ? 'Hero ✓' : 'Make Hero'}
          </button>
        )}
        <button
          type="button"
          aria-pressed={Boolean(wordStyle?.highlightColor)}
          title="Highlight color during speech"
          onClick={() => onUpdateStyle({ highlightColor: wordStyle?.highlightColor ? undefined : captionColor })}
        >
          <Highlighter size={13} /> Highlight
        </button>
        <button
          type="button"
          aria-pressed={isSpotlight}
          title="Spotlight scale"
          onClick={() => {
            if (isSpotlight) onUpdateStyle({ spotlight: false, scale: undefined });
            else onUpdateStyle({ spotlight: true, scale: 1.25 });
          }}
        >
          <Sparkles size={13} /> Spotlight
        </button>
        {onMask && (
          <button type="button" title="Put this word behind the subject" onClick={onMask}>
            <Layers size={13} /> Mask
          </button>
        )}
        <button
          type="button"
          aria-pressed={Boolean(wordStyle?.italic)}
          onClick={() => onUpdateStyle({ italic: !wordStyle?.italic })}
          title="Italic"
          aria-label="Toggle word italic"
        >
          <Italic size={13} />
        </button>
        <button
          type="button"
          aria-pressed={Boolean(wordStyle?.underline)}
          onClick={() => onUpdateStyle({ underline: !wordStyle?.underline })}
          title="Underline"
          aria-label="Toggle word underline"
        >
          <Underline size={13} />
        </button>
        <button
          type="button"
          aria-label="Decrease word size"
          title="Decrease size"
          onClick={() => onUpdateStyle({ scale: Math.max(0.5, Number((currentScale - 0.1).toFixed(2))) })}
        >
          <Minus size={13} />
        </button>
        <span className="word-scale-readout" title="Word size scale">{Math.round(currentScale * 100)}%</span>
        <button
          type="button"
          aria-label="Increase word size"
          title="Increase size"
          onClick={() => onUpdateStyle({ scale: Math.min(2, Number((currentScale + 0.1).toFixed(2))) })}
        >
          <Plus size={13} />
        </button>
      </div>

      <div className="word-popover-row word-popover-swatches">
        <label className="word-popover-color" title="Word text color">
          <Palette size={13} aria-hidden="true" />
          <span>Color</span>
          <input
            type="color"
            aria-label="Word color"
            value={wordStyle?.color ?? captionColor}
            onInput={event => onUpdateStyle({ color: event.currentTarget.value })}
          />
        </label>
        {wordStyle?.color && (
          <button type="button" className="word-chip-clear" aria-label="Clear word color" title="Clear color"
            onClick={() => onUpdateStyle({ color: undefined })}><X size={11} /></button>
        )}
        <label className="word-popover-color" title="Word background box color">
          <Square size={13} aria-hidden="true" />
          <span>Box</span>
          <input
            type="color"
            aria-label="Word box color"
            value={wordStyle?.background ?? '#1e293b'}
            onChange={event => onUpdateStyle({ background: event.currentTarget.value })}
          />
        </label>
        {wordStyle?.background && (
          <button type="button" className="word-chip-clear" aria-label="Clear word box" title="Remove word box"
            onClick={() => onUpdateStyle({ background: undefined })}><X size={11} /></button>
        )}
        <EditorSelect
          className="word-font-select"
          aria-label="Word font"
          title="Word font family"
          value={wordStyle?.font ?? ''}
          onChange={event => onUpdateStyle({ font: (event.currentTarget.value || undefined) as Style['font'] | undefined })}
        >
          <option value="">Font: Auto</option>
          {fonts.map(font => <option key={font} value={font}>{font}</option>)}
          {customFonts.map(font => <option key={font.id} value={font.family}>{font.family}</option>)}
        </EditorSelect>
      </div>

      <div className="word-popover-row">
        {currentEmoji ? (
          <button type="button" onClick={() => onUpdateStyle({ emoji: undefined })} aria-label="Remove word emoji">
            {currentEmoji} Remove
          </button>
        ) : suggested ? (
          <button type="button" onClick={() => onUpdateStyle({ emoji: suggested })} aria-label="Add suggested emoji">
            {suggested} Add
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={emojiOpen}
          onClick={() => setEmojiOpen(open => !open)}
          aria-label="Pick emoji"
          title="Emoji"
        >
          <Smile size={13} />
        </button>
        <button
          type="button"
          onClick={onResetWord}
          title={scope === 'emphasized' ? 'Reset all emphasized word styles' : 'Reset this word'}
          aria-label={scope === 'emphasized' ? 'Reset all emphasized word styles' : 'Reset word'}
        >
          <RotateCcw size={13} /> {scope === 'emphasized' ? 'Reset all' : 'Reset'}
        </button>
      </div>

      {emojiOpen && (
        <div className="word-popover-emojis" role="group" aria-label="Emoji picker">
          {COMMON_EMOJIS.map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={currentEmoji === item}
              onClick={() => {
                onUpdateStyle({ emoji: currentEmoji === item ? undefined : item });
                setEmojiOpen(false);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      )}

      <fieldset className="word-inspector-actions">
        <legend>Caption and timeline</legend>
        <button type="button" disabled={wordIndex === 0} title="Start a new caption at this word" onClick={onSplit}><Scissors size={14} /> Split here</button>
        <button type="button" disabled={!canMovePrevious} title="Move the first word to the previous caption" onClick={() => onMove(-1)}><ArrowUp size={14} /> Previous line</button>
        <button type="button" disabled={!canMoveNext} title="Move the last word to the next caption" onClick={() => onMove(1)}><ArrowDown size={14} /> Next line</button>
        <button type="button" title="Find this word in the transcript" onClick={onFind}><Search size={14} /> Search and replace</button>
        <button type="button" title="Show the word track at this time" onClick={onTrack}>Show on track</button>
        <button type="button" title="Delete just this word" onClick={onDelete}><Trash2 size={14} /> Delete word</button>
      </fieldset>
      {children}
    </section>
  );
}
