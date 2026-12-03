import type { ReactNode } from 'react';
import { PageHeader, type HeaderSkill } from './PageHeader';

interface SkillFrameProps {
  title: string;
  /** The header's strip: a skill's colour, or cobalt for vocabulary and mock exams. */
  skill?: HeaderSkill | undefined;
  crumb?: string | undefined;
  chips?: string[] | undefined;
  subtitle?: ReactNode;
  children: ReactNode;
}

/**
 * A screen with a compact header (the page's only h1) and its content below, spaced. For task
 * and section screens, also while they load, fail or ask something first.
 */
export function SkillFrame({ title, skill, crumb, chips, subtitle, children }: SkillFrameProps) {
  return (
    <div>
      <PageHeader
        variant="compact"
        title={title}
        {...(skill ? { skill } : {})}
        {...(crumb ? { crumb } : {})}
        {...(chips ? { chips } : {})}
        {...(subtitle ? { subtitle } : {})}
      />
      <div className="space-y-4">{children}</div>
    </div>
  );
}
