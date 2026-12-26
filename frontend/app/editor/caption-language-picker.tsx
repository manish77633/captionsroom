'use client';
import { useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { transcriptionLanguageOptions } from '../../../shared/transcription-languages';

type Option = { code: string; label: string };

export function CaptionLanguagePicker({ label, value, primary, onChange }: {
  label: string; value: string; primary: Option[]; onChange: (value: string) => void;
}) {
  const picker = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const more = transcriptionLanguageOptions.filter(option => !primary.some(item => item.code === option.code));
  const current = [...primary, ...more].find(option => option.code === value);
  const matches = (option: Option) => option.label.toLowerCase().includes(query.trim().toLowerCase());

  function options(items: readonly Option[]) {
    return items.filter(matches).map(option => <button key={option.code} type="button"
      aria-pressed={option.code === value} onClick={() => {
        onChange(option.code);
        if (picker.current) picker.current.open = false;
        trigger.current?.focus();
        setQuery('');
      }}><span>{option.label}</span>{option.code === value && <Check size={15} />}</button>);
  }

  return <details ref={picker} className="caption-language-picker" onToggle={event => {
    if (!event.currentTarget.open) setQuery('');
  }}>
    <summary ref={trigger}><span><small>{label}</small>{current?.label ?? value}</span><ChevronDown size={16} /></summary>
    <div className="caption-language-menu" role="group" aria-label={label}>
      <input type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search languages" value={query}
        onChange={event => setQuery(event.currentTarget.value)} />
      <div className="caption-language-results">
        {options(primary)}
        {more.some(matches) && <><small>More languages</small>{options(more)}</>}
        {!primary.some(matches) && !more.some(matches) && <small>No matching languages</small>}
      </div>
    </div>
  </details>;
}
