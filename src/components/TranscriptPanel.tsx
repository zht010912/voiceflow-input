import { useRef, useEffect, useMemo } from 'react';
import { useAppState } from '@/context/AppContext';

export default function TranscriptPanel() {
  const { transcript, interimTranscript } = useAppState();
  const scrollRef = useRef<HTMLDivElement>(null);

  const displayText = useMemo(() => {
    if (!transcript && !interimTranscript) return '';
    if (!transcript) return interimTranscript;
    if (!interimTranscript) return transcript;
    return transcript + ' ' + interimTranscript;
  }, [transcript, interimTranscript]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [displayText]);

  return (
    <div className="transcript-panel" ref={scrollRef}>
      {displayText ? (
        <p className="transcript-text">{displayText}</p>
      ) : (
        <p className="transcript-placeholder">点击录音按钮开始语音输入</p>
      )}
    </div>
  );
}
