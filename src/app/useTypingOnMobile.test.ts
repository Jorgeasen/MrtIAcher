import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useTypingOnMobile } from './useTypingOnMobile';

let matches = true;
const listeners = new Set<() => void>();
const query = {
  get matches() {
    return matches;
  },
  addEventListener: vi.fn((_: string, fn: () => void) => listeners.add(fn)),
  removeEventListener: vi.fn((_: string, fn: () => void) => listeners.delete(fn)),
};

function setPhone(value: boolean) {
  matches = value;
  act(() => listeners.forEach((fn) => fn()));
}

function addField(tag: 'textarea' | 'input', type?: string): HTMLElement {
  const el = document.createElement(tag);
  if (type && el instanceof HTMLInputElement) el.type = type;
  document.body.append(el);
  return el;
}

beforeEach(() => {
  matches = true;
  listeners.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('stays true while the focus moves between two text fields, with no flicker', () => {
  const a = addField('textarea');
  const b = addField('input', 'text');
  const seen: boolean[] = [];
  const { result } = renderHook(() => {
    const typing = useTypingOnMobile();
    seen.push(typing);
    return typing;
  });
  act(() => a.focus());
  expect(result.current).toBe(true);
  seen.length = 0;
  act(() => b.focus());
  expect(result.current).toBe(true);
  expect(seen).not.toContain(false);
});

it('is false when the focus goes to the body or to a checkbox', () => {
  const a = addField('textarea');
  const box = addField('input', 'checkbox');
  const { result } = renderHook(() => useTypingOnMobile());
  act(() => a.focus());
  expect(result.current).toBe(true);
  act(() => a.blur());
  expect(result.current).toBe(false);
  act(() => box.focus());
  expect(result.current).toBe(false);
});

it('follows the media query when the screen crosses md', () => {
  const a = addField('textarea');
  const { result } = renderHook(() => useTypingOnMobile());
  act(() => a.focus());
  expect(result.current).toBe(true);
  setPhone(false);
  expect(result.current).toBe(false);
  setPhone(true);
  expect(result.current).toBe(true);
});

it('is false without matchMedia', () => {
  vi.stubGlobal('matchMedia', undefined);
  const a = addField('textarea');
  const { result } = renderHook(() => useTypingOnMobile());
  act(() => a.focus());
  expect(result.current).toBe(false);
});

it('removes its listeners on unmount', () => {
  const add = vi.spyOn(document, 'addEventListener');
  const remove = vi.spyOn(document, 'removeEventListener');
  const { unmount } = renderHook(() => useTypingOnMobile());
  unmount();
  for (const type of ['focusin', 'focusout']) {
    const added = add.mock.calls.find(([t]) => t === type)?.[1];
    expect(added).toBeDefined();
    expect(remove).toHaveBeenCalledWith(type, added);
  }
  expect(query.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  expect(listeners.size).toBe(0);
});

it('turns false when the focused field leaves the DOM without a focusout (WebKit)', async () => {
  const a = addField('textarea');
  const { result } = renderHook(() => useTypingOnMobile());
  act(() => a.focus());
  expect(result.current).toBe(true);
  // Swallow any focusout so only the DOM guard can notice.
  const swallow = (e: Event) => e.stopImmediatePropagation();
  window.addEventListener('focusout', swallow, true);
  try {
    act(() => a.remove());
    await waitFor(() => expect(result.current).toBe(false));
  } finally {
    window.removeEventListener('focusout', swallow, true);
  }
});
