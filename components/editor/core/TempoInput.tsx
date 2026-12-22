'use client';

import {
  useEffect,
  useState,
  type ComponentPropsWithoutRef,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import {
  getTempoInputCommit,
  normalizeTempoDraft,
  MAX_EDITOR_TEMPO,
  MIN_EDITOR_TEMPO,
} from '../lib/tempoInput';

interface TempoInputProps
  extends Omit<
    ComponentPropsWithoutRef<'input'>,
    'type' | 'min' | 'max' | 'step' | 'inputMode' | 'value' | 'onChange' | 'onBlur' | 'onKeyDown' | 'onFocus'
  > {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}

export function TempoInput({
  value,
  onValueChange,
  min = MIN_EDITOR_TEMPO,
  max = MAX_EDITOR_TEMPO,
  onFocus,
  ...props
}: TempoInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextDraft = event.currentTarget.value;
    setDraft(nextDraft);

    const nextValue = getTempoInputCommit(nextDraft, min, max);
    if (nextValue !== null && nextValue !== value) {
      onValueChange(nextValue);
    }
  };

  const handleBlur = () => {
    const nextValue = normalizeTempoDraft(draft, value, min, max);
    setDraft(String(nextValue));

    if (nextValue !== value) {
      onValueChange(nextValue);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    event.currentTarget.select();
    onFocus?.(event);
  };

  return (
    <input
      {...props}
      type="number"
      min={min}
      max={max}
      step={1}
      inputMode="numeric"
      value={draft}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );
}
