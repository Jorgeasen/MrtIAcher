import type { Level } from '../domain/types';
import { connectorsSchema, createConnectors } from './connectorList';
import type { ConnectorList } from './connectorList';

export { connectorsSchema, createConnectors };
export type { ConnectorList };

const lists = createConnectors(
  import.meta.glob('/content/connectors/*.json', { eager: true, import: 'default' }),
);

/** Conectores de referencia del nivel; lista vacía si el nivel aún no tiene. */
export function getConnectors(level: Level): string[] {
  return [...(lists[level] ?? [])];
}
