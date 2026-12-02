import { useTranslation } from 'react-i18next';
import type { WritingCoproductionContent } from '../../content/writingContent';

export function InfographicCard({
  infographic,
}: {
  infographic: WritingCoproductionContent['infographic'];
}) {
  const { t } = useTranslation();
  return (
    <div className="min-w-0 space-y-3 break-words rounded border border-sky-200 bg-sky-50 p-3">
      <h3 className="text-base font-semibold">{infographic.title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {infographic.sections.map((section) => (
          <section key={section.heading} className="rounded bg-white p-2">
            <h4 className="font-medium">{section.heading}</h4>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {section.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-slate-600">
        {t('writing.infographicSource', { source: infographic.source })}
      </p>
    </div>
  );
}
