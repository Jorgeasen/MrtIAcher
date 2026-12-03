import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  /** A raised card (texts, «Para hoy»): soft cobalt shadow instead of a border. */
  elevated?: boolean;
  as?: 'div' | 'section' | 'article' | 'li';
}

/** A white content card. Flat cards have a soft border; only elevated ones get a shadow. */
export function Card({ elevated = false, as: Tag = 'div', className, ...props }: CardProps) {
  const base = elevated
    ? 'rounded-2xl bg-surface p-4 shadow-card'
    : 'rounded-xl bg-surface p-4 border border-line';
  return <Tag className={className ? `${base} ${className}` : base} {...props} />;
}
