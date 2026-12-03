import { describe, expect, it } from 'vitest';
import { connectorsSchema, createConnectors, getConnectors, getOwnConnectors } from './connectors';

function messages(input: unknown): string[] {
  const result = connectorsSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
}

describe('connectorsSchema', () => {
  it('accepts a lower-case list without duplicates', () => {
    expect(messages({ level: 'B1', connectors: ['and', 'first of all'] })).toEqual([]);
  });

  it('rejects an empty list', () => {
    expect(messages({ level: 'B1', connectors: [] }).join('\n')).toContain('connectors');
  });

  it('rejects upper case, blank and padded connectors', () => {
    expect(messages({ level: 'B1', connectors: ['However'] }).join('\n')).toMatch(/lower case/);
    expect(messages({ level: 'B1', connectors: [' '] }).length).toBeGreaterThan(0);
    expect(messages({ level: 'B1', connectors: [' so'] }).length).toBeGreaterThan(0);
  });

  it('rejects duplicates', () => {
    expect(messages({ level: 'B1', connectors: ['and', 'but', 'and'] }).join('\n')).toMatch(
      /duplicate 'and'/,
    );
  });

  it('rejects unknown fields', () => {
    expect(messages({ level: 'B1', connectors: ['and'], extra: 1 }).length).toBeGreaterThan(0);
  });
});

describe('createConnectors', () => {
  it('maps each level to its list', () => {
    const lists = createConnectors({
      '/content/connectors/b1.json': { level: 'B1', connectors: ['and', 'but'] },
    });
    expect(lists).toEqual({ B1: ['and', 'but'] });
  });

  it('throws naming the file when the level does not match the file name', () => {
    expect(() =>
      createConnectors({ '/content/connectors/b2.json': { level: 'B1', connectors: ['and'] } }),
    ).toThrow(/b2\.json: level/);
  });

  it('throws naming the file when it is invalid', () => {
    expect(() =>
      createConnectors({ '/content/connectors/b1.json': { level: 'B1', connectors: [] } }),
    ).toThrow(/b1\.json: connectors/);
  });
});

describe('getConnectors', () => {
  it('returns the bundled B1 list', () => {
    const b1 = getConnectors('B1');
    expect(b1.length).toBeGreaterThanOrEqual(30);
    expect(b1).toEqual(expect.arrayContaining(['and', 'but', 'because', 'however']));
  });

  it('keeps the B2 file to connectors that are not already in the B1 file', () => {
    const b1 = getOwnConnectors('B1');
    const b2 = getOwnConnectors('B2');
    expect(b2.length).toBeGreaterThanOrEqual(20);
    expect(b2).toEqual(expect.arrayContaining(['nevertheless', 'whereas', 'furthermore']));
    expect(b2.filter((c) => b1.includes(c))).toEqual([]);
  });

  it('has no B2 connector that starts with a whole B1 connector (no double credit)', () => {
    const b1 = getOwnConnectors('B1');
    const overlaps = getOwnConnectors('B2').filter((c) => b1.some((b) => c.startsWith(`${b} `)));
    expect(overlaps).toEqual([]);
  });

  it('counts B1 connectors too at B2 (B1 list first, then the B2 one)', () => {
    expect(getConnectors('B2')).toEqual([...getOwnConnectors('B1'), ...getOwnConnectors('B2')]);
    expect(getConnectors('B1')).toEqual(getOwnConnectors('B1'));
  });
});
