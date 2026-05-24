import { useEffect, useRef, useCallback } from 'react';
import useSpeechRecognition from '@/hooks/useSpeechRecognition';
import { useAppDispatch } from '@/context/AppContext';

export default function VoiceRecorder() {
  const dispatch = useAppDispatch();
  const { isListening, isSupported, error, finalTranscript, interimTranscript, startListening, stopListening } = useSpeechRecognition();

  const prevFinalRef = useRef('');
  const prevListeningRef = useRef(false);

  // Sync final transcript to context (only append new text)
  useEffect(() => {
    if (finalTranscript && finalTranscript !== prevFinalRef.current) {
      const newText = finalTranscript.slice(prevFinalRef.current.length);
      if (newText) {
        dispatch({ type: 'APPEND_TRANSCRIPT', payload: newText });
      }
      prevFinalRef.current = finalTranscript;
    }
  }, [finalTranscript, dispatch]);

  // When recording starts (via button OR hotkey), clear context
  useEffect(() => {
    if (isListening && !prevListeningRef.current) {
      prevFinalRef.current = '';
      dispatch({ type: 'CLEAR_TRANSCRIPT' });
    }
    prevListeningRef.current = isListening;
  }, [isListening, dispatch]);

  // Sync interim transcript to context (replace)
  useEffect(() => {
    dispatch({ type: 'SET_INTERIM_TRANSCRIPT', payload: interimTranscript });
  }, [interimTranscript, dispatch]);

  // Sync recording state to context
  useEffect(() => {
    dispatch({ type: 'SET_IS_RECORDING', payload: isListening });
  }, [isListening, dispatch]);

  // Sync error to context
  useEffect(() => {
    if (error) {
      dispatch({ type: 'SET_ERROR', payload: error });
    }
  }, [error, dispatch]);

  const handleToggle = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  if (!isSupported) {
    return (
      <div className="recorder-section">
        <div className="unsupported-banner" role="alert">
          <span className="unsupported-icon" aria-hidden="true">&#9888;</span>
          <div>
            <p className="unsupported-title">浏览器不支持语音识别</p>
            <p className="unsupported-hint">请使用 <strong>Chrome</strong> 或 <strong>Edge</strong> 浏览器打开此页面</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="recorder-section">
      <button
        className={`record-btn ${isListening ? 'recording' : ''}`}
        onClick={handleToggle}
        aria-label={isListening ? '停止录音' : '开始录音'}
        type="button"
      >
        <span className="record-btn-icon" aria-hidden="true">
          {isListening ? '⏹' : '🎙'}
        </span>
        <span className="record-btn-text">
          {isListening ? '停止录音' : '开始录音'}
        </span>
      </button>
      {isListening && <span className="recording-indicator" aria-hidden="true" />}
    </div>
  );
}
