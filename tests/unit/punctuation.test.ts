import { describe, it, expect } from 'vitest';
import { applyPunctuation } from '../../src/services/punctuation';

describe('applyPunctuation', () => {
  it('adds Chinese period to Chinese text without ending', () => {
    expect(applyPunctuation('今天天气真好')).toBe('今天天气真好。');
  });

  it('adds question mark for Chinese questions', () => {
    expect(applyPunctuation('你吃饭了吗')).toBe('你吃饭了吗？');
  });

  it('adds question mark for "什么" questions', () => {
    expect(applyPunctuation('这是什么')).toBe('这是什么？');
  });

  it('adds exclamation mark for exclamations', () => {
    expect(applyPunctuation('太好了吧')).toBe('太好了吧！');
  });

  it('keeps existing question mark', () => {
    expect(applyPunctuation('你好吗？')).toBe('你好吗？');
  });

  it('fixes period to question mark for questions', () => {
    expect(applyPunctuation('你好吗。')).toBe('你好吗？');
  });

  it('adds English period for English text', () => {
    expect(applyPunctuation('Hello world')).toBe('Hello world.');
  });

  it('handles empty string', () => {
    expect(applyPunctuation('')).toBe('');
  });

  it('handles whitespace-only string', () => {
    expect(applyPunctuation('   ')).toBe('   ');
  });
});
