import type { HTMLAttributes } from 'react';

/** A small label: task type, number of questions, level… */
export function Chip({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  const base =
    'inline-flex items-center rounded-full bg-line px-2.5 py-0.5 text-xs font-semibold text-ink';
  return <span className={className ? `${base} ${className}` : base} {...props} />;
}
