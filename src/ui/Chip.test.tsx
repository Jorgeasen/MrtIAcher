import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Chip } from './Chip';

it('renders its content as a small rounded label', () => {
  render(<Chip className="extra">B2</Chip>);
  expect(screen.getByText('B2')).toHaveClass('rounded-full', 'extra');
});
