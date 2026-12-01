export interface NavItem {
  path: string;
  labelKey: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { path: '/', labelKey: 'nav.home' },
  { path: '/reading', labelKey: 'nav.reading' },
  { path: '/listening', labelKey: 'nav.listening' },
  { path: '/writing', labelKey: 'nav.writing' },
  { path: '/speaking', labelKey: 'nav.speaking' },
  { path: '/mediation', labelKey: 'nav.mediation' },
  { path: '/vocabulary', labelKey: 'nav.vocabulary' },
  { path: '/mock-exam', labelKey: 'nav.mockExam' },
  { path: '/progress', labelKey: 'nav.progress' },
  { path: '/settings', labelKey: 'nav.settings' },
];
