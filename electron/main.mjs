import { app, BrowserWindow, ipcMain, globalShortcut, clipboard, nativeImage, dialog, Tray, Menu } from 'electron';
import { execSync, spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In production, ffmpeg-static is unpacked to the real filesystem.
// require('ffmpeg-static') returns an ASAR-internal path which spawn() cannot execute.
const ffmpegPath = process.env.VITE_DEV_SERVER_URL
  ? require('ffmpeg-static')
  : path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');
const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'mkv', 'avi'];

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// ── ASR state ─────────────────────────────────────────────────────────
let recognizer = null;
let asrReady = false;

function initASR() {
  try {
    const sherpa_onnx = require('sherpa-onnx');
    const modelDir = path.join(__dirname, '..', 'vendor', 'sherpa-onnx',
      'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');

    const config = {
      modelConfig: {
        senseVoice: {
          model: path.join(modelDir, 'model.int8.onnx'),
          language: '',
          useInverseTextNormalization: 1,
        },
        tokens: path.join(modelDir, 'tokens.txt'),
      },
    };

    recognizer = sherpa_onnx.createOfflineRecognizer(config);
    asrReady = true;
    console.log('[VoiceFlow] sherpa-onnx SenseVoice model loaded');
  } catch (err) {
    console.error('[VoiceFlow] Failed to initialize ASR:', err.message);
    asrReady = false;
  }
}

// ── Window ────────────────────────────────────────────────────────────
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 728,
    height: 152,
    minWidth: 360,
    minHeight: 140,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    autoHideMenuBar: true,
    resizable: false,
    skipTaskbar: false,
    title: 'VoiceFlow',
    icon: path.join(__dirname, '../public/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (DEV_URL) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    if (!forceQuit) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

// ── Red dot overlay icon (Windows only) ──────────────────────────────
let redDotIcon = null;

function initOverlayIcon() {
  if (process.platform !== 'win32') return;
  try {
    const size = 16;
    const buf = Buffer.alloc(size * size * 4, 0);
    const cx = 7.5, cy = 7.5, r = 6.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx, dy = y - cy;
        if (Math.sqrt(dx * dx + dy * dy) <= r) {
          const idx = (y * size + x) * 4;
          buf[idx] = 239; buf[idx + 1] = 68; buf[idx + 2] = 68; buf[idx + 3] = 255;
        }
      }
    }
    redDotIcon = nativeImage.createFromBuffer(buf, { width: size, height: size });
  } catch { /* non-critical, skip overlay icon */ }
}

// ── System tray ───────────────────────────────────────────────────────
let tray = null;
let forceQuit = false;

function createTrayIcon() {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4, 0);
  const cx = 7.5, cy = 7.5, r = 6.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      if (Math.sqrt(dx * dx + dy * dy) <= r) {
        const idx = (y * size + x) * 4;
        buf[idx] = 129; buf[idx + 1] = 140; buf[idx + 2] = 248; buf[idx + 3] = 255;
      }
    }
  }
  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

function initTray() {
  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip('VoiceFlow');
    const contextMenu = Menu.buildFromTemplate([
      {
        label: '显示窗口',
        click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } },
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => { forceQuit = true; app.quit(); },
      },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
    });
    // Windows single-click toggles visibility
    if (process.platform === 'win32') {
      tray.on('click', () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) { mainWindow.hide(); } else { mainWindow.show(); mainWindow.focus(); }
      });
    }
  } catch (err) {
    console.error('[VoiceFlow] Failed to initialize tray:', err.message);
  }
}

// ── Global hotkey ─────────────────────────────────────────────────────
let currentHotkey = 'F9';

function registerHotkey(hotkey) {
  try {
    globalShortcut.register(hotkey, () => {
      if (mainWindow) {
        mainWindow.webContents.send('f9-pressed');
      }
    });
    currentHotkey = hotkey;
    console.log(`[VoiceFlow] Hotkey ${hotkey} registered`);
  } catch (err) {
    console.error(`[VoiceFlow] Failed to register hotkey ${hotkey}:`, err.message);
  }
}

