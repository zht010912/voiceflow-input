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

export default function StatusOrb({ state }: Props) {
  return (
    <div className={`status-orb status-orb--${state}`} title={LABELS[state]} aria-label={LABELS[state]}>
      <span className="status-orb__dot" />
      <span className="status-orb__ring" />
    </div>
  );
}
