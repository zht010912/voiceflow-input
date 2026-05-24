import { describe, it, expect } from 'vitest';
import { normalizeText } from '../../src/services/textNormalizer';

describe('normalizeText', () => {
  it('removes leading filler "嗯，"', () => {
    expect(normalizeText('嗯，今天天气真好')).toBe('今天天气真好');
  });

  it('removes leading filler "那个，"', () => {
    expect(normalizeText('那个，我想说一下')).toBe('我想说一下');
  });

  it('removes trailing filler "，嗯"', () => {
    expect(normalizeText('就是这样，嗯')).toBe('就是这样');
  });

  it('fixes single-char repetition "我我" → "我"', () => {
    expect(normalizeText('我我我们去吧')).toBe('我们去吧');
  });

  it('fixes two-char repetition "就是说就是说" → "就是说"', () => {
    const r = normalizeText('就是说就是说今天很忙');
    expect(r).not.toContain('就是说就是说');
    expect(r).toContain('就是说');
  });

  it('fixes "然后然后" → "然后"', () => {
    const r = normalizeText('然后然后我们走了');
    expect(r).not.toContain('然后然后');
  });

  it('handles empty string', () => {
    expect(normalizeText('')).toBe('');
  });

  it('handles normal text unchanged', () => {
    expect(normalizeText('今天天气真好')).toBe('今天天气真好');
  });
});
