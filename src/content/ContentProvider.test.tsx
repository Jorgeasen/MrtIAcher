import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fixtureFiles } from '../test/fixtures/content';
import { createContentCatalog } from './contentCatalog';
import { ContentProvider, useContent } from './ContentProvider';

function Count() {
  const catalog = useContent();
  return <p>{catalog.listRefs('B1', 'reading').length} reading tasks</p>;
}

describe('ContentProvider', () => {
  it('provides the catalog to its children', () => {
    render(
      <ContentProvider catalog={createContentCatalog(fixtureFiles)}>
        <Count />
      </ContentProvider>,
    );
    expect(screen.getByText('3 reading tasks')).toBeInTheDocument();
  });

  it('throws without a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Count />)).toThrow(/ContentProvider/);
  });
});
