import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Option } from '../../content/taskContent';

/** Native select over option ids. With `inline`, the label is only for assistive technology. */
export function OptionSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  inline,
  describe,
}: {
  label: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  inline?: boolean;
  /** Label the options `A — text` (native pickers on phones show the text); the control stays compact. */
  describe?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const select = (
    <select
      id={id}
      aria-label={inline ? label : undefined}
      className={`rounded border border-slate-300 bg-white px-2 py-1 ${describe ? 'w-24 max-w-full' : 'max-w-full'}`}
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{t('task.choose')}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {describe ? `${o.id} — ${o.text}` : o.id}
        </option>
      ))}
    </select>
  );
  if (inline) return select;
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {select}
    </div>
  );
}
