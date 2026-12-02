import { CRITERION_IDS, isBand } from '../domain/grading';
import type { Band, CriterionId } from '../domain/grading';

/** Marcadores del bloque de notas que Claude escribe al final de su respuesta. */
export const MARKS_START = 'MRTIACHER-MARKS';
export const MARKS_END = 'END-MARKS';

/** Bloque de notas de una tarea, una clave por línea, criterios en el orden de `CRITERION_IDS`. */
export function formatMarksBlock(
  taskId: string,
  marks: Partial<Record<CriterionId, Band | string>>,
): string {
  const lines = [MARKS_START, `task: ${taskId}`];
  for (const id of CRITERION_IDS) {
    const value = marks[id];
    if (value !== undefined) lines.push(`${id}: ${value}`);
  }
  lines.push(MARKS_END);
  return lines.join('\n');
}

export interface ExpectedTask {
  taskId: string;
  criteria: readonly CriterionId[];
  /**
   * Criterios que se leen si el bloque los trae (p. ej. la estimación de `phonological-control`): sin
   * esa línea no hay error; con una banda no válida, sí (`invalid-band`).
   */
  optionalCriteria?: readonly CriterionId[];
}

export type MarksError =
  | { code: 'missing-block' }
  | { code: 'missing-criterion'; criterion: CriterionId }
  | { code: 'invalid-band'; criterion: CriterionId; value: string };

export type ParsedTask =
  | { taskId: string; ok: true; marks: Record<CriterionId, Band> } // las claves esperadas y las opcionales presentes
  | {
      taskId: string;
      ok: false;
      partial: Partial<Record<CriterionId, Band>>;
      errors: MarksError[];
    };

interface RawBlock {
  taskId?: string;
  values: Map<string, string>; // clave en minúsculas → valor tal cual (recortado)
}

/**
 * Quita el adorno markdown de una línea: énfasis y código en línea; viñetas, números de lista, citas,
 * títulos y `|` al inicio; `|` al final.
 */
function cleanLine(line: string): string {
  return line
    .replace(/[*_`]/g, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\s*\|\s*$/, '')
    .trimEnd();
}

function isMarker(clean: string, marker: string): boolean {
  return clean.replace(/[^\p{L}\p{N}]+$/u, '').toLowerCase() === marker.toLowerCase();
}

const CODE_FENCE = /^\s*(```|~~~)[\w+-]*\s*$/;

const KEY_VALUE = /^([\p{L}\p{N}-]+)\s*:\s*(.*)$/u;

/**
 * Bloques en orden de aparición. Un bloque empieza en `MRTIACHER-MARKS` y acaba en `END-MARKS`, en el
 * siguiente `MRTIACHER-MARKS`, en una valla de código, en una línea `task` con otro id (bloque
 * implícito) o al final del texto.
 * Las líneas fuera de un bloque se ignoran.
 */
function readBlocks(text: string): RawBlock[] {
  const blocks: RawBlock[] = [];
  let current: RawBlock | undefined;
  for (const line of text.split(/\r\n|\r|\n/)) {
    const clean = cleanLine(line);
    // Una valla y el marcador de inicio en la misma línea (```MRTIACHER-MARKS) abren el bloque.
    // Una valla de código (``` o ~~~, con lenguaje opcional) cierra el bloque abierto.
    if (!isMarker(clean, MARKS_START) && !isMarker(clean, MARKS_END) && CODE_FENCE.test(line)) {
      current = undefined;
      continue;
    }
    if (isMarker(clean, MARKS_START)) {
      current = { values: new Map() };
      blocks.push(current);
      continue;
    }
    if (!current) continue;
    if (isMarker(clean, MARKS_END)) {
      current = undefined;
      continue;
    }
    const match = KEY_VALUE.exec(clean);
    if (!match) continue;
    const [, rawKey = '', rawValue = ''] = match;
    const key = rawKey.toLowerCase();
    const value = rawValue.trim();
    if (key === 'task') {
      // Otro `task` dentro de un bloque abierto (sin END-MARKS ni nuevo marcador): empieza un bloque
      // implícito para no mezclar las notas de dos tareas.
      if (current.taskId !== undefined && current.taskId.toLowerCase() !== value.toLowerCase()) {
        current = { values: new Map() };
        blocks.push(current);
      }
      current.taskId = value;
    } else current.values.set(key, value);
  }
  return blocks;
}

/** Banda de un valor escrito; acepta coma decimal (`6,5`). */
function parseBand(value: string): Band | undefined {
  const normalized = value.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return undefined;
  const number = Number(normalized);
  return isBand(number) ? number : undefined;
}

function evaluate(expected: ExpectedTask, block: RawBlock | undefined): ParsedTask {
  if (!block)
    return { taskId: expected.taskId, ok: false, partial: {}, errors: [{ code: 'missing-block' }] };
  const partial: Partial<Record<CriterionId, Band>> = {};
  const errors: MarksError[] = [];
  for (const criterion of expected.criteria) {
    const value = block.values.get(criterion);
    if (value === undefined || value === '') {
      errors.push({ code: 'missing-criterion', criterion });
      continue;
    }
    const band = parseBand(value);
    if (band === undefined) errors.push({ code: 'invalid-band', criterion, value });
    else partial[criterion] = band;
  }
  for (const criterion of expected.optionalCriteria ?? []) {
    if (expected.criteria.includes(criterion)) continue;
    const value = block.values.get(criterion);
    if (value === undefined || value === '') continue;
    const band = parseBand(value);
    if (band === undefined) errors.push({ code: 'invalid-band', criterion, value });
    else partial[criterion] = band;
  }
  if (errors.length > 0) return { taskId: expected.taskId, ok: false, partial, errors };
  // Sin errores, `partial` tiene todos los criterios esperados (y solo esos, más los opcionales presentes).
  return { taskId: expected.taskId, ok: true, marks: partial as Record<CriterionId, Band> };
}

/**
 * Lee los bloques de notas de la respuesta pegada. Por cada tarea esperada vale su último bloque; los
 * criterios no esperados se ignoran; los `task` que no son del intento van a `foreignTaskIds` (sin
 * repetir, en orden de aparición). Los bloques sin línea `task` se ignoran.
 */
export function parseMarksBlocks(
  text: string,
  expected: readonly ExpectedTask[],
): { tasks: ParsedTask[]; foreignTaskIds: string[] } {
  const expectedIds = new Set(expected.map((t) => t.taskId.toLowerCase()));
  const lastBlock = new Map<string, RawBlock>();
  const foreignTaskIds: string[] = [];
  for (const block of readBlocks(text)) {
    if (block.taskId === undefined || block.taskId === '') continue;
    const id = block.taskId.toLowerCase();
    if (expectedIds.has(id)) lastBlock.set(id, block);
    else if (!foreignTaskIds.includes(block.taskId)) foreignTaskIds.push(block.taskId);
  }
  return {
    tasks: expected.map((t) => evaluate(t, lastBlock.get(t.taskId.toLowerCase()))),
    foreignTaskIds,
  };
}
