import { useState, useRef, useCallback, useEffect } from 'react';

interface SpeechRecognitionState {
  finalTranscript: string;
  interimTranscript: string;
  isListening: boolean;
  isSupported: boolean;
  error: string | null;
}

interface SpeechRecognitionActions {
  startListening: (lang: string) => void;
  stopListening: () => void;
}

// ── Web Speech API helpers ────────────────────────────────────────────

function getErrorMessage(errorType: string): string {
  switch (errorType) {
    case 'not-allowed':
      return '麦克风权限被拒绝，请在浏览器设置中允许麦克风访问';
    case 'audio-capture':
      return '未检测到麦克风设备，请检查麦克风连接';
    case 'network':
      return '语音识别网络连接失败，请检查网络';
    case 'service-not-allowed':
      return '当前环境不支持语音识别服务，请使用 Chrome 或 Edge';
    case 'language-not-supported':
      return '当前选择的语言不支持，请切换语言';
    default:
      return `语音识别出错: ${errorType}`;
  }
}

function createRecognition(): SpeechRecognition | null {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return null;
  return new Ctor();
}

// ── Hook ──────────────────────────────────────────────────────────────

export default function useSpeechRecognition(): SpeechRecognitionState & SpeechRecognitionActions {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalTextRef = useRef('');
  const shouldRestartRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef(false);

  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  useEffect(() => {
    if (isElectron) {
      setIsSupported(true);
    } else if (!createRecognition()) {
      setIsSupported(false);
      setError('当前浏览器不支持语音识别，请使用 Chrome 或 Edge');
    }
  }, [isElectron]);

  // ── Electron mode: getUserMedia + sherpa-onnx ──

  const startElectron = useCallback(async () => {
    abortRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (abortRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onerror = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setError('录音失败');
        setIsListening(false);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;

        if (abortRef.current || chunks.length === 0) return;

        try {
          const blob = new Blob(chunks, { type: mimeType });
          const arrayBuffer = await blob.arrayBuffer();
          const audioCtx = new AudioContext();
          const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

          const duration = audioBuffer.duration;
          const offlineCtx = new OfflineAudioContext(
            1,
            Math.ceil(16000 * duration),
            16000,
          );
          const source = offlineCtx.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(offlineCtx.destination);
          source.start();

          const resampled = await offlineCtx.startRendering();
          const samples = resampled.getChannelData(0);
          await audioCtx.close();

          const api = window.electronAPI;
          if (api) {
            const text = await api.transcribeAudio(16000, samples);
            setFinalTranscript(text);
          }
        } catch (err: any) {
          setError(err.message || '语音识别失败');
        }

        setIsListening(false);
      };

      recorder.start();
      setIsListening(true);
      setError(null);
      setFinalTranscript('');
      setInterimTranscript('');
    } catch (err: any) {
      if (err.name === 'NotAllowedError') {
        setError('麦克风权限被拒绝，请在系统设置中允许麦克风访问');
      } else if (err.name === 'NotFoundError') {
        setError('未检测到麦克风设备，请检查麦克风连接');
      } else {
        setError(err.message || '无法访问麦克风');
      }
    }
  }, []);

  const stopElectron = useCallback(() => {
    if (mediaStreamRef.current) {
      // Stop MediaRecorder by stopping tracks — this triggers recorder.onstop
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    } else {
      // Recorder hasn't started yet (permission dialog still open)
      abortRef.current = true;
      setIsListening(false);
    }
  }, []);

  // ── Web Speech API mode ──

  const startWeb = useCallback((lang: string) => {
    if (!createRecognition()) {
      setIsSupported(false);
      return;
    }

    recognitionRef.current?.stop();
    recognitionRef.current = null;

    const recognition = createRecognition()!;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang;

    finalTextRef.current = '';
    shouldRestartRef.current = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTextRef.current += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      setFinalTranscript(finalTextRef.current);
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      setError(getErrorMessage(event.error));
      shouldRestartRef.current = false;
      setIsListening(false);
    };

    recognition.onend = () => {
      if (shouldRestartRef.current) {
        try { recognition.start(); } catch {
          shouldRestartRef.current = false;
          setIsListening(false);
        }
      } else {
        setFinalTranscript(finalTextRef.current);
        setInterimTranscript('');
        setIsListening(false);
      }
    };

    try { recognition.start(); } catch {
      setError('语音识别启动失败');
      return;
    }

    recognitionRef.current = recognition;
    setIsListening(true);
    setError(null);
    setFinalTranscript('');
    setInterimTranscript('');
  }, []);

  const stopWeb = useCallback(() => {
    shouldRestartRef.current = false;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
  }, []);

  // ── Public interface ──

  const startListening = useCallback((lang: string) => {
    if (isElectron) {
      startElectron();
    } else {
      startWeb(lang);
    }
  }, [isElectron, startElectron, startWeb]);

  const stopListening = useCallback(() => {
    if (isElectron) {
      stopElectron();
    } else {
      stopWeb();
    }
  }, [isElectron, stopElectron, stopWeb]);

  useEffect(() => {
    return () => {
      abortRef.current = true;
      shouldRestartRef.current = false;
      recognitionRef.current?.stop();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return {
    finalTranscript,
    interimTranscript,
    isListening,
    isSupported,
    error,
    startListening,
    stopListening,
  };
}
