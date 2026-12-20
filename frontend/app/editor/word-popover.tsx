'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Italic, Layers, Minus, Plus, RotateCcw, Scissors, Search, Smile, Sparkles, Trash2, X } from 'lucide-react';
import { COMMON_EMOJIS, suggestEmojiForWord } from '../../../shared/caption-emoji';
import { type Caption, type CaptionWord, type WordEmphasis } from '../../../shared/editor';

type WordStyle = NonNullable<CaptionWord['style']>;

export function WordPopover({
  caption,
  wordIndex,
  wordText,
  wordStyle,
  emphasis,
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
  emphasis: WordEmphasis;
  onRenameWord: (nextText: string) => void;
  onEmphasis: (next: WordEmphasis) => void;
  onUpdateStyle: (patch: WordStyle | undefined) => void;
  onResetWord: () => void;
  onMask?:()=>void;
  onSplit:()=>void;
  onFind:()=>void;
  onDelete:()=>void;
  onMove:(direction:-1|1)=>void;
  canMovePrevious:boolean;
  canMoveNext:boolean;
  onTrack:()=>void;
  onClose: () => void;
  children?:ReactNode;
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
        <div><small>Selected word</small><h3>{wordText}</h3></div>
        <button type="button" aria-label="Clear word selection" onClick={onClose}><X size={14} /></button>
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
        <button type="button" aria-pressed={Boolean(wordStyle?.highlightColor)} title="Highlight this word during its timing"
          onClick={()=>onUpdateStyle({highlightColor:wordStyle?.highlightColor?undefined:'#67c7a0'})}>Highlight</button>
        <button
          type="button"
          aria-pressed={isSpotlight}
          onClick={() => {
            if (isSpotlight) onUpdateStyle({ spotlight:false,highlightColor: undefined, scale: undefined });
            else onUpdateStyle({ spotlight:true,highlightColor: '#67c7a0', scale: 1.25 });
          }}
        >
          <Sparkles size={13} /> Spotlight
        </button>
        {onMask && <button type="button" title="Put this word behind the subject" onClick={onMask}><Layers size={14}/> Mask word</button>}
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
      <fieldset className="word-inspector-actions">
        <legend>Caption and timeline</legend>
        <button type="button" disabled={wordIndex===0} title="Start a new caption at this word" onClick={onSplit}><Scissors size={14}/> Split here</button>
        <button type="button" disabled={!canMovePrevious} title="Move the first word to the previous caption" onClick={()=>onMove(-1)}><ArrowUp size={14}/> Previous line</button>
        <button type="button" disabled={!canMoveNext} title="Move the last word to the next caption" onClick={()=>onMove(1)}><ArrowDown size={14}/> Next line</button>
        <button type="button" title="Find this word in the transcript" onClick={onFind}><Search size={14}/> Search and replace</button>
        <button type="button" title="Show the word track at this time" onClick={onTrack}>Show on track</button>
        <button type="button" title="Delete just this word" onClick={onDelete}><Trash2 size={14}/> Delete word</button>
      </fieldset>
      {children}
    </section>
  );
}
