import type { Option } from '../../content/taskContent';

export function OptionList({ title, options }: { title: string; options: Option[] }) {
  return (
    <section aria-label={title} className="rounded border border-slate-200 bg-white p-3">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <ul className="space-y-1 text-sm">
        {options.map((o) => (
          <li key={o.id}>
            <span className="font-semibold">{o.id}</span> {o.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
