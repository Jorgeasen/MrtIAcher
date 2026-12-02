import { describe, expect, it } from 'vitest';
import { scriptHash, sha256Hex } from './scriptHash';

describe('sha256Hex', () => {
  it('matches the standard test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('hashes UTF-8 bytes', () => {
    expect(sha256Hex('é')).toBe('4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c');
  });
});

describe('scriptHash', () => {
  const turns = [
    { speaker: 'Ann', voice: 'v1', text: 'Hello.' },
    { speaker: 'Bob', voice: 'v2', text: 'Hi there.' },
  ];

  it('is a 64-char hex digest, stable and independent of key order', () => {
    const a = scriptHash(turns);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(scriptHash(turns.map(({ text, voice, speaker }) => ({ text, voice, speaker })))).toBe(a);
  });

  it('changes when the script changes', () => {
    const changed = [{ ...turns[0]!, text: 'Hello!' }, turns[1]!];
    expect(scriptHash(changed)).not.toBe(scriptHash(turns));
  });
});

describe('scriptHash with generation settings', () => {
  const turns = [
    { speaker: 'Ann', voice: 'm1:a', text: 'Hello.' },
    { speaker: 'Bob', voice: 'm2:b', text: 'Hi there.' },
  ];

  it('changes when the length scale of a turn changes', () => {
    const slow = scriptHash(turns, (voice) => (voice.startsWith('m1') ? 1.9 : 1.6));
    const fast = scriptHash(turns, (voice) => (voice.startsWith('m1') ? 1.4 : 1.6));
    expect(slow).toMatch(/^[0-9a-f]{64}$/);
    expect(slow).not.toBe(fast);
    expect(slow).not.toBe(scriptHash(turns));
  });

  it('is the plain script hash when no turn has a length scale', () => {
    expect(scriptHash(turns, () => undefined)).toBe(scriptHash(turns));
  });
});
