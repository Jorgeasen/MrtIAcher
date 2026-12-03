import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Card } from './Card';

it('is a bordered surface without a shadow by default', () => {
  render(<Card>Text</Card>);
  const card = screen.getByText('Text');
  expect(card).toHaveClass('bg-surface', 'border-line');
  expect(card.className).not.toContain('shadow');
});

it('has a soft shadow only when elevated, and can render another element', () => {
  render(
    <Card elevated as="section" aria-label="Today">
      Text
    </Card>,
  );
  const card = screen.getByRole('region', { name: 'Today' });
  expect(card).toHaveClass('shadow-card');
  expect(card).not.toHaveClass('border');
});