function unregisterCurrentHotkey() {
  try {
    globalShortcut.unregister(currentHotkey);
  } catch { /* ignore */ }
}

// ── IPC: ASR ──────────────────────────────────────────────────────────
ipcMain.handle('transcribe-audio', async (_event, sampleRate, samples) => {
  if (!asrReady || !recognizer) {
    throw new Error('ASR engine not ready');
  }

  const arr = new Float32Array(samples);
  const stream = recognizer.createStream();
  stream.acceptWaveform(sampleRate || 16000, arr);
  recognizer.decode(stream);
  const text = recognizer.getResult(stream).text;
  stream.free();
  return text;
});

ipcMain.handle('get-asr-status', async () => {
  return { ready: asrReady };
});

// ── IPC: File import for offline transcription ─────────────────────
function extractAudio(filePath) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-i', filePath,
      '-vn',
      '-f', 'f32le',
      '-ar', '16000',
      '-ac', '1',
      '-nostats',
      '-loglevel', 'error',
      'pipe:1',
    ]);

    const chunks = [];
    ffmpeg.stdout.on('data', (chunk) => chunks.push(chunk));
    ffmpeg.stderr.on('data', (d) => console.error('[FFmpeg]', d.toString()));
    ffmpeg.on('close', (code) => {
      if (code !== 0) return reject(new Error('FFmpeg 提取音轨失败'));
      const buf = Buffer.concat(chunks);
      resolve(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    });
    ffmpeg.on('error', reject);
  });
}

ipcMain.handle('select-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '导入音视频文件',
    filters: [
      { name: '音视频文件', extensions: ['mp3','wav','m4a','ogg','flac','mp4','webm','mov','mkv','avi'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).slice(1).toLowerCase();

  if (VIDEO_EXTENSIONS.includes(ext)) {
    const samples = await extractAudio(filePath);
    return { filePath, name: path.basename(filePath), samples };
  }

  const buffer = await fs.promises.readFile(filePath);
  return {
    filePath,
    name: path.basename(filePath),
    buffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  };
});

// ── IPC: Speculative interim ASR (non-throwing, best-effort) ──────────
ipcMain.handle('transcribe-interim', async (_event, sampleRate, samples) => {
  if (!asrReady || !recognizer) return '';
  try {
    const arr = new Float32Array(samples);
    const stream = recognizer.createStream();
    stream.acceptWaveform(sampleRate || 16000, arr);
    recognizer.decode(stream);
    const text = recognizer.getResult(stream).text;
    stream.free();
    return text || '';
  } catch { return ''; }
});

// ── IPC: Type text into active window ─────────────────────────────────
ipcMain.handle('type-text', async (_event, text, replaceLength = 0) => {
  if (!text) return;

  const prev = clipboard.readText();
  clipboard.writeText(text);

  try {
    if (process.platform === 'win32') {
      let keys = '';
      if (replaceLength > 0) {
        keys += `{BACKSPACE ${replaceLength}}`;
      }
      keys += '^v';
      const ps = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${keys}')`;
      execSync(`powershell -NoProfile -Command "${ps}"`, { timeout: 3000 });
    } else if (process.platform === 'darwin') {
      if (replaceLength > 0) {
        // Press Delete (backspace) replaceLength times to erase preceding chars
        const deleteScript = `
          tell application "System Events"
            repeat ${replaceLength} times
              key code 51
            end repeat
          end tell`;
        execSync(`osascript -e '${deleteScript}'`, { timeout: 3000 });
      }
      // Paste from clipboard (Cmd+V)
      execSync(`osascript -e 'tell application "System Events" to keystroke "v" using command down'`, { timeout: 3000 });
    }
  } catch (err) {
    console.error('[VoiceFlow] type-text failed:', err.message);
  }

  setTimeout(() => {
    clipboard.writeText(prev);
  }, 150);
});

// ── IPC: Recording state → overlay icon (Windows only) ───────────────
ipcMain.on('recording-state-changed', (_event, isRecording) => {
  if (!mainWindow || process.platform !== 'win32' || !redDotIcon) return;
  if (isRecording) {
    mainWindow.setOverlayIcon(redDotIcon, '录音中');
  } else {
    mainWindow.setOverlayIcon(null, '');
  }
});

// ── IPC: Hotkey config ────────────────────────────────────────────────
ipcMain.handle('set-hotkey', async (_event, hotkey) => {
  unregisterCurrentHotkey();
  registerHotkey(hotkey);
  return currentHotkey;
});

ipcMain.handle('get-hotkey', async () => {
  return currentHotkey;
});

// ── IPC: Window size ──────────────────────────────────────────────────
ipcMain.handle('set-window-size', async (_event, width, height) => {
  if (mainWindow) {
    mainWindow.setSize(width, height);
  }
});

// ── IPC: Quit app ──────────────────────────────────────────────────────
ipcMain.handle('quit-app', async () => {
  app.quit();
});

// ── IPC: Env config ────────────────────────────────────────────────────
const ENV_PATH = process.env.VITE_DEV_SERVER_URL
  ? path.join(__dirname, '..', '.env')
  : path.join(app.getPath('userData'), '.env');
const ENV_KEY_PREFIX = 'VITE_';

function parseEnvFile(content) {
  const result = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx < 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (key.startsWith(ENV_KEY_PREFIX)) {
      result[key] = value;
    }
  }
  return result;
}

