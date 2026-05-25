const STATS_KEY = 'voiceflow_stats_v1';

interface DailyStats {
  date: string;
  totalWords: number;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyStats(): { totalWords: number } {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STATS_KEY) : null;
    if (raw) {
      const data = JSON.parse(raw) as DailyStats;
      if (data.date === todayStr()) return { totalWords: data.totalWords };
    }
  } catch { /* ignore */ }
  return { totalWords: 0 };
}

export function addDailyWords(count: number): void {
  if (count <= 0) return;
  const today = todayStr();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STATS_KEY) : null;
    let data: DailyStats = { date: today, totalWords: 0 };
    if (raw) {
      const parsed = JSON.parse(raw) as DailyStats;
      if (parsed.date === today) data = parsed;
    }
    data.totalWords += count;
    localStorage.setItem(STATS_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}
