/** Electron IPC API 类型（由 preload.cjs 注入） */
export interface ElectronAPI {
  /** Send an audio segment (16000Hz Float32Array) to sherpa-onnx ASR for recognition */
  transcribeAudio(sampleRate: number, samples: Float32Array): Promise<string>;
  /** Speculative interim ASR: best-effort, never throws */
  transcribeInterim(sampleRate: number, samples: Float32Array): Promise<string>;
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
  /** Resize the Electron window (frameless mode). */
  setWindowSize(width: number, height: number): Promise<void>;
  /** Quit the application. */
  quitApp(): Promise<void>;
  /** Export transcript as Markdown or TXT file (opens system save dialog). */
  exportTranscript(payload: import('./index').ExportPayload): Promise<import('./index').ExportResult>;
  /** Get export settings (lastExportDir, defaultExportFormat). */
  getExportSettings(): Promise<{ lastExportDir?: string; defaultExportFormat?: string }>;
  /** Open file dialog and read an audio/video file. Video files return pre-extracted PCM samples (16kHz mono). */
  selectFile(): Promise<{ filePath: string; name: string; buffer?: ArrayBuffer; samples?: ArrayBuffer } | null>;
  /** ── Online ASR (Volcano Engine WebSocket proxy via main process) ── */
  /** Start an online streaming ASR session. Returns session id. */
  onlineASRStart(config: { apiKey: string; resourceId: string; language: string }): Promise<string>;
  /** Send an audio chunk (Int16Array PCM) to the online ASR session. */
  onlineASRSendAudio(sessionId: string, samples: Int16Array): Promise<void>;
  /** Stop the online ASR session and flush remaining audio. */
  onlineASRStop(sessionId: string): Promise<void>;
  /** Subscribe to online ASR streaming results. Returns unsubscribe function. */
  onOnlineASRResult(callback: (result: OnlineASRResult) => void): () => void;
  /** Subscribe to online ASR session errors. Returns unsubscribe function. */
  onOnlineASRError(callback: (error: { sessionId: string; message: string }) => void): () => void;
}

/** 在线 ASR 流式结果 */
export interface OnlineASRResult {
  sessionId: string;
  text: string;
  isFinal: boolean;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

/** ASR 引擎模式 */
export type ASRMode = 'online' | 'offline';

/** 语言模式 */
export type LanguageMode = 'zh-CN' | 'en-US' | 'mixed';

/** 场景模式 */
export type SceneMode = '通用' | '笔记' | '纪要' | '面试';

/** 历史会话 */
export interface HistorySession {
  id: string;
  date: string;
  preview: string;
  sentences: string[];
  duration: number;
  wordCount: number;
}

/** 导出格式 */
export type ExportFormat = 'markdown' | 'txt';

/** 导出请求 payload（renderer → main IPC） */
export interface ExportPayload {
  content: string;
  format: ExportFormat;
  language: LanguageMode;
  duration: number;
  wordCount: number;
  createdAt: string;
}

/** 导出结果（main → renderer IPC 响应） */
export interface ExportResult {
  success: boolean;
  canceled?: boolean;
  filePath?: string;
  error?: string;
}

/** 句子列表条目 */
export interface Sentence {
  id: string;
  text: string;
}

/** 全局应用状态 */
export interface AppState {
  /** 已确认的完整转录文本（由 sentences 拼接派生） */
  transcript: string;
  /** 逐句识别结果列表，每次 VAD 切句产生一条 */
  sentences: Sentence[];
  /** 当前临时识别文本（interim result） */
  interimTranscript: string;
  /** 当前语言模式 */
  language: LanguageMode;
  /** 是否正在录音 */
  isRecording: boolean;
  /** ASR 引擎模式 */
  asrMode: ASRMode;
  /** 浏览器是否支持语音识别 */
  isSupported: boolean;
  /** 错误信息 */
  error: string | null;
  /** 操作提示消息（2 秒自动消失） */
  statusMessage: string | null;
  /** 最近一次录音时长（秒） */
  duration: number;
}

/** 全局状态 Action */
export type AppAction =
  | { type: 'SET_TRANSCRIPT'; payload: string }
  | { type: 'APPEND_TRANSCRIPT'; payload: string }
  | { type: 'ADD_SENTENCE'; payload: Sentence }
  | { type: 'DELETE_SENTENCE'; payload: string }
  | { type: 'UPDATE_SENTENCE'; payload: { id: string; text: string } }
  | { type: 'SET_INTERIM_TRANSCRIPT'; payload: string }
  | { type: 'SET_LANGUAGE'; payload: LanguageMode }
  | { type: 'SET_IS_RECORDING'; payload: boolean }
  | { type: 'SET_IS_SUPPORTED'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_STATUS_MESSAGE'; payload: string }
  | { type: 'CLEAR_STATUS_MESSAGE' }
  | { type: 'SET_DURATION'; payload: number }
  | { type: 'SET_ASR_MODE'; payload: ASRMode }
  | { type: 'CLEAR_TRANSCRIPT' }
  | { type: 'RESET' };
