const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

const ASR_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2';

const VAD_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx';

const VENDOR_DIR = path.join(__dirname, '..', 'vendor', 'sherpa-onnx');
const ASR_MODEL_DIR = path.join(VENDOR_DIR, 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');
const ASR_TARBALL = path.join(VENDOR_DIR, 'model.tar.bz2');
const VAD_MODEL_PATH = path.join(VENDOR_DIR, 'silero_vad.onnx');

function downloadFile(url, dest, label) {
  console.log(`[VoiceFlow] Downloading ${label}...`);
  try {
    execSync(`curl -SL -o "${dest}" "${url}"`, { stdio: 'inherit' });
  } catch {
    console.error(`[VoiceFlow] Failed to download ${label}. Check network connection.`);
    process.exit(1);
  }
}

function main() {
  fs.mkdirSync(VENDOR_DIR, { recursive: true });

  // SenseVoice ASR model
  if (fs.existsSync(path.join(ASR_MODEL_DIR, 'model.int8.onnx'))) {
    console.log('[VoiceFlow] ASR model already exists, skipping download.');
  } else {
    downloadFile(ASR_MODEL_URL, ASR_TARBALL, 'SenseVoice ASR model (155MB)');

    console.log('[VoiceFlow] Extracting ASR model...');
    try {
      execSync(`tar xvf "${ASR_TARBALL}"`, { stdio: 'inherit', cwd: VENDOR_DIR });
      fs.unlinkSync(ASR_TARBALL);
    } catch {
      console.error('[VoiceFlow] Failed to extract ASR model.');
      process.exit(1);
    }
  }

  // Silero VAD model
  if (fs.existsSync(VAD_MODEL_PATH)) {
    console.log('[VoiceFlow] VAD model already exists, skipping download.');
  } else {
    downloadFile(VAD_MODEL_URL, VAD_MODEL_PATH, 'Silero VAD model (629KB)');
  }

  console.log('[VoiceFlow] All models ready.');
}

main();
