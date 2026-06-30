import { useState, useRef, useCallback, useEffect } from 'react';
import { applyStaticCorrection } from '../services/textCorrection';
import { applyPunctuation } from '../services/punctuation';
import { normalizeText } from '../services/textNormalizer';
import { getASRMode, getVolcanoAPIKey } from '../services/asrManager';
import { createOnlineASRSession } from '../services/onlineASR';
import type { LanguageMode } from '../types';

interface SpeechRecognitionState {
  finalTranscript: string;
  interimTranscript: string;
  isListening: boolean;
  isSupported: boolean;
  error: string | null;
}

interface SpeechRecognitionActions {
  startListening: (lang?: LanguageMode) => void;
  stopListening: () => void;
}

// ── Constants ────────────────────────────────────────────────────────

const SAMPLE_RATE = 16000;
const FRAME_SIZE = 512;
const MIN_SPEECH_THRESHOLD = 0.010;
const SPEECH_START_RATIO = 4.0;
const SPEECH_END_RATIO = 1.8;
const CALIBRATION_FRAMES = 20;  // ~0.64s at 512 samples @ 16kHz
const TAIL_TRIM_FRAMES = 4;
const MIN_SPEECH_FRAMES = 10;
const PRE_SPEECH_BUFFER = 4;
const SPEECH_ONSET_FRAMES = 3;
const MAX_SEGMENT_FRAMES = 250;  // ~8s max per segment, prevents ASR context overflow from AI reading
const OVERLAP_FRAMES = 16;       // ~0.5s cross-boundary overlap, prevents word loss at force-cut edges

const VAD_SENSITIVITY_KEY = 'voiceflow_vad_sensitivity';

