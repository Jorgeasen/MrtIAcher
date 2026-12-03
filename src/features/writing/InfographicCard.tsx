import { useTranslation } from 'react-i18next';
import type { WritingCoproductionContent } from '../../content/writingContent';
import { Card } from '../../ui/Card';

/**
 * The infographic of a mediation task: a card with the mediation strip on top, or (`embedded`)
 * plain content inside another card that already has the strip.
 */
export function InfographicCard({
  infographic,
  embedded = false,
}: {
  infographic: WritingCoproductionContent['infographic'];
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const body = (
    <>
      <h3 className="text-base font-extrabold">{infographic.title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {infographic.sections.map((section) => (
          <section key={section.heading} className="rounded-lg bg-skill-mediation/40 p-3">
            <h4 className="font-semibold">{section.heading}</h4>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {section.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-ink/75">
        {t('writing.infographicSource', { source: infographic.source })}
      </p>
    </>
  );
  if (embedded) return <div className="min-w-0 space-y-3 break-words">{body}</div>;
  return (
    <Card className="min-w-0 space-y-3 overflow-hidden break-words">
      <div aria-hidden="true" className="-mx-4 -mt-4 h-1.5 bg-skill-mediation-accent" />
      {body}
    </Card>
  );
}
