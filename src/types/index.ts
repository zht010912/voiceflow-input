/** Electron IPC API 类型（由 preload.cjs 注入） */
export interface ElectronAPI {
  /** Send an audio segment (16000Hz Float32Array) to sherpa-onnx ASR for recognition */
  transcribeAudio(sampleRate: number, samples: Float32Array): Promise<string>;
  /** Check if ASR engine is ready */
  getASRStatus(): Promise<{ ready: boolean }>;
  /** Type text into the currently active application (clipboard + Ctrl+V). Pass replaceLength to delete N chars before pasting (for LLM two-phase replacement). */
  typeText(text: string, replaceLength?: number): Promise<void>;
  /** Listen for F9 global hotkey press. Returns unsubscribe function. */
  onF9Pressed(callback: () => void): () => void;
  /** Notify main process of recording state change (updates taskbar overlay icon) */
  notifyRecordingState(isRecording: boolean): void;
  /** Set global hotkey (e.g. 'F9', 'F8') */
  setHotkey(hotkey: string): Promise<string>;
  /** Get current global hotkey */
  getHotkey(): Promise<string>;
  /** Read LLM API keys from .env file. Returns Record<keyName, value>. */
  readEnvConfig(): Promise<Record<string, string>>;
  /** Write a single key-value pair back to .env file. */
  writeEnvConfig(key: string, value: string): Promise<void>;
  /** Open .env file with system default text editor. */
  openEnvFile(): Promise<void>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

/** 语言模式 */
export type LanguageMode = 'zh-CN' | 'en-US' | 'mixed';

/** 场景模式（P1 阶段启用，P0 仅类型预留） */
export type AppMode = 'general' | 'note' | 'meeting' | 'interview';

/** 全局应用状态 */
export interface AppState {
  /** 已确认的完整转录文本 */
  transcript: string;
  /** 当前临时识别文本（interim result） */
  interimTranscript: string;
  /** 当前语言模式 */
  language: LanguageMode;
  /** 是否正在录音 */
  isRecording: boolean;
  /** 浏览器是否支持语音识别 */
  isSupported: boolean;
  /** 错误信息 */
  error: string | null;
  /** 操作提示消息（2 秒自动消失） */
  statusMessage: string | null;
}

/** 全局状态 Action */
export type AppAction =
  | { type: 'SET_TRANSCRIPT'; payload: string }
  | { type: 'APPEND_TRANSCRIPT'; payload: string }
  | { type: 'SET_INTERIM_TRANSCRIPT'; payload: string }
  | { type: 'SET_LANGUAGE'; payload: LanguageMode }
  | { type: 'SET_IS_RECORDING'; payload: boolean }
  | { type: 'SET_IS_SUPPORTED'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_STATUS_MESSAGE'; payload: string }
  | { type: 'CLEAR_STATUS_MESSAGE' }
  | { type: 'CLEAR_TRANSCRIPT' }
  | { type: 'RESET' };

/** 语音识别结果片段（用于历史记录，P1 启用） */
export interface TranscriptSegment {
  id: string;
  text: string;
  language: LanguageMode;
  timestamp: number;
}
