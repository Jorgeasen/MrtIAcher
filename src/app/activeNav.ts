import type { NavItem } from './routes';

const PRACTICE_ROOTS = [
  '/practice',
  '/reading',
  '/listening',
  '/writing',
  '/speaking',
  '/mediation',
];

const under = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/** The destination to mark as current for a route; '' when none applies (Settings). */
export function activeNav(pathname: string): NavItem['path'] | '' {
  if (PRACTICE_ROOTS.some((root) => under(pathname, root))) return '/practice';
  if (under(pathname, '/mock')) return '/mock';
  if (under(pathname, '/vocabulary')) return '/vocabulary';
  if (under(pathname, '/progress')) return '/progress';
  if (under(pathname, '/settings')) return '';
  return '/';
}
