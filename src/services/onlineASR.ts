/**
 * 火山引擎在线流式 ASR 客户端（渲染进程）
 *
 * 通过 Electron IPC 代理 WebSocket 连接到火山引擎 Seed-ASR 2.0。
 * 16kHz Int16 PCM → 主进程 WebSocket → 火山引擎 → 流式文本回调。
 */

import type { OnlineASRResult } from '../types';

export interface OnlineASRConfig {
  apiKey: string;
  resourceId?: string;
  language: string;
  /** 收到流式结果时的回调 */
  onResult: (text: string, isFinal: boolean) => void;
  /** 错误回调 */
  onError: (message: string) => void;
}

export interface OnlineASRSession {
  /** 启动会话 */
  start(): Promise<void>;
  /** 发送 16kHz Int16 PCM 音频帧 */
  sendAudio(samples: Int16Array): Promise<void>;
  /** 停止会话（发送最后一帧并关闭连接） */
  stop(): Promise<void>;
  /** 会话是否活跃 */
  readonly active: boolean;
}

export function createOnlineASRSession(config: OnlineASRConfig): OnlineASRSession {
  const api = window.electronAPI;
  if (!api) {
    throw new Error('Electron API not available — online ASR requires Electron');
  }

  let sessionId: string | null = null;
  let active = false;
  const unsubs: (() => void)[] = [];

  async function start(): Promise<void> {
    if (active) return;

    sessionId = await api!.onlineASRStart({
      apiKey: config.apiKey,
      resourceId: config.resourceId || 'volc.seedasr.sauc.duration',
      language: config.language,
    });

    active = true;

    // Subscribe to streaming results
    const unsubResult = api!.onOnlineASRResult((result: OnlineASRResult) => {
      if (result.sessionId === sessionId) {
        config.onResult(result.text, result.isFinal);
      }
    });
    unsubs.push(unsubResult);

    // Subscribe to errors
    const unsubError = api!.onOnlineASRError((error: { sessionId: string; message: string }) => {
      if (error.sessionId === sessionId) {
        config.onError(error.message);
      }
    });
    unsubs.push(unsubError);
  }

  async function sendAudio(samples: Int16Array): Promise<void> {
    if (!active || !sessionId) return;
    await api!.onlineASRSendAudio(sessionId, samples);
  }

  async function stop(): Promise<void> {
    if (!active || !sessionId) return;
    active = false;

    // Unsubscribe all listeners
    unsubs.forEach((fn) => fn());
    unsubs.length = 0;

    await api!.onlineASRStop(sessionId);
    sessionId = null;
  }

  return {
    start,
    sendAudio,
    stop,
    get active() { return active; },
  };
}
