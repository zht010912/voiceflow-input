interface Props {
  active: boolean;
}

export default function Waveform({ active }: Props) {
  return (
    <div className={`waveform ${active ? 'waveform--active' : ''}`} aria-hidden="true">
      <span className="waveform__bar" />
      <span className="waveform__bar" />
      <span className="waveform__bar" />
      <span className="waveform__bar" />
      <span className="waveform__bar" />
    </div>
  );
}
