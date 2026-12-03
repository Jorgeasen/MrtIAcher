import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** A 24 × 24 line icon in `currentColor`. Decorative: the link or button around it is named. */
function Icon({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconHome(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9v11h5v-6h4v6h5V9" />
    </Icon>
  );
}

/** Practice: an open book. */
export function IconPractice(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6.5C10 5 7 4.5 3 5v13.5c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Z" />
      <path d="M12 6.5V20" />
    </Icon>
  );
}

/** Words: two stacked flashcards. */
export function IconWords(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="7" width="14" height="13" rx="2" />
      <path d="M7 4h12a2 2 0 0 1 2 2v11" />
      <path d="M7 12h6M7 15.5h4" />
    </Icon>
  );
}

/** Mock exam: a stopwatch. */
export function IconMock(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 13.5V10M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5" />
    </Icon>
  );
}

/** Progress: a bar chart. */
export function IconProgress(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20h16" />
      <rect x="5" y="12" width="3.5" height="8" rx="1" />
      <rect x="10.25" y="7" width="3.5" height="13" rx="1" />
      <rect x="15.5" y="4" width="3.5" height="16" rx="1" />
    </Icon>
  );
}

/** Settings: a gear. */
export function IconSettings(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M18.66 9.26L21.27 9.93L21.27 14.07L18.66 14.74L18.64 14.77L20.02 17.09L17.09 20.02L14.77 18.64L14.74 18.66L14.07 21.27L9.93 21.27L9.26 18.66L9.23 18.64L6.91 20.02L3.98 17.09L5.36 14.77L5.34 14.74L2.73 14.07L2.73 9.93L5.34 9.26L5.36 9.23L3.98 6.91L6.91 3.98L9.23 5.36L9.26 5.34L9.93 2.73L14.07 2.73L14.74 5.34L14.77 5.36L17.09 3.98L20.02 6.91L18.64 9.23Z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

/** Chevron pointing right: a row that opens another screen. */
export function IconChevronRight(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 5 7 7-7 7" />
    </Icon>
  );
}
