import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getDailyStats, addDailyWords } from '../../src/services/statsService';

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

describe('statsService', () => {
  it('returns 0 words when no data', () => {
    expect(getDailyStats().totalWords).toBe(0);
  });

  it('accumulates words on same day', () => {
    addDailyWords(10);
    addDailyWords(5);
    expect(getDailyStats().totalWords).toBe(15);
  });

  it('resets when date changes', () => {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    store['voiceflow_stats_v1'] = JSON.stringify({ date: yesterday, totalWords: 999 });
    expect(getDailyStats().totalWords).toBe(0);
    addDailyWords(50);
    const saved = JSON.parse(store['voiceflow_stats_v1']);
    expect(saved.date).toBe(today);
    expect(saved.totalWords).toBe(50);
  });

  it('ignores zero or negative counts', () => {
    addDailyWords(0);
    addDailyWords(-5);
    expect(getDailyStats().totalWords).toBe(0);
  });
});
