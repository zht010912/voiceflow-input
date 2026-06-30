/**
 * ASR 模式管理器 — 统一在线/离线 ASR 接口
 *
 * 不处理音频采集和 VAD（留在 useSpeechRecognition），
 * 只负责根据当前模式路由 ASR 请求。
 */

import type { ASRMode } from '../types';
import { createOnlineASRSession, type OnlineASRSession } from './onlineASR';

const ASR_MODE_KEY = 'voiceflow_asr_mode';
const VOLCANO_KEY_ENV = 'VITE_VOLCANO_ASR_KEY';

/** 获取持久化的 ASR 模式（默认 online） */
export function getASRMode(): ASRMode {
  try {
    const stored = localStorage.getItem(ASR_MODE_KEY);
    if (stored === 'offline' || stored === 'online') return stored;
  } catch { /* ignore */ }
  return 'online';
}

/** 保存 ASR 模式到 localStorage */
export function setASRMode(mode: ASRMode): void {
  localStorage.setItem(ASR_MODE_KEY, mode);
}

/** 获取火山引擎 API Key（从 Electron IPC 或 localStorage） */
export async function getVolcanoAPIKey(): Promise<string> {
  // Try Electron IPC first (reads from .env file)
  if (window.electronAPI) {
    try {
      const envConfig = await window.electronAPI.readEnvConfig();
      if (envConfig[VOLCANO_KEY_ENV]) return envConfig[VOLCANO_KEY_ENV];
    } catch { /* fall through */ }
  }
  // Fallback: check localStorage
  try {
    return localStorage.getItem(VOLCANO_KEY_ENV) || '';
  } catch {
    return '';
  }
}

/** 在线 ASR 会话配置 */
export interface OnlineSessionConfig {
  apiKey: string;
  resourceId?: string;
  language: string;
  onResult: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
}

/** 创建在线 ASR 会话（内部调用 createOnlineASRSession） */
export function startOnlineSession(config: OnlineSessionConfig): OnlineASRSession {
  return createOnlineASRSession({
    apiKey: config.apiKey,
    resourceId: config.resourceId,
    language: config.language,
    onResult: config.onResult,
    onError: config.onError,
  });
}

/** 检查是否可以使用在线模式（已配置 API Key） */
export async function isOnlineAvailable(): Promise<boolean> {
  const key = await getVolcanoAPIKey();
  return key.length > 0;
}

/** 保存火山引擎 API Key */
export async function saveVolcanoAPIKey(key: string): Promise<void> {
  // Save to localStorage as fallback
  try { localStorage.setItem(VOLCANO_KEY_ENV, key); } catch { /* ignore */ }
  // Save to .env via IPC
  if (window.electronAPI) {
    try {
      await window.electronAPI.writeEnvConfig(VOLCANO_KEY_ENV, key);
    } catch { /* ignore */ }
  }
}
