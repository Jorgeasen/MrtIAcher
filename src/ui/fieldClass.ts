/**
 * Classes for a text field's look without padding, for fields that set their own (a textarea).
 * The border is `ink` at 50 % (3:1 on white, the minimum for a control's edge); focus uses the
 * global cobalt ring.
 */
export const FIELD_BASE_CLASS =
  'rounded-lg border border-ink/50 bg-surface text-ink disabled:cursor-not-allowed disabled:opacity-60';

/** Classes for a text field or a select. */
export const FIELD_CLASS = `${FIELD_BASE_CLASS} px-2 py-1`;
