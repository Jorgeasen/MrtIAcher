import { describe, expect, it } from 'vitest';
import { sanitizeSettings } from './settings';

describe('sanitizeSettings: name and exam date', () => {
  it('trims the name and keeps a valid date', () => {
    const s = sanitizeSettings({ displayName: '  Jorge ', examDate: '2027-02-10' });
    expect(s.displayName).toBe('Jorge');
    expect(s.examDate).toBe('2027-02-10');
  });

  it('accepts a name of exactly 40 characters and a leap day', () => {
    expect(sanitizeSettings({ displayName: 'x'.repeat(40) }).displayName).toHaveLength(40);
    expect(sanitizeSettings({ examDate: '2028-02-29' }).examDate).toBe('2028-02-29');
    expect(sanitizeSettings({ examDate: '2000-01-01' }).examDate).toBe('2000-01-01');
    expect(sanitizeSettings({ examDate: '2100-12-31' }).examDate).toBe('2100-12-31');
  });

  it.each(['', '   ', 'x'.repeat(41), 42, null])('drops the name %j', (displayName) => {
    expect('displayName' in sanitizeSettings({ displayName })).toBe(false);
  });

  it.each([
    '',
    '2027-02-30',
    'tomorrow',
    '2027-2-3',
    '2027-13-01',
    '0002-02-10',
    '1999-12-31',
    '2101-01-01',
    20270210,
  ])('drops the date %j', (examDate) => {
    expect('examDate' in sanitizeSettings({ examDate })).toBe(false);
  });
});
