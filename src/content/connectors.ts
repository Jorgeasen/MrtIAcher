import { LEVELS } from '../domain/types';
import type { Level } from '../domain/types';
import { connectorsSchema, createConnectors } from './connectorList';
import type { ConnectorList } from './connectorList';

export { connectorsSchema, createConnectors };
export type { ConnectorList };

const lists = createConnectors(
  import.meta.glob('/content/connectors/*.json', { eager: true, import: 'default' }),
);

/** Lista propia de un nivel, tal como está en `content/connectors/<level>.json`. */
export function getOwnConnectors(level: Level): string[] {
  return [...(lists[level] ?? [])];
}

/**
 * Conectores de referencia del nivel para las métricas de speaking: los de ese nivel y los de los
 * niveles anteriores (en B2, la lista B1 y luego la B2), porque quien habla en B2 también usa
 * *because* o *however*. Cada fichero solo trae lo nuevo de su nivel. Lista vacía si no hay ninguno.
 */
export function getConnectors(level: Level): string[] {
  return LEVELS.slice(0, LEVELS.indexOf(level) + 1).flatMap(getOwnConnectors);
}