ipcMain.handle('read-env-config', async () => {
  try {
    if (!fs.existsSync(ENV_PATH)) return {};
    const content = fs.readFileSync(ENV_PATH, 'utf-8');
    return parseEnvFile(content);
  } catch (err) {
    console.error('[VoiceFlow] Failed to read .env:', err.message);
    return {};
  }
});

ipcMain.handle('write-env-config', async (_event, key, value) => {
  try {
    let lines = [];
    if (fs.existsSync(ENV_PATH)) {
      lines = fs.readFileSync(ENV_PATH, 'utf-8').split(/\r?\n/);
    }
    let found = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trimStart().startsWith(key + '=')) {
        lines[i] = key + '=' + value;
        found = true;
        break;
      }
    }
    if (!found) {
      lines.push('');
      lines.push(key + '=' + value);
    }
    fs.writeFileSync(ENV_PATH, lines.join('\n'), 'utf-8');
  } catch (err) {
    console.error('[VoiceFlow] Failed to write .env:', err.message);
    throw err;
  }
});

// ── IPC: Export settings (settings.json in userData) ──────────────────
const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');

function readSettings() {
  try {
    if (!fs.existsSync(SETTINGS_PATH)) return {};
    return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
  } catch { return {}; }
}

function writeSettings(partial) {
  const current = readSettings();
  const merged = { ...current, ...partial };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(merged, null, 2), 'utf-8');
}

ipcMain.handle('get-export-settings', async () => {
  return readSettings();
});

