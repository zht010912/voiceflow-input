import { describe, it, expect } from 'vitest';
import {
  generateMarkdown,
  generateTxt,
  generateFileName,
  countWords,
  formatDuration,
  languageLabel,
} from '../../src/services/exportService';

describe('formatDuration', () => {
  it('formats 0 seconds as 00:00', () => {
    expect(formatDuration(0)).toBe('00:00');
  });

  it('formats 65 seconds as 01:05', () => {
    expect(formatDuration(65)).toBe('01:05');
  });

  it('formats 3661 seconds as 61:01', () => {
    expect(formatDuration(3661)).toBe('61:01');
  });
});

describe('languageLabel', () => {
  it('returns 中文 for zh-CN', () => {
    expect(languageLabel('zh-CN')).toBe('中文');
  });

  it('returns English for en-US', () => {
    expect(languageLabel('en-US')).toBe('English');
  });

  it('returns 中英混合 for mixed', () => {
    expect(languageLabel('mixed')).toBe('中英混合');
  });
});

describe('countWords', () => {
  it('returns 0 for empty string', () => {
    expect(countWords('')).toBe(0);
  });

  it('counts CJK characters individually', () => {
    expect(countWords('今天天气真好')).toBe(6);
  });

  it('counts English words by whitespace', () => {
    expect(countWords('Hello world today')).toBe(3);
  });

  it('counts mixed CJK and English correctly', () => {
    const text = '今天 weather 真好';
    // 今天(2) + weather(1) + 真好(2) = 5
    expect(countWords(text)).toBe(5);
  });

  it('handles text with punctuation', () => {
    expect(countWords('你好，世界！')).toBe(4);
  });
});

describe('generateMarkdown', () => {
  it('produces valid markdown with all fields', () => {
    const payload = {
      content: '今天天气真好。',
      format: 'markdown' as const,
      language: 'zh-CN' as const,
      duration: 35,
      wordCount: 6,
      createdAt: '2026-05-25T06:30:00.000Z',
    };
    const result = generateMarkdown(payload);
    expect(result).toContain('# VoiceFlow 语音记录');
    expect(result).toContain('- 时间：');
    expect(result).toContain('- 识别语言：中文');
    expect(result).toContain('- 录音时长：00:35');
    expect(result).toContain('- 字数：6');
    expect(result).toContain('## 内容');
    expect(result).toContain('今天天气真好。');
  });
});

describe('generateTxt', () => {
  it('produces plain text with all fields', () => {
    const payload = {
      content: 'Hello world.',
      format: 'txt' as const,
      language: 'en-US' as const,
      duration: 10,
      wordCount: 2,
      createdAt: '2026-05-25T06:30:00.000Z',
    };
    const result = generateTxt(payload);
    expect(result).toContain('VoiceFlow 语音记录');
    expect(result).toContain('时间：');
    expect(result).toContain('识别语言：English');
    expect(result).toContain('录音时长：00:10');
    expect(result).toContain('字数：2');
    expect(result).toContain('Hello world.');
    expect(result).not.toContain('#');
    expect(result).not.toContain('##');
  });
});

describe('generateFileName', () => {
  it('generates markdown filename with date', () => {
    const date = new Date('2026-05-25T14:30:00');
    expect(generateFileName('markdown', date)).toBe('VoiceFlow_2026-05-25_14-30.md');
  });

  it('generates txt filename with date', () => {
    const date = new Date('2026-05-25T14:30:00');
    expect(generateFileName('txt', date)).toBe('VoiceFlow_2026-05-25_14-30.txt');
  });

  it('pads single-digit month and day', () => {
    const date = new Date('2026-01-05T09:05:00');
    expect(generateFileName('markdown', date)).toBe('VoiceFlow_2026-01-05_09-05.md');
  });
});
