import type { Option } from '../../content/taskContent';
import { Card } from '../../ui/Card';

export function OptionList({ title, options }: { title: string; options: Option[] }) {
  return (
    <Card as="section" aria-label={title}>
      <h2 className="mb-2 text-sm font-extrabold">{title}</h2>
      <ul className="space-y-1.5 text-sm">
        {options.map((o) => (
          <li key={o.id}>
            <span className="font-extrabold">{o.id}</span> {o.text}
          </li>
        ))}
      </ul>
    </Card>
  );
}
