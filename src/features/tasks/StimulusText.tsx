import type { Stimulus } from '../../content/taskContent';
import { Card } from '../../ui/Card';

/** Texto de reading; no pinta nada si el estímulo es de audio o no hay. */
export function StimulusText({ stimulus }: { stimulus: Stimulus | undefined }) {
  if (stimulus?.kind !== 'text') return null;
  return (
    <Card as="article" elevated className="min-w-0 space-y-3 leading-relaxed">
      {stimulus.title && <h2 className="text-lg font-extrabold">{stimulus.title}</h2>}
      {stimulus.paragraphs.map((p, i) => (
        <p key={p.id ?? i} className="break-words">
          {p.text}
        </p>
      ))}
    </Card>
  );
}
