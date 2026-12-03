export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'md' | 'sm';

const BASE =
  'inline-flex items-center justify-center gap-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'rounded-xl bg-saffron text-ink font-extrabold not-disabled:hover:brightness-95',
  secondary:
    'rounded-xl bg-surface text-ink font-semibold border border-line not-disabled:hover:border-cobalt disabled:bg-canvas',
  quiet: 'rounded text-cobalt font-semibold underline-offset-2 not-disabled:hover:underline',
  // Only for confirming a destructive action (discard, delete, abandon).
  danger: 'rounded-xl bg-danger text-white font-semibold not-disabled:hover:brightness-110',
};

// The quiet variant is a link-like text button: no padding, only the touch height.
const SIZES: Record<ButtonVariant, Record<ButtonSize, string>> = {
  primary: { md: 'min-h-11 px-5 py-2.5 text-base', sm: 'min-h-9 px-3 py-1.5 text-sm' },
  secondary: { md: 'min-h-11 px-5 py-2.5 text-base', sm: 'min-h-9 px-3 py-1.5 text-sm' },
  quiet: { md: 'min-h-11 text-base', sm: 'min-h-9 text-sm' },
  danger: { md: 'min-h-11 px-5 py-2.5 text-base', sm: 'min-h-9 px-3 py-1.5 text-sm' },
};

/** Classes for a button, or for a link that looks like one. */
export function buttonClass(variant: ButtonVariant, size: ButtonSize = 'md'): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[variant][size]}`;
}
