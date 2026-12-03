import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  IconChevronRight,
  IconHome,
  IconMock,
  IconPractice,
  IconProgress,
  IconSettings,
  IconWords,
} from './icons';

it('renders decorative inline SVG icons that take extra props', () => {
  for (const Icon of [
    IconHome,
    IconPractice,
    IconWords,
    IconMock,
    IconProgress,
    IconSettings,
    IconChevronRight,
  ]) {
    const { container, unmount } = render(<Icon className="h-5 w-5" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('class', 'h-5 w-5');
    expect(svg?.querySelector('path, circle, rect')).not.toBeNull();
    unmount();
  }
});
