import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { CopyPackage } from './CopyPackage';

const PACKAGE = 'You are an examiner...\nMRTIACHER-MARKS';

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

afterEach(() => {
  vi.restoreAllMocks();
});

it('copies the package and says so', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn(() => Promise.resolve());
  setClipboard({ writeText });
  render(<CopyPackage text={PACKAGE} />);
  await user.click(screen.getByRole('button', { name: 'Copy package' }));
  expect(writeText).toHaveBeenCalledWith(PACKAGE);
  expect(await screen.findByText(/Copied/)).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

it('shows the package to select by hand when the clipboard refuses', async () => {
  const user = userEvent.setup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setClipboard({ writeText: () => Promise.reject(new Error('denied')) });
  render(<CopyPackage text={PACKAGE} />);
  await user.click(screen.getByRole('button', { name: 'Copy package' }));
  const box = await screen.findByRole<HTMLTextAreaElement>('textbox', {
    name: 'Correction package',
  });
  expect(box).toHaveValue(PACKAGE);
  expect(box).toHaveAttribute('readonly');
  expect(screen.queryByText(/^Copied/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Select all' }));
  expect(box.selectionStart).toBe(0);
  expect(box.selectionEnd).toBe(PACKAGE.length);
});

it('also sets the selection range so iOS selects the text', async () => {
  const user = userEvent.setup();
  setClipboard(undefined);
  const spy = vi.spyOn(HTMLTextAreaElement.prototype, 'setSelectionRange');
  render(<CopyPackage text={PACKAGE} />);
  await user.click(screen.getByRole('button', { name: 'Copy package' }));
  await user.click(await screen.findByRole('button', { name: 'Select all' }));
  expect(spy).toHaveBeenCalledWith(0, PACKAGE.length);
});

it('shows the package to select by hand when there is no clipboard', async () => {
  const user = userEvent.setup();
  setClipboard(undefined);
  render(<CopyPackage text={PACKAGE} />);
  await user.click(screen.getByRole('button', { name: 'Copy package' }));
  expect(await screen.findByRole('textbox', { name: 'Correction package' })).toHaveValue(PACKAGE);
  expect(screen.getByRole('button', { name: 'Select all' })).toBeInTheDocument();
});

it('takes another label for the button and the fallback box', async () => {
  const user = userEvent.setup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setClipboard(undefined);
  render(<CopyPackage text={PACKAGE} label="Copy examiner pass" boxLabel="Examiner pass" />);
  await user.click(screen.getByRole('button', { name: 'Copy examiner pass' }));
  expect(await screen.findByRole('textbox', { name: 'Examiner pass' })).toHaveValue(PACKAGE);
});

it('is a primary button by default and secondary when asked', () => {
  const { unmount } = render(<CopyPackage text={PACKAGE} />);
  expect(screen.getByRole('button', { name: 'Copy package' })).toHaveClass('bg-saffron');
  unmount();
  render(<CopyPackage text={PACKAGE} variant="secondary" />);
  expect(screen.getByRole('button', { name: 'Copy package' })).not.toHaveClass('bg-saffron');
});