ipcMain.handle('export-transcript', async (_event, payload) => {
  if (!payload || !payload.content) {
    return { success: false, error: '内容为空' };
  }

  const settings = readSettings();
  const defaultDir = settings.lastExportDir
    || path.join(app.getPath('documents'), 'VoiceFlow');

  const ext = payload.format === 'markdown' ? 'md' : 'txt';
  const dateStr = formatExportDate(new Date());
  const defaultName = `VoiceFlow_${dateStr}.${ext}`;

  const result = await dialog.showSaveDialog({
    title: '导出语音记录',
    defaultPath: path.join(defaultDir, defaultName),
    filters: [
      {
        name: payload.format === 'markdown' ? 'Markdown' : '文本文件',
        extensions: [ext],
      },
    ],
  });

  if (result.canceled) {
    return { success: false, canceled: true };
  }

  try {
    const dir = path.dirname(result.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const content = payload.format === 'markdown'
      ? generateMarkdownContent(payload)
      : generateTxtContent(payload);
    fs.writeFileSync(result.filePath, content, 'utf-8');

    writeSettings({ lastExportDir: dir });

    return { success: true, filePath: result.filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function formatExportDate(d) {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${day}_${h}-${mi}`;
}

function languageLabel(mode) {
  switch (mode) {
    case 'zh-CN': return '中文';
    case 'en-US': return 'English';
    case 'mixed': return '中英混合';
    default: return mode || '未知';
  }
}

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDatetime(isoString) {
  const d = new Date(isoString);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${day} ${h}:${mi}`;
}

function generateMarkdownContent(payload) {
  const lines = [
    '# VoiceFlow 语音记录',
    '',
    `- 时间：${formatDatetime(payload.createdAt)}`,
    `- 识别语言：${languageLabel(payload.language)}`,
    `- 录音时长：${formatDuration(payload.duration || 0)}`,
    `- 字数：${payload.wordCount || 0}`,
    '',
    '## 内容',
    '',
    payload.content,
  ];
  return lines.join('\n');
}

function generateTxtContent(payload) {
  const lines = [
    'VoiceFlow 语音记录',
    `时间：${formatDatetime(payload.createdAt)}`,
    `识别语言：${languageLabel(payload.language)}`,
    `录音时长：${formatDuration(payload.duration || 0)}`,
    `字数：${payload.wordCount || 0}`,
    '',
    payload.content,
  ];
  return lines.join('\n');
}

// ── IPC: Online ASR (Volcano Engine WebSocket proxy) ──────────────────

const onlineASRSessions = new Map(); // sessionId → { ws, config }

function buildOnlineASRHeader(msgType, payloadSize, isLast = false) {
  const header = Buffer.alloc(4);
  // Protocol version (4bit) = 1, Header size (4bit) = 1
  header[0] = 0x11;
  // Message type (4bit): 1=full client request, 2=audio only
  // Message type flags (4bit): 0=none, 3=last package
  const typeVal = msgType === 'request' ? 0x10 : 0x20;
  const flags = isLast ? 0x03 : 0x00;
  header[1] = typeVal | flags;
  // Serialization (4bit) = 1 (JSON), Compression (4bit) = 0 (none)
  header[2] = 0x10;
  header[3] = 0x00;
  // Payload size (4 bytes, big-endian uint32)
  const sizeBuf = Buffer.alloc(4);
  sizeBuf.writeUInt32BE(payloadSize, 0);
  return Buffer.concat([header, sizeBuf]);
}

function parseOnlineASRResponse(data) {
  try {
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    // Find first '{' — skip variable-length binary header
    const start = buf.indexOf(0x7B); // '{' = 0x7B
    if (start < 0) return null;
    const json = buf.subarray(start).toString('utf-8');
    return JSON.parse(json);
  } catch (err) {
    console.error('[VoiceFlow] parseOnlineASRResponse error:', err.message, 'first bytes:', Buffer.isBuffer(data) ? data.subarray(0, 16).toString('hex') : String(data).slice(0, 16));
    return null;
  }
}

ipcMain.handle('online-asr-start', async (_event, config) => {
  const sessionId = Date.now().toString(36) + Math.random().toString(36).slice(2);
  const { apiKey, resourceId, language } = config;

  try {
    const wsUrl = 'wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async';
    const requestId = crypto.randomUUID();
    const ws = new WebSocket(wsUrl, {
      headers: {
        'X-Api-Key': apiKey,
        'X-Api-Resource-Id': resourceId || 'volc.seedasr.sauc.duration',
        'X-Api-Request-Id': requestId,
        'X-Api-Sequence': '-1',
        'X-Api-Connect-Id': sessionId,
      },
    });

    let connected = false;

    ws.on('unexpected-response', (_req, res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk.toString(); });
      res.on('end', () => {
        const detail = `403 详情: ${body}`;
        console.error('[VoiceFlow] Online ASR auth rejected:', res.statusCode, body);
        console.error('[VoiceFlow] 请求 URL:', wsUrl);
        console.error('[VoiceFlow] 请求 Headers:', JSON.stringify({
          'x-api-key': apiKey ? '***' + apiKey.slice(-4) : 'MISSING',
          'X-Api-Resource-Id': resourceId || 'volc.seedasr.sauc.duration',
        }));
        if (mainWindow) {
          mainWindow.webContents.send('online-asr-error', {
            sessionId,
            message: `认证失败 (${res.statusCode}): ${body || detail}`,
          });
        }
      });
    });

    ws.on('open', () => {
      console.log('[VoiceFlow] Online ASR WebSocket connected, request sent');
      connected = true;
      const fullRequest = {
        user: { uid: 'voiceflow-user' },
        audio: {
          format: 'pcm',
          rate: 16000,
          bits: 16,
          channel: 1,
          language: language || 'zh-CN',
        },
        request: {
          model_name: 'bigmodel',
          enable_itn: true,
          enable_punc: true,
          enable_nonstream: true,
          result_type: 'full',
        },
      };
      const jsonStr = JSON.stringify(fullRequest);
      const payload = Buffer.from(jsonStr, 'utf-8');
      const header = buildOnlineASRHeader('request', payload.length);
      ws.send(Buffer.concat([header, payload]));
    });

    ws.on('message', (data) => {
      console.log('[VoiceFlow] msg type:', typeof data, 'isBuffer:', Buffer.isBuffer(data), 'len:', data.length || (Buffer.isBuffer(data) ? data.length : '?'));
      const result = parseOnlineASRResponse(data);
      console.log('[VoiceFlow] parsed:', result ? 'OK' : 'NULL');
      if (result && mainWindow) {
        const text = result.result?.text || '';
        // isFinal: true when utterance is complete (nonstream result)
        const isFinal = result.result?.utterances?.[0]?.definite === true || false;
        if (text) {
          console.log('[VoiceFlow] IPC sending result:', text, 'isFinal:', isFinal);
          mainWindow.webContents.send('online-asr-result', {
            sessionId,
            text,
            isFinal,
          });
        }
      }
    });

    ws.on('error', (err) => {
      console.error('[VoiceFlow] Online ASR WebSocket error:', err.message);
      if (mainWindow) {
        mainWindow.webContents.send('online-asr-error', {
          sessionId,
          message: err.message || 'WebSocket 连接失败',
        });
      }
    });

    ws.on('close', () => {
      onlineASRSessions.delete(sessionId);
    });

    onlineASRSessions.set(sessionId, { ws, config });
    return sessionId;
  } catch (err) {
    console.error('[VoiceFlow] Failed to start online ASR:', err.message);
    throw err;
  }
});

ipcMain.handle('online-asr-send-audio', async (_event, sessionId, samples) => {
  const session = onlineASRSessions.get(sessionId);
  if (!session || session.ws.readyState !== WebSocket.OPEN) {
    return; // session already stopped, discard trailing audio frames silently
  }

  const arr = new Int16Array(samples);
  const payload = Buffer.from(arr.buffer);
  const header = buildOnlineASRHeader('audio', payload.length);
  session.ws.send(Buffer.concat([header, payload]));
});

ipcMain.handle('online-asr-stop', async (_event, sessionId) => {
  const session = onlineASRSessions.get(sessionId);
  if (!session) return;

  // Send last package (empty payload with isLast flag)
  const header = buildOnlineASRHeader('audio', 0, true);
  const sizeBuf = Buffer.alloc(4);
  sizeBuf.writeUInt32BE(0, 0);
  session.ws.send(Buffer.concat([header, sizeBuf]));

  // Give server time to flush, then close
  setTimeout(() => {
    if (session.ws.readyState === WebSocket.OPEN) {
      session.ws.close();
    }
    onlineASRSessions.delete(sessionId);
  }, 1000);
});

// ── App lifecycle ─────────────────────────────────────────────────────
app.whenReady().then(() => {
  initOverlayIcon();
  initTray();
  initASR();
  createWindow();
  registerHotkey('F9');
});

app.on('before-quit', () => {
  forceQuit = true;
});

app.on('will-quit', () => {
  unregisterCurrentHotkey();
});

app.on('window-all-closed', () => {
  if (process.platform === 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  } else if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
