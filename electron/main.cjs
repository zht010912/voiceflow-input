const { app, BrowserWindow, ipcMain, globalShortcut, clipboard, nativeImage } = require('electron');
const { execSync } = require('child_process');
const path = require('path');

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
    width: 900,
    height: 680,
    minWidth: 600,
    minHeight: 400,
    title: 'VoiceFlow｜智能语音输入助手',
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
}

// ── Red dot overlay icon (16x16) ──────────────────────────────────────
function createRedDotIcon() {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4, 0);
  const cx = 7.5, cy = 7.5, r = 6.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx, dy = y - cy;
      if (Math.sqrt(dx * dx + dy * dy) <= r) {
        const idx = (y * size + x) * 4;
        buf[idx] = 239;     // R
        buf[idx + 1] = 68;  // G
        buf[idx + 2] = 68;  // B
        buf[idx + 3] = 255; // A
      }
    }
  }

  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

const redDotIcon = createRedDotIcon();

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

// ── IPC: Type text into active window ─────────────────────────────────
ipcMain.handle('type-text', async (_event, text) => {
  if (!text) return;

  const prev = clipboard.readText();
  clipboard.writeText(text);

  try {
    const ps = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^v')`;
    execSync(`powershell -NoProfile -Command "${ps}"`, { timeout: 3000 });
  } catch (err) {
    console.error('[VoiceFlow] SendKeys failed:', err.message);
  }

  setTimeout(() => {
    clipboard.writeText(prev);
  }, 150);
});

// ── IPC: Recording state → overlay icon ───────────────────────────────
ipcMain.on('recording-state-changed', (_event, isRecording) => {
  if (!mainWindow) return;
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

// ── App lifecycle ─────────────────────────────────────────────────────
app.whenReady().then(() => {
  initASR();
  createWindow();
  registerHotkey('F9');
});

app.on('will-quit', () => {
  unregisterCurrentHotkey();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
