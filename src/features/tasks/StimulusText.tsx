import type { Stimulus } from '../../content/taskContent';

/** Texto de reading; no pinta nada si el estímulo es de audio o no hay. */
export function StimulusText({ stimulus }: { stimulus: Stimulus | undefined }) {
  if (stimulus?.kind !== 'text') return null;
  return (
    <article className="min-w-0 space-y-3 rounded border border-slate-200 bg-white p-3">
      {stimulus.title && <h2 className="font-semibold">{stimulus.title}</h2>}
      {stimulus.paragraphs.map((p, i) => (
        <p key={p.id ?? i} className="break-words">
          {p.text}
        </p>
      ))}
    </article>
  );
}
