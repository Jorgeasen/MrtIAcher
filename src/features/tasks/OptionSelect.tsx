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
}: {
  label: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const select = (
    <select
      id={id}
      aria-label={inline ? label : undefined}
      className="max-w-full rounded border border-slate-300 bg-white px-2 py-1"
      value={value ?? ''}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{t('task.choose')}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.id}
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
