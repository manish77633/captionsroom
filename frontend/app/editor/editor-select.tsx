'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown } from 'lucide-react';
import { Children, isValidElement, useState, type ComponentProps, type ReactNode, type Ref } from 'react';

type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean; label?: string };
type Props = Omit<ComponentProps<'button'>, 'value' | 'defaultValue' | 'onChange' | 'ref'> & {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: { target: { value: string }; currentTarget: { value: string } }) => void;
  ref?: Ref<HTMLButtonElement>;
};

function readOptions(children: ReactNode, group?: string): (OptionProps & { key: string; group?: string })[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<OptionProps>(child)) return [];
    if (child.type === 'optgroup') return readOptions(child.props.children, child.props.label);
    if (child.type !== 'option') return [];
    return [{ ...child.props, key: String(child.props.value ?? child.props.children), group }];
  });
}

export function EditorSelect({ children, value, defaultValue, onChange, className, ...props }: Props) {
  const options = readOptions(children);
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? options[0]?.key ?? ''));
  const selected = String(value ?? internalValue);
  const [open, setOpen] = useState(false);
  const [heading, setHeading] = useState('');
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger {...props} type="button" className={['editor-select', className].filter(Boolean).join(' ')}
      onClick={event => {
        const label = event.currentTarget.closest('label');
        const labelText = Array.from(label?.childNodes ?? []).filter(node => node.nodeType === 3)
          .map(node => node.textContent).join(' ').trim();
        setHeading(props['aria-label'] || labelText || props.title || 'Choose an option');
      }}>
      <span>{options.find(option => option.key === selected)?.children ?? selected}</span><ChevronDown size={14} aria-hidden="true" />
    </Dialog.Trigger>
    <Dialog.Portal container={typeof document === 'undefined' ? undefined : document.fullscreenElement as HTMLElement | null}>
      <Dialog.Overlay className="overlay" />
      <Dialog.Content className="panel modal editor-select-dialog" aria-describedby={undefined}
        onOpenAutoFocus={event => {
          const current = (event.target as HTMLElement | null)?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:not(:disabled)');
          if (current) { event.preventDefault(); current.focus(); }
        }}>
        <header><Dialog.Title>{heading}</Dialog.Title><Dialog.Close type="button">Done</Dialog.Close></header>
        <div className="editor-select-options">
          {options.map((option, index) => <div key={option.key}>
            {option.group && option.group !== options[index - 1]?.group && <small>{option.group}</small>}
            <button type="button" disabled={option.disabled} aria-pressed={selected === option.key} onClick={() => {
              setInternalValue(option.key);
              const field = { value: option.key };
              onChange?.({ target: field, currentTarget: field });
              setOpen(false);
            }}><span>{option.children}</span>{selected === option.key && <Check size={15} aria-hidden="true" />}</button>
          </div>)}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
