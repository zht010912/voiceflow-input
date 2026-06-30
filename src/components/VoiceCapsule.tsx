import { useEffect, useRef, useState, useCallback } from 'react';
import useSpeechRecognition from '@/hooks/useSpeechRecognition';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import { getLLMConfig, streamLLMCorrection } from '@/services/textCorrection';
import { applyPunctuation } from '@/services/punctuation';
import { normalizeText } from '@/services/textNormalizer';
import { countWords } from '@/services/exportService';
import { saveSession } from '@/services/historyService';
import { addDailyWords } from '@/services/statsService';
import { addUsage } from '@/services/quotaService';
import { getASRMode } from '@/services/asrManager';
import type { SceneMode } from '@/types';
import StatusOrb from './StatusOrb';
import Waveform from './Waveform';

const SCENE_MODE_KEY = 'voiceflow_scene_mode';

type CapsuleState = 'idle' | 'recording' | 'processing' | 'result' | 'error';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCapsuleText(
  transcript: string,
  interim: string,
  isRecording: boolean,
  maxChars: number,
): string {
  const hasTranscript = transcript.length > 0;
  const hasInterim = interim.length > 0;

  // 1. Both empty + recording → waiting for speech
  if (!hasTranscript && !hasInterim && isRecording) return '正在聆听…';

  // 2. Both empty + not recording → idle prompt
  if (!hasTranscript && !hasInterim && !isRecording) return '点击开始语音输入';

  // 3. Build full text
  const full = transcript + interim;

  // 4. Front-truncate: keep last maxChars chars, prepend "…"
  let display = full;
  if (display.length > maxChars) {
    display = '…' + display.slice(-maxChars);
  }

  // 5. Recording + has content → trailing "…" to indicate ongoing
  if (isRecording && (hasTranscript || hasInterim)) {
    display = display + '…';
  }

  return display;
}

interface Props {
  onToggleExpand: () => void;
}