function getSilenceCutFrames(): number {
  const level = typeof localStorage !== 'undefined'
    ? localStorage.getItem(VAD_SENSITIVITY_KEY) || '中'
    : '中';
  if (level === '快') return 8;
  if (level === '慢') return 14;
  return 10;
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

// ── RMS energy-based VAD ──────────────────────────────────────────────

function computeRMS(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

// ── Module-level noise floor cache (avoids recalibration on subsequent recordings) ──
let cachedNoiseFloor = 0;

// ── Hook ──────────────────────────────────────────────────────────────

export default function useSpeechRecognition(): SpeechRecognitionState & SpeechRecognitionActions {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalTextRef = useRef('');
  const shouldRestartRef = useRef(false);
  const abortRef = useRef(false);
  const flushRef = useRef<(() => Promise<void>) | null>(null);

  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;
  const isListeningRef = useRef(false);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    if (isElectron) {
      setIsSupported(true);
    } else if (!createRecognition()) {
      setIsSupported(false);
      setError('当前浏览器不支持语音识别，请使用 Chrome 或 Edge');
    }
  }, [isElectron]);

  // ── Electron mode: AudioContext + RMS VAD + sherpa-onnx ASR ─────────

  const startElectron = useCallback(async () => {
    abortRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      });
      if (abortRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const SILENCE_CUT = getSilenceCutFrames();
      const noiseSamples: number[] = [];
      let noiseFloor = 0;
      let startThreshold = MIN_SPEECH_THRESHOLD;
      let endThreshold = MIN_SPEECH_THRESHOLD * 0.6;
      let calibrated = false;
      const segmentChunks: Float32Array[] = [];
      const preSpeechBuffer: Float32Array[] = [];
      const onsetBuffer: Float32Array[] = [];
      let silenceCounter = 0;
      let speechFrames = 0;
      let onsetCounter = 0;
      let isSpeaking = false;
      let pendingCount = 0;
      let specPending = false;
      let speechEpoch = 0;
      const SPEC_INTERVAL = 12;
      let specFrameCount = 0;

      function processFrame(frame: Float32Array) {
        const rms = computeRMS(frame);

        // Pre-speech ring buffer (always maintained)
        preSpeechBuffer.push(frame);
        if (preSpeechBuffer.length > PRE_SPEECH_BUFFER) preSpeechBuffer.shift();

        // ── Calibration phase ──────────────────────────────────────────
        if (!calibrated) {
          // Reuse cached noise floor from previous recording (same session)
          if (cachedNoiseFloor > 0) {
            noiseFloor = cachedNoiseFloor;
            startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
            endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
            calibrated = true;
          } else {
            noiseSamples.push(rms);
            if (noiseSamples.length >= 4) {
              const noiseAvg = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
              if (rms > noiseAvg * 5) {
                // Speech detected — finalize calibration early with existing samples
                noiseFloor = noiseAvg;
                startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
                endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
                calibrated = true;
                cachedNoiseFloor = noiseFloor;
                // Fall through — process this frame as speech onset
              }
            }
            if (!calibrated && noiseSamples.length >= CALIBRATION_FRAMES) {
              noiseFloor = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
              startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
              endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
              calibrated = true;
              cachedNoiseFloor = noiseFloor;
            }
          }
          if (!calibrated) return;
        }

        // ── Adaptive noise baseline (EMA, updates only when silent) ────
        if (!isSpeaking && onsetCounter === 0) {
          noiseFloor = noiseFloor * 0.95 + rms * 0.05;
          startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
          endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
        }

        // ── Speech onset detection with debounce ────────────────────────
        if (rms > startThreshold) {
          if (!isSpeaking) {
            onsetCounter++;
            onsetBuffer.push(frame);
            if (onsetBuffer.length > SPEECH_ONSET_FRAMES) onsetBuffer.shift();

            if (onsetCounter >= SPEECH_ONSET_FRAMES) {
              // Confirmed speech onset
              isSpeaking = true;
              speechEpoch++;
              specFrameCount = 0;
              specPending = false;
              segmentChunks.length = 0;
              // preSpeechBuffer tail overlaps with onsetBuffer — exclude to avoid duplication
              const preOnsetFrames = preSpeechBuffer.slice(0, -onsetBuffer.length);
              if (preOnsetFrames.length > 0) segmentChunks.push(...preOnsetFrames);
              segmentChunks.push(...onsetBuffer);
              speechFrames = preOnsetFrames.length + onsetBuffer.length;
              silenceCounter = 0;
              onsetCounter = 0;
              onsetBuffer.length = 0;
              setInterimTranscript('...');
            }
          } else {
            silenceCounter = 0;
            speechFrames++;
            segmentChunks.push(frame);

            // ── Max segment duration force-cut (prevents ASR truncation during continuous speech / AI reading) ──
            if (speechFrames >= MAX_SEGMENT_FRAMES) {
              isSpeaking = false;
              speechEpoch++;
              const tailFrames = Math.min(OVERLAP_FRAMES, segmentChunks.length - MIN_SPEECH_FRAMES);
              const speechChunks = tailFrames > 0 ? segmentChunks.slice(0, -tailFrames) : segmentChunks.slice();
              const overlapChunks = tailFrames > 0 ? segmentChunks.slice(-tailFrames) : [];

              const totalLen = speechChunks.reduce((s, c) => s + c.length, 0);
              if (totalLen > 0) {
                const segment = new Float32Array(totalLen);
                let off = 0;
                for (const c of speechChunks) { segment.set(c, off); off += c.length; }
                pendingCount++;
                const textPromise = window.electronAPI!.transcribeAudio(SAMPLE_RATE, segment);
                if (textPromise) {
                  textPromise.then((text: string) => {
                    if (text) {
                      const staticResult = applyStaticCorrection(text);
                      const phase1Text = normalizeText(applyPunctuation(staticResult.corrected));
                      finalTextRef.current += phase1Text;
                      setFinalTranscript(finalTextRef.current);
                      window.electronAPI!.typeText(phase1Text);
                    }
                  }).catch((err: any) => {
                    setError(err.message || '识别失败');
                  }).finally(() => {
                    pendingCount--;
                    if (pendingCount === 0) setInterimTranscript('');
                  });
                }
              }

              // Preserve overlap for next segment
              segmentChunks.length = 0;
              if (overlapChunks.length > 0) segmentChunks.push(...overlapChunks);
              silenceCounter = 0;
              speechFrames = overlapChunks.length;

              // Reset noise floor so next speech onset is detectable
              noiseFloor = Math.max(noiseFloor * 0.5, 0.001);
              startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
              endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
              return;
            }
            specFrameCount++;
            if (specFrameCount >= SPEC_INTERVAL && !specPending && segmentChunks.length > MIN_SPEECH_FRAMES * 2) {
              specFrameCount = 0;
              specPending = true;
              const myEpoch = speechEpoch;
              const totalLen = segmentChunks.reduce((s, c) => s + c.length, 0);
              const snapshot = new Float32Array(totalLen);
              let off = 0;
              for (const c of segmentChunks) { snapshot.set(c, off); off += c.length; }
              window.electronAPI!.transcribeInterim(SAMPLE_RATE, snapshot)
                .then((specText) => {
                  if (specText && isSpeaking && myEpoch === speechEpoch) {
                    setInterimTranscript(applyStaticCorrection(specText).corrected);
                  }
                  specPending = false;
                })
                .catch(() => { specPending = false; });
            }
          }
        } else {
          // Below threshold
          if (!isSpeaking && onsetCounter > 0) {
            // Onset check failed — reset, discard noise pulse
            onsetCounter = 0;
            onsetBuffer.length = 0;
          }

          if (isSpeaking) {
            silenceCounter++;
            segmentChunks.push(frame);

            if (silenceCounter >= SILENCE_CUT && rms < endThreshold && speechFrames >= MIN_SPEECH_FRAMES) {
              isSpeaking = false;

              const trimFrames = Math.min(silenceCounter, TAIL_TRIM_FRAMES);
              const speechChunks = segmentChunks.slice(0, -trimFrames);
              const totalLen = speechChunks.reduce((s, c) => s + c.length, 0);
              if (totalLen === 0) {
                segmentChunks.length = 0;
                silenceCounter = 0;
                speechFrames = 0;
                return;
              }
              const segment = new Float32Array(totalLen);
              let offset = 0;
              for (const c of speechChunks) {
                segment.set(c, offset);
                offset += c.length;
              }

              pendingCount++;
              window.electronAPI!.transcribeAudio(SAMPLE_RATE, segment)
                .then((text) => {
                  if (text) {
                    const staticResult = applyStaticCorrection(text);
                    const phase1Text = normalizeText(applyPunctuation(staticResult.corrected));
                    finalTextRef.current += phase1Text;
                    setFinalTranscript(finalTextRef.current);
                    window.electronAPI!.typeText(phase1Text);
                  }
                })
                .catch((err: any) => {
                  setError(err.message || '识别失败');
                })
                .finally(() => {
                  pendingCount--;
                  if (pendingCount === 0) setInterimTranscript('');
                });

              segmentChunks.length = 0;
              silenceCounter = 0;
              speechFrames = 0;

              // Reset noise floor so next speech onset is detectable
              noiseFloor = Math.max(noiseFloor * 0.5, 0.001);
              startThreshold = Math.max(noiseFloor * SPEECH_START_RATIO, MIN_SPEECH_THRESHOLD);
              endThreshold = Math.max(noiseFloor * SPEECH_END_RATIO, MIN_SPEECH_THRESHOLD * 0.6);
            }
          }
        }
      }

      // ── Flush remaining speech on stop (avoids tail loss) ─────────
      flushRef.current = async () => {
        if (!isSpeaking || segmentChunks.length === 0) return;
        isSpeaking = false;
        const totalLen = segmentChunks.reduce((s, c) => s + c.length, 0);
        if (totalLen > 0) {
          const segment = new Float32Array(totalLen);
          let off = 0;
          for (const c of segmentChunks) { segment.set(c, off); off += c.length; }
          pendingCount++;
          try {
            const text = await window.electronAPI!.transcribeAudio(SAMPLE_RATE, segment);
            if (text) {
              const staticResult = applyStaticCorrection(text);
              const phase1Text = normalizeText(applyPunctuation(staticResult.corrected));
              finalTextRef.current += phase1Text;
              setFinalTranscript(finalTextRef.current);
              window.electronAPI!.typeText(phase1Text);
            }
          } catch (err: any) {
            setError(err.message || '识别失败');
          } finally {
            pendingCount--;
          }
        }
        segmentChunks.length = 0;
        setInterimTranscript('');

        // Wait up to 2s for in-flight ASR to settle
        const deadline = Date.now() + 2000;
        while (pendingCount > 0 && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 50));
        }
      };

      // ── Wire audio: try AudioWorklet → fall back to ScriptProcessor ──
      try {
        const workletUrl = new URL('./audio-processor.worklet.js', window.location.href).href;
        await audioCtx.audioWorklet.addModule(workletUrl);
        const workletNode = new AudioWorkletNode(audioCtx, 'audio-processor');
        workletNode.port.onmessage = (e: MessageEvent) => {
          if (abortRef.current) return;
          processFrame(e.data.samples);
        };
        source.connect(workletNode);
        workletNode.connect(audioCtx.destination);
      } catch {
        const processor = audioCtx.createScriptProcessor(FRAME_SIZE, 1, 1);
        processor.onaudioprocess = (e: AudioProcessingEvent) => {
          if (abortRef.current) return;
          processFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
        };
        source.connect(processor);
        processor.connect(audioCtx.destination);
      }

      setIsListening(true);
      setError(null);
      setFinalTranscript('');
      setInterimTranscript('');
      finalTextRef.current = '';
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

  const stopElectron = useCallback(async () => {
    // Flush remaining speech segment before tearing down
    if (flushRef.current) {
      await flushRef.current();
      flushRef.current = null;
    }

    abortRef.current = true;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }

    setIsListening(false);
  }, []);

  // ── Float32 → Int16 conversion (for online ASR) ────────────────────

  function float32ToInt16(floatSamples: Float32Array): Int16Array {
    const intSamples = new Int16Array(floatSamples.length);
    for (let i = 0; i < floatSamples.length; i++) {
      const s = Math.max(-1, Math.min(1, floatSamples[i]));
      intSamples[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return intSamples;
  }

  // ── Electron online mode: AudioContext → streaming WebSocket ASR ───

  const startElectronOnline = useCallback(async () => {
    abortRef.current = false;

    try {
      const apiKey = await getVolcanoAPIKey();
      if (!apiKey) {
        setError('请先在设置中配置火山引擎 API Key');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
        },
      });
      if (abortRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const audioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
      audioCtxRef.current = audioCtx;

      // Start online ASR session
      const session = createOnlineASRSession({
        apiKey,
        language: 'zh-CN',
        onResult: (text: string, isFinal: boolean) => {
          if (isFinal) {
            // bigmodel_async returns cumulative full text — replace, not append
            const staticResult = applyStaticCorrection(text);
            const processed = normalizeText(applyPunctuation(staticResult.corrected));
            const prevLen = finalTextRef.current.length;
            finalTextRef.current = processed;
            setFinalTranscript(processed);
            setInterimTranscript('');
            if (isElectron && processed) {
              window.electronAPI!.typeText(processed, prevLen || 0);
            }
          } else {
            // Interim result — show live preview
            setInterimTranscript(text);
          }
        },
        onError: (message: string) => {
          setError(message);
        },
      });

      await session.start();

      // Store session ref for cleanup
      const sessionRef = { current: session };

      const source = audioCtx.createMediaStreamSource(stream);

      // ── Wire audio: try AudioWorklet → fall back to ScriptProcessor ──
      try {
        const workletUrl = new URL('./audio-processor.worklet.js', window.location.href).href;
        await audioCtx.audioWorklet.addModule(workletUrl);
        const workletNode = new AudioWorkletNode(audioCtx, 'audio-processor');
        workletNode.port.onmessage = (e: MessageEvent) => {
          if (abortRef.current) return;
          const intSamples = float32ToInt16(e.data.samples);
          sessionRef.current.sendAudio(intSamples);
        };
        source.connect(workletNode);
        workletNode.connect(audioCtx.destination);
      } catch {
        const processor = audioCtx.createScriptProcessor(FRAME_SIZE, 1, 1);
        processor.onaudioprocess = (e: AudioProcessingEvent) => {
          if (abortRef.current) return;
          const floatSamples = new Float32Array(e.inputBuffer.getChannelData(0));
          const intSamples = float32ToInt16(floatSamples);
          sessionRef.current.sendAudio(intSamples);
        };
        source.connect(processor);
        processor.connect(audioCtx.destination);
      }

      setIsListening(true);
      setError(null);
      setFinalTranscript('');
      setInterimTranscript('');
      finalTextRef.current = '';

      // Store session for cleanup in stop
      flushRef.current = async () => {
        await sessionRef.current.stop();
      };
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

  const stopElectronOnline = useCallback(async () => {
    abortRef.current = true;

    if (flushRef.current) {
      await flushRef.current();
      flushRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }

    setIsListening(false);
  }, []);

  // ── F9 hotkey listener ─────────────────────────────────────────────
  useEffect(() => {
    if (!isElectron) return;

    const unsub = window.electronAPI!.onF9Pressed(() => {
      const mode = getASRMode();
      if (isListeningRef.current) {
        if (mode === 'online') stopElectronOnline();
        else stopElectron();
      } else {
        if (mode === 'online') startElectronOnline();
        else startElectron();
      }
    });

    return unsub;
  }, [isElectron, startElectron, stopElectron, startElectronOnline, stopElectronOnline]);

  // ── Notify main of recording state (overlay icon) ───────────────────
  useEffect(() => {
    if (!isElectron) return;
    window.electronAPI!.notifyRecordingState(isListening);
  }, [isListening, isElectron]);

  // ── Web Speech API mode ─────────────────────────────────────────────

  const startWeb = useCallback((lang: LanguageMode = 'zh-CN') => {
    if (!createRecognition()) {
      setIsSupported(false);
      return;
    }

    recognitionRef.current?.stop();
    recognitionRef.current = null;

    const recognition = createRecognition()!;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang === 'mixed' ? 'zh-CN' : lang;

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

  // ── Public interface ────────────────────────────────────────────────

  const startListening = useCallback((lang: LanguageMode = 'zh-CN') => {
    if (isElectron) {
      const mode = getASRMode();
      if (mode === 'online') {
        startElectronOnline();
      } else {
        startElectron();
      }
    } else {
      startWeb(lang);
    }
  }, [isElectron, startElectron, startElectronOnline, startWeb]);

  const stopListening = useCallback(() => {
    if (isElectron) {
      const mode = getASRMode();
      if (mode === 'online') {
        stopElectronOnline();
      } else {
        stopElectron();
      }
    } else {
      stopWeb();
    }
  }, [isElectron, stopElectron, stopElectronOnline, stopWeb]);

  useEffect(() => {
    return () => {
      abortRef.current = true;
      shouldRestartRef.current = false;
      recognitionRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close();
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
