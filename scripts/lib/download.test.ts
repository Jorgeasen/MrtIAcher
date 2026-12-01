import { describe, expect, it } from 'vitest';
import { assertHttps } from './download.ts';

describe('assertHttps', () => {
  it('accepts https URLs', () => {
    expect(() => assertHttps('https://example.com/a.zip')).not.toThrow();
  });
  it('rejects http, file and malformed URLs', () => {
    expect(() => assertHttps('http://example.com/a.zip')).toThrow(/non-https/);
    expect(() => assertHttps('file:///etc/passwd')).toThrow(/non-https/);
    expect(() => assertHttps('not a url')).toThrow();
  });
});