export default function VoiceCapsule({ onToggleExpand }: Props) {
  const dispatch = useAppDispatch();
  const { language, sentences, transcript, error: appError } = useAppState();
  const { isListening, isSupported, error, finalTranscript, interimTranscript, startListening, stopListening } = useSpeechRecognition();

  const prevFinalRef = useRef('');
  const prevListeningRef = useRef(false);
  const sentencesRef = useRef(sentences);
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  useEffect(() => { sentencesRef.current = sentences; }, [sentences]);

  // Local state
  const [elapsed, setElapsed] = useState(0);
  const [frozenTime, setFrozenTime] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const timerRef = useRef<number>(0);

  // ── Sync final transcript to context ─────────────────────────────────
  useEffect(() => {
    if (finalTranscript && finalTranscript !== prevFinalRef.current) {
      const newText = finalTranscript.slice(prevFinalRef.current.length);
      if (newText) {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
        dispatch({ type: 'ADD_SENTENCE', payload: { id, text: newText } });

        // LLM streaming correction (if configured)
        if (getLLMConfig()) {
          const sceneMode = (localStorage.getItem(SCENE_MODE_KEY) || '通用') as SceneMode;
          streamLLMCorrection(newText, (accumulated) => {
            dispatch({ type: 'UPDATE_SENTENCE', payload: { id, text: accumulated } });
          }, sceneMode).then((result) => {
            if (result.changed && result.corrected !== newText) {
              const phase1Text = normalizeText(applyPunctuation(newText));
              const final = normalizeText(applyPunctuation(result.corrected));
              dispatch({ type: 'UPDATE_SENTENCE', payload: { id, text: final } });
              if (isElectron) window.electronAPI!.typeText(final, phase1Text.length);
            }
          }).catch(() => { /* LLM failed silently, phase1 text remains */ });
        }
      }
      prevFinalRef.current = finalTranscript;
    }
  }, [finalTranscript, dispatch, isElectron]);

  // ── Clear on new recording start ─────────────────────────────────────
  useEffect(() => {
    if (isListening && !prevListeningRef.current) {
      prevFinalRef.current = '';
      dispatch({ type: 'CLEAR_TRANSCRIPT' });
      dispatch({ type: 'SET_DURATION', payload: 0 });
      setIsProcessing(false);
      setElapsed(0);
      setFrozenTime(0);
    }
    prevListeningRef.current = isListening;
  }, [isListening, dispatch]);

  // ── Sync interim to context ──────────────────────────────────────────
  useEffect(() => {
    dispatch({ type: 'SET_INTERIM_TRANSCRIPT', payload: interimTranscript });
  }, [interimTranscript, dispatch]);

  // ── Sync recording state ─────────────────────────────────────────────
  useEffect(() => {
    dispatch({ type: 'SET_IS_RECORDING', payload: isListening });
  }, [isListening, dispatch]);

  // ── Sync error ───────────────────────────────────────────────────────
  useEffect(() => {
    if (error) {
      dispatch({ type: 'SET_ERROR', payload: error });
    }
  }, [error, dispatch]);

  // ── Timer ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isListening) {
      timerRef.current = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isListening]);

  // ── Handlers ─────────────────────────────────────────────────────────
  const handleToggle = useCallback(() => {
    if (isListening) {
      stopListening();
      setFrozenTime(elapsed);
      dispatch({ type: 'SET_DURATION', payload: elapsed });
      setIsProcessing(true);
      setTimeout(() => setIsProcessing(false), 400);
      // Save session to history and update daily stats
      const sns = sentencesRef.current;
      if (sns.length > 0) {
        const texts = sns.map((s) => s.text);
        saveSession(texts, elapsed);
        addDailyWords(countWords(texts.join('')));
        if (getASRMode() === 'online') addUsage(elapsed);
      }
    } else {
      dispatch({ type: 'CLEAR_TRANSCRIPT' });
      dispatch({ type: 'SET_ERROR', payload: null });
      startListening(language);
    }
  }, [isListening, stopListening, startListening, language, elapsed, dispatch]);

  const handleRetry = useCallback(() => {
    dispatch({ type: 'SET_ERROR', payload: null });
    startListening(language);
  }, [startListening, language, dispatch]);

  // ── Determine UI state ───────────────────────────────────────────────
  const effectiveError = error || appError;

  let capsuleState: CapsuleState;
  if (effectiveError) {
    capsuleState = 'error';
  } else if (isListening) {
    capsuleState = 'recording';
  } else if (isProcessing) {
    capsuleState = 'processing';
  } else if (transcript) {
    capsuleState = 'result';
  } else {
    capsuleState = 'idle';
  }

  // ── Title text ───────────────────────────────────────────────────────
  const capsuleText = formatCapsuleText(
    isListening ? finalTranscript : transcript,
    isListening ? interimTranscript : '',
    isListening,
    28,
  );

  let title: string;
  switch (capsuleState) {
    case 'recording':
      title = capsuleText;
      break;
    case 'processing':
      title = '正在整理…';
      break;
    case 'error':
      title = effectiveError!.length > 24 ? effectiveError!.slice(0, 24) + '…' : effectiveError!;
      break;
    case 'result':
      title = formatCapsuleText(transcript, '', false, 28);
      break;
    default:
      title = capsuleText;
  }

  // ── Time display ─────────────────────────────────────────────────────
  const showTime = capsuleState === 'recording' || capsuleState === 'processing' ||
    (capsuleState === 'result' && frozenTime > 0);
  const displayTime = isListening ? formatTime(elapsed) : formatTime(frozenTime);

  // ── Not supported ────────────────────────────────────────────────────
  if (!isSupported) {
    return (
      <div className="voice-capsule voice-capsule--error">
        <StatusOrb state="error" />
        <div className="voice-capsule__content">
          <span className="voice-capsule__title">浏览器不支持语音识别</span>
          <span className="voice-capsule__hint">请使用 Chrome 或 Edge 浏览器</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={`voice-capsule voice-capsule--${capsuleState}`}>
        {/* ── Left: status orb ─────────────────────────────────────── */}
        <StatusOrb state={capsuleState} />

        {/* ── Center: title + timer ────────────────────────────────── */}
        <div
          className="voice-capsule__content"
          onClick={capsuleState === 'result' || capsuleState === 'idle' || capsuleState === 'recording' ? onToggleExpand : undefined}
          role={capsuleState === 'result' || capsuleState === 'idle' || capsuleState === 'recording' ? 'button' : undefined}
          tabIndex={capsuleState === 'result' || capsuleState === 'idle' || capsuleState === 'recording' ? 0 : undefined}
          aria-label={capsuleState === 'result' ? '展开查看全文' : capsuleState === 'idle' ? '展开面板' : capsuleState === 'recording' ? '展开面板' : undefined}
        >
          <span className="voice-capsule__title">{title}</span>
          {showTime && <span className="voice-capsule__timer">{displayTime}</span>}
        </div>

        {/* ── Right: waveform + control button ─────────────────────── */}
        <div className="voice-capsule__actions">
          <Waveform active={capsuleState === 'recording'} />

          {capsuleState === 'error' ? (
            <button className="voice-capsule__btn voice-capsule__btn--retry" onClick={handleRetry} type="button" aria-label="重试">
              <span className="voice-capsule__btn-icon">↻</span>
            </button>
          ) : capsuleState === 'result' ? (
            <button className="voice-capsule__btn voice-capsule__btn--record" onClick={handleToggle} type="button" aria-label="开始录音">
              <span className="voice-capsule__btn-icon">🎙</span>
            </button>
          ) : (
            <button
              className={`voice-capsule__btn ${capsuleState === 'recording' ? 'voice-capsule__btn--stop' : 'voice-capsule__btn--record'}`}
              onClick={handleToggle}
              type="button"
              aria-label={capsuleState === 'recording' ? '停止录音' : '开始录音'}
              disabled={capsuleState === 'processing'}
            >
              <span className="voice-capsule__btn-icon">
                {capsuleState === 'recording' ? '⏹' : capsuleState === 'processing' ? '…' : '🎤'}
              </span>
            </button>
          )}
        </div>
      </div>
    </>
  );
}
