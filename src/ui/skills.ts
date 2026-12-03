import type { Activity } from '../domain/types';

export interface SkillTheme {
  /** Light background, for cards and rows of the skill (text on it stays `ink`). */
  bg: string;
  /** Accent text colour (crumbs, icons): contrast >= 4.5:1 on white and on `bg`. */
  accent: string;
  /** Accent background, for the 6 px strip at the top of a task. */
  strip: string;
}

// Full class names, written out so Tailwind finds them in the source.
const THEMES: Record<Activity, SkillTheme> = {
  reading: {
    bg: 'bg-skill-reading',
    accent: 'text-skill-reading-accent',
    strip: 'bg-skill-reading-accent',
  },
  listening: {
    bg: 'bg-skill-listening',
    accent: 'text-skill-listening-accent',
    strip: 'bg-skill-listening-accent',
  },
  writing: {
    bg: 'bg-skill-writing',
    accent: 'text-skill-writing-accent',
    strip: 'bg-skill-writing-accent',
  },
  speaking: {
    bg: 'bg-skill-speaking',
    accent: 'text-skill-speaking-accent',
    strip: 'bg-skill-speaking-accent',
  },
  mediation: {
    bg: 'bg-skill-mediation',
    accent: 'text-skill-mediation-accent',
    strip: 'bg-skill-mediation-accent',
  },
};

/** Tailwind classes for a skill's colours. */
export function skillTheme(activity: Activity): SkillTheme {
  return THEMES[activity];
}
