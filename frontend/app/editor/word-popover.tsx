'use client';

import { useEffect, useState } from 'react';
import { Italic, Minus, Plus, RotateCcw, Smile, Sparkles, X } from 'lucide-react';
import { COMMON_EMOJIS, suggestEmojiForWord } from '../../../shared/caption-emoji';
import { type Caption, type CaptionWord, type WordEmphasis } from '../../../shared/editor';

type WordStyle = NonNullable<CaptionWord['style']>;

export function WordPopover({
  caption,
  wordIndex,
  wordText,
  wordStyle,
  emphasis,
  anchor,
  stageWidth,
  stageHeight,
  onRenameWord,
  onEmphasis,
  onUpdateStyle,
  onResetWord,
  onClose,
}: {
  caption: Caption;
  wordIndex: number;
  wordText: string;
  wordStyle?: WordStyle;
  emphasis: WordEmphasis;
  anchor: { x: number; y: number };
  stageWidth: number;
  stageHeight: number;
  onRenameWord: (nextText: string) => void;
  onEmphasis: (next: WordEmphasis) => void;
  onUpdateStyle: (patch: WordStyle | undefined) => void;
  onResetWord: () => void;
  onClose: () => void;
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
  const isSpotlight = Boolean(wordStyle?.highlightColor || currentScale >= 1.18);

  const left = Math.max(12, Math.min(Math.max(12, stageWidth - 268), anchor.x - 130));
  const top = anchor.y > 190 ? anchor.y - 178 : Math.min(Math.max(12, stageHeight - 200), anchor.y + 28);

  const submitWord = () => {
    const cleaned = draft.trim().replace(/\s+/g, '');
    if (cleaned && cleaned !== wordText) onRenameWord(cleaned);
  };

  return (
    <div
      className="word-popover"
      role="dialog"
      aria-label={`Quick edit word ${wordText}`}
      style={{ left, top }}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => event.stopPropagation()}
    >
      <div className="word-popover-head">
        <span className="word-popover-label">Edit word</span>
        <button type="button" aria-label="Close word menu" onClick={onClose}><X size={14} /></button>
      </div>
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
        <button
          type="button"
          aria-pressed={isSpotlight}
          onClick={() => {
            if (isSpotlight) onUpdateStyle({ highlightColor: undefined, scale: undefined });
            else onUpdateStyle({ highlightColor: '#dcfa7b', scale: 1.25 });
          }}
        >
          <Sparkles size={13} /> Spotlight
        </button>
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
          aria-label="Decrease word size"
          onClick={() => onUpdateStyle({ scale: Math.max(0.5, Number((currentScale - 0.1).toFixed(2))) })}
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          aria-label="Increase word size"
          onClick={() => onUpdateStyle({ scale: Math.min(2, Number((currentScale + 0.1).toFixed(2))) })}
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="word-popover-row">
        <label className="word-popover-color" title="Word color">
          <span>Color</span>
          <input
            type="color"
            aria-label="Word color"
            value={wordStyle?.color ?? '#ffffff'}
            onChange={event => onUpdateStyle({ color: event.currentTarget.value })}
          />
        </label>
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
        >
          <Smile size={13} />
        </button>
        <button type="button" onClick={onResetWord} title="Reset word" aria-label="Reset word">
          <RotateCcw size={13} />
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
    </div>
  );
}
