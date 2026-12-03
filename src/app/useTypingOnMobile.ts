import { useEffect, useState } from 'react';

/** Below Tailwind's `md` breakpoint (48rem). */
export const MOBILE_QUERY = '(max-width: 47.99rem)';

// Inputs that open the on-screen keyboard; checkboxes, radios, ranges and buttons do not.
const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

function isTextField(el: EventTarget | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/** The focused text field, or null. */
function focusedField(): HTMLElement | null {
  const el = document.activeElement;
  return isTextField(el) && el.isConnected ? el : null;
}

function mobileQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(MOBILE_QUERY) : null;
}

/**
 * True while a text field has the focus on a phone-sized screen, when the on-screen keyboard is
 * likely open. The fixed bottom bar hides then so it does not cover the field.
 */
export function useTypingOnMobile(): boolean {
  const [field, setField] = useState<HTMLElement | null>(focusedField);
  const [mobile, setMobile] = useState(() => mobileQuery()?.matches ?? false);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => setField(isTextField(e.target) ? e.target : null);
    // relatedTarget is the element taking the focus next (null when the focus leaves), so moving
    // between two fields never flips the state.
    const onFocusOut = (e: FocusEvent) =>
      setField(isTextField(e.relatedTarget) ? e.relatedTarget : null);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    const query = mobileQuery();
    const onQuery = () => setMobile(query?.matches ?? false);
    query?.addEventListener('change', onQuery);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      query?.removeEventListener('change', onQuery);
    };
  }, []);

  // WebKit fires no focusout when the focused field leaves the DOM (e.g. a screen change while
  // typing): while a field is tracked, watch the DOM and re-check the focus.
  useEffect(() => {
    if (!field) return;
    const observer = new MutationObserver(() => {
      if (!field.isConnected) setField(focusedField());
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [field]);

  return field !== null && mobile;
}
