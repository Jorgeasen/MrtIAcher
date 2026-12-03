import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { initI18n } from '../i18n';
import { MarkBar } from './MarkBar';

it('labels the mark and the pass mark', () => {
  render(<MarkBar mark={6.2} min={5} />);
  expect(screen.getByRole('img', { name: '6.2 out of 10, pass mark 5' })).toBeInTheDocument();
});

it('labels the mark in Spanish', async () => {
  await initI18n('es');
  render(<MarkBar mark={6.2} min={5} />);
  expect(screen.getByRole('img', { name: '6,2 de 10, aprobado en 5' })).toBeInTheDocument();
});

it('shows a pending mark', () => {
  render(<MarkBar mark="pending" min={5} />);
  expect(screen.getByText('pending')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Mark pending, pass mark 5' })).toBeInTheDocument();
});

it('says when there is no mark yet', () => {
  render(<MarkBar mark={null} min={5} />);
  expect(screen.getByRole('img', { name: 'No mark yet, pass mark 5' })).toBeInTheDocument();
});

it('fills the bar to the mark, within 0 to 10, and places the pass mark', () => {
  const { container, rerender } = render(<MarkBar mark={6.2} min={5} />);
  const part = (name: string) => container.querySelector<HTMLElement>(`[data-part="${name}"]`);
  expect(part('fill')?.style.width).toBe('62%');
  expect(part('min')?.style.left).toBe('50%');
  rerender(<MarkBar mark={4.01} min={6.5} />);
  expect(part('fill')?.style.width).toBe('40.1%');
  expect(part('min')?.style.left).toBe('65%');
  rerender(<MarkBar mark={12} min={5} />);
  expect(part('fill')?.style.width).toBe('100%');
  rerender(<MarkBar mark="pending" min={5} />);
  expect(part('fill')).toBeNull();
});

it('can leave the pending word to the text next to it', () => {
  render(<MarkBar mark="pending" min={5} hidePendingText />);
  expect(screen.queryByText('pending')).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Mark pending, pass mark 5' })).toBeInTheDocument();
});
