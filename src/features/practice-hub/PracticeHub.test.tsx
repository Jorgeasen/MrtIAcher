import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderRoute } from '../../test/renderRoute';
import { PracticeHub } from './PracticeHub';

it('shows the Practice heading and a link with a description for each skill', () => {
  renderRoute({ path: '/practice', routes: { '/practice': <PracticeHub /> } });
  expect(screen.getByRole('heading', { level: 1, name: 'Practice' })).toBeInTheDocument();
  const expected: [string, string, string][] = [
    ['Reading', '/reading', 'Three parts with opinion and popular-science texts'],
    ['Listening', '/listening', 'Three parts with audio'],
    ['Writing', '/writing', 'Written production and mediation'],
    ['Speaking', '/speaking', 'Monologue and dialogue'],
    ['Mediation', '/mediation', 'Spoken mediation from an infographic'],
  ];
  for (const [name, href, description] of expected) {
    const link = screen.getByRole('link', { name: new RegExp(`^${name}`) });
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveTextContent(description);
  }
});
