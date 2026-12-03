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

function isTextField(el: EventTarget | null): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

function mobileQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(MOBILE_QUERY) : null;
}

/**
 * True while a text field has the focus on a phone-sized screen, when the on-screen keyboard is
 * likely open. The fixed bottom bar hides then so it does not cover the field.
 */
export function useTypingOnMobile(): boolean {
  const [typing, setTyping] = useState(() => isTextField(document.activeElement));
  const [mobile, setMobile] = useState(() => mobileQuery()?.matches ?? false);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => setTyping(isTextField(e.target));
    // relatedTarget is the element taking the focus next, or null when the focus leaves.
    const onFocusOut = (e: FocusEvent) => setTyping(isTextField(e.relatedTarget));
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

  return typing && mobile;
}
