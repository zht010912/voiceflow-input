import { getRemainingPercent, formatUsage } from '../services/quotaService';
import { getASRMode } from '../services/asrManager';

type OrbState = 'idle' | 'recording' | 'processing' | 'result' | 'error';

interface Props {
  state: OrbState;
}

const LABELS: Record<OrbState, string> = {
  idle: '待机中',
  recording: '录音中',
  processing: '处理中',
  result: '已完成',
  error: '出错了',
};

/** 根据剩余百分比返回颜色 */
function ringColor(pct: number): string {
  if (pct > 50) return 'var(--success)';
  if (pct > 20) return '#fbbf24';            // amber
  return 'var(--danger)';
}

export default function StatusOrb({ state }: Props) {
  const isOnline = getASRMode() === 'online';
  const pct = getRemainingPercent();
  const { used, remaining } = formatUsage();
  const color = ringColor(pct);

  // SVG arc: 0° at top, clockwise. pct=100 means full circle.
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const pctNorm = Math.max(0, Math.min(100, pct));
  const dashLen = (pctNorm / 100) * circumference;
  const gapLen = circumference - dashLen;

  return (
    <div
      className={`status-orb status-orb--${state}`}
      title={isOnline ? `在线模式 · 已用 ${used} · 剩余 ${remaining} (${pct}%)` : LABELS[state]}
      aria-label={LABELS[state]}
    >
      {/* SVG quota ring — only visible in online idle/result state */}
      {isOnline && state !== 'recording' && (
        <svg className="status-orb__quota" viewBox="0 0 40 40" width="40" height="40">
          {/* Background track */}
          <circle
            cx="20" cy="20" r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="3"
          />
          {/* Filled arc — stroke-dasharray drives the gap */}
          <circle
            cx="20" cy="20" r={radius}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${dashLen} ${gapLen}`}
            strokeDashoffset={-circumference * 0.25}
            transform="rotate(-90 20 20)"
            style={{ transition: 'stroke-dasharray 0.5s ease, stroke 0.5s ease' }}
          />
        </svg>
      )}

      <span className="status-orb__dot" />
      <span className="status-orb__ring" />
    </div>
  );
}
