import type { ComponentType, SVGProps } from 'react';
import { IconHome, IconMock, IconPractice, IconProgress, IconWords } from '../ui/icons';

export interface NavItem {
  path: '/' | '/practice' | '/vocabulary' | '/mock' | '/progress';
  labelKey: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

/** The five destinations of the main navigation. Settings is reached through its own icon link. */
export const NAV_ITEMS: readonly NavItem[] = [
  { path: '/', labelKey: 'nav.home', icon: IconHome },
  { path: '/practice', labelKey: 'nav.practice', icon: IconPractice },
  { path: '/vocabulary', labelKey: 'nav.words', icon: IconWords },
  { path: '/mock', labelKey: 'nav.mockExam', icon: IconMock },
  { path: '/progress', labelKey: 'nav.progress', icon: IconProgress },
];
