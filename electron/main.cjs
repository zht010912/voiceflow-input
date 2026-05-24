const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// ASR state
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

function createWindow() {
  const win = new BrowserWindow({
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
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

// IPC: transcribe audio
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

// IPC: check ASR status
ipcMain.handle('get-asr-status', async () => {
  return { ready: asrReady };
});

app.whenReady().then(() => {
  initASR();
  createWindow();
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
