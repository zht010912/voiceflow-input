import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { saveSession, loadHistory, deleteSession } from '../../src/services/historyService';

let store: Record<string, string> = {};
const mockStorage = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => { store[key] = value; },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { store = {}; },
};

beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', mockStorage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('historyService', () => {
  it('returns empty array when no history', () => {
    expect(loadHistory()).toEqual([]);
  });

  it('saves a session and loads it back', () => {
    saveSession(['今天天气很好。', '我去公园散步。'], 42);
    const history = loadHistory();
    expect(history).toHaveLength(1);
    expect(history[0].sentences).toEqual(['今天天气很好。', '我去公园散步。']);
    expect(history[0].duration).toBe(42);
    expect(history[0].wordCount).toBeGreaterThan(0);
  });

  it('adds newest session at front', () => {
    saveSession(['第一句'], 10);
    saveSession(['第二句'], 20);
    const history = loadHistory();
    expect(history[0].sentences[0]).toBe('第二句');
    expect(history[1].sentences[0]).toBe('第一句');
  });

  it('caps at 20 sessions', () => {
    for (let i = 0; i < 25; i++) {
      saveSession([`句子${i}`], i);
    }
    expect(loadHistory()).toHaveLength(20);
  });

  it('keeps newest 20 when over limit', () => {
    for (let i = 0; i < 25; i++) {
      saveSession([`句子${i}`], i);
    }
    const history = loadHistory();
    expect(history[0].sentences[0]).toBe('句子24');
    expect(history[19].sentences[0]).toBe('句子5');
  });

  it('deletes a session by id', () => {
    saveSession(['待删除'], 5);
    saveSession(['保留'], 10);
    const history = loadHistory();
    const idToDelete = history[1].id;
    deleteSession(idToDelete);
    const updated = loadHistory();
    expect(updated).toHaveLength(1);
    expect(updated[0].sentences[0]).toBe('保留');
  });

  it('ignores empty sentence arrays', () => {
    saveSession([], 0);
    expect(loadHistory()).toHaveLength(0);
  });

  it('includes preview of first 40 chars', () => {
    const longText = '这是一段很长的文本，用来测试预览截断功能是否正确工作，应该截断在第四十个字符左右';
    saveSession([longText], 10);
    const history = loadHistory();
    expect(history[0].preview.length).toBeLessThanOrEqual(40);
  });
});
