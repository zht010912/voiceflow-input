/**
 * 在线 ASR 用量追踪服务
 *
 * 本地累计已用时长，对比 20h 免费配额。
 * 不调火山引擎 API，避免额外接口依赖。
 */

const STORAGE_KEY = 'voiceflow_online_usage';
const TOTAL_SECONDS = 20 * 3600; // 20 hours

function getStoredUsage(): number {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v ? Math.max(0, parseFloat(v)) : 0;
  } catch { return 0; }
}

function saveUsage(seconds: number): void {
  try { localStorage.setItem(STORAGE_KEY, String(seconds)); } catch { /* ignore */ }
}

/** 单次录音结束后，累加已用秒数 */
export function addUsage(durationSeconds: number): void {
  if (durationSeconds <= 0) return;
  const current = getStoredUsage();
  saveUsage(current + durationSeconds);
}

/** 已用秒数 */
export function getUsedSeconds(): number {
  return getStoredUsage();
}

/** 剩余秒数 */
export function getRemainingSeconds(): number {
  return Math.max(0, TOTAL_SECONDS - getStoredUsage());
}

/** 剩余百分比 0–100 */
export function getRemainingPercent(): number {
  return Math.round((getRemainingSeconds() / TOTAL_SECONDS) * 100);
}

/** 已用时间的人类可读格式 */
export function formatUsage(): { used: string; remaining: string; percent: number } {
  const used = getUsedSeconds();
  const remaining = getRemainingSeconds();
  const percent = getRemainingPercent();

  const fmt = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return { used: fmt(used), remaining: fmt(remaining), percent };
}
