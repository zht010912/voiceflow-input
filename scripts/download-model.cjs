const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

const MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2';

const VENDOR_DIR = path.join(__dirname, '..', 'vendor', 'sherpa-onnx');
const MODEL_DIR = path.join(VENDOR_DIR, 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');
const TARBALL = path.join(VENDOR_DIR, 'model.tar.bz2');

function main() {
  if (fs.existsSync(path.join(MODEL_DIR, 'model.int8.onnx'))) {
    console.log('[VoiceFlow] ASR model already exists, skipping download.');
    return;
  }

  console.log('[VoiceFlow] Downloading SenseVoice ASR model (155MB)...');
  fs.mkdirSync(VENDOR_DIR, { recursive: true });

  // Use curl for reliability and progress display
  try {
    execSync(`curl -SL -o "${TARBALL}" "${MODEL_URL}"`, {
      stdio: 'inherit',
      cwd: VENDOR_DIR,
    });
  } catch {
    console.error('[VoiceFlow] Failed to download model. Check network connection.');
    process.exit(1);
  }

  console.log('[VoiceFlow] Extracting model...');
  try {
    execSync(`tar xvf "${TARBALL}"`, {
      stdio: 'inherit',
      cwd: VENDOR_DIR,
    });
    fs.unlinkSync(TARBALL);
  } catch {
    console.error('[VoiceFlow] Failed to extract model.');
    process.exit(1);
  }

  console.log('[VoiceFlow] ASR model setup complete.');
}

main();
