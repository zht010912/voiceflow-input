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

export default function useSpeechRecognition(): SpeechRecognitionState & SpeechRecognitionActions {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalTextRef = useRef('');
  const shouldRestartRef = useRef(false);

  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!createRecognition()) {
      setIsSupported(false);
      setError('当前浏览器不支持语音识别，请使用 Chrome 或 Edge');
    }
  }, []);

  const startListening = useCallback((lang: string) => {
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
        try {
          recognition.start();
        } catch {
          shouldRestartRef.current = false;
          setIsListening(false);
        }
      } else {
        setFinalTranscript(finalTextRef.current);
        setInterimTranscript('');
        setIsListening(false);
      }
    };

    try {
      recognition.start();
    } catch {
      setError('语音识别启动失败');
      return;
    }

    recognitionRef.current = recognition;
    setIsListening(true);
    setError(null);
    setFinalTranscript('');
    setInterimTranscript('');
  }, []);

  const stopListening = useCallback(() => {
    shouldRestartRef.current = false;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      shouldRestartRef.current = false;
      recognitionRef.current?.stop();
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
