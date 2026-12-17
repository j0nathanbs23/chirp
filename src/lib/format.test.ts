import { describe, expect, it } from 'vitest';
import { formatCount } from './format';

describe('formatCount', () => {
  it('leaves small counts alone', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(7)).toBe('7');
    expect(formatCount(999)).toBe('999');
  });

  it('shortens thousands to one decimal below ten thousand', () => {
    expect(formatCount(1_000)).toBe('1K');
    expect(formatCount(1_840)).toBe('1.8K');
    expect(formatCount(9_940)).toBe('9.9K');
  });

  it('rounds thousands to a whole number from ten thousand up', () => {
    expect(formatCount(12_400)).toBe('12K');
    expect(formatCount(96_200)).toBe('96K');
  });

  it('shortens millions the same way', () => {
    expect(formatCount(1_500_000)).toBe('1.5M');
    expect(formatCount(2_000_000)).toBe('2M');
  });
});
