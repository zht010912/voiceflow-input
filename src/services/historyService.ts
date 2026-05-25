import type { HistorySession } from '../types';

const HISTORY_KEY = 'voiceflow_history';
const MAX_SESSIONS = 20;

export type { HistorySession };

function simpleWordCount(text: string): number {
  const cjk = (text.match(/[一-鿿㐀-䶿]/g) || []).length;
  const ascii = (text.trim().match(/[a-zA-Z0-9]+/g) || []).length;
  return cjk + ascii;
}

export function loadHistory(): HistorySession[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(HISTORY_KEY) : null;
    return raw ? (JSON.parse(raw) as HistorySession[]) : [];
  } catch { return []; }
}

export function saveSession(sentences: string[], duration: number): void {
  if (sentences.length === 0) return;
  const fullText = sentences.join('');
  if (!fullText.trim()) return;
  const now = new Date();
  const date = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const session: HistorySession = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    date,
    preview: fullText.slice(0, 40),
    sentences,
    duration,
    wordCount: simpleWordCount(fullText),
  };
  try {
    const history = loadHistory();
    history.unshift(session);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_SESSIONS)));
  } catch { /* ignore */ }
}

export function deleteSession(id: string): void {
  try {
    const history = loadHistory().filter((s) => s.id !== id);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch { /* ignore */ }
}
