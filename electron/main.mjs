import { app, BrowserWindow, ipcMain, globalShortcut, clipboard, nativeImage, dialog, Tray, Menu } from 'electron';
import { execSync, spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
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
const ENV_KEY_PREFIX = 'VITE_LLM_';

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
