import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from './Button';
import { buttonClass } from './buttonClass';

it('styles the primary button saffron with ink text', () => {
  const classes = buttonClass('primary').split(' ');
  expect(classes).toContain('bg-saffron');
  expect(classes).toContain('text-ink');
  expect(classes).toContain('font-extrabold');
});

it('styles the secondary button as a bordered surface and the quiet one as a link', () => {
  expect(buttonClass('secondary').split(' ')).toEqual(
    expect.arrayContaining(['bg-surface', 'border', 'border-line']),
  );
  expect(buttonClass('quiet').split(' ')).toContain('text-cobalt');
  expect(buttonClass('quiet')).not.toContain('bg-saffron');
});

it('has a smaller size and defaults to the medium one', () => {
  expect(buttonClass('primary', 'sm')).not.toBe(buttonClass('primary', 'md'));
  expect(buttonClass('primary')).toBe(buttonClass('primary', 'md'));
});

it('renders a non-submitting button that forwards its props', async () => {
  const onClick = vi.fn();
  render(
    <Button variant="secondary" size="sm" onClick={onClick} className="w-full">
      Check
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Check' });
  expect(button).toHaveAttribute('type', 'button');
  expect(button).toHaveClass('bg-surface', 'w-full');
  await userEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('applies hover styles only when the button is not disabled', () => {
  for (const variant of ['primary', 'secondary', 'quiet'] as const) {
    const classes = buttonClass(variant).split(' ');
    const hovers = classes.filter((c) => c.includes('hover:'));
    expect(hovers.length).toBeGreaterThan(0);
    for (const c of hovers) expect(c.startsWith('not-disabled:hover:')).toBe(true);
  }
});

it('styles the danger button with white text on the danger tone', () => {
  expect(buttonClass('danger').split(' ')).toEqual(
    expect.arrayContaining(['bg-danger', 'text-white']),
  );
});
