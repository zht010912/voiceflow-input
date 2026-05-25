const TARGET_RATE = 16000;
const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'mkv', 'avi'];

function isVideoFile(fileName: string): boolean {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return VIDEO_EXTENSIONS.includes(ext);
}

/** Resample AudioBuffer to 16kHz mono Float32Array */
function resample(audioBuffer: AudioBuffer): Float32Array {
  const { sampleRate, numberOfChannels, length } = audioBuffer;

  // Mix down to mono
  const mono = new Float32Array(length);
  if (numberOfChannels === 1) {
    audioBuffer.copyFromChannel(mono, 0);
  } else {
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const channelData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += channelData[i] / numberOfChannels;
      }
    }
  }

  // Already target rate — return as-is
  if (sampleRate === TARGET_RATE) return mono;

  // Resample using OfflineAudioContext
  const offlineCtx = new OfflineAudioContext(1, Math.ceil(length * TARGET_RATE / sampleRate), TARGET_RATE);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);
  return offlineCtx.startRendering().then((rendered) => {
    const out = new Float32Array(rendered.length);
    rendered.copyFromChannel(out, 0);
    return out;
  }) as unknown as Float32Array;
}

/** Decode audio-only files via AudioContext */
async function decodeAudio(arrayBuffer: ArrayBuffer): Promise<Float32Array> {
  const audioCtx = new AudioContext({ sampleRate: TARGET_RATE });
  try {
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    return resample(audioBuffer);
  } finally {
    audioCtx.close();
  }
}

/** Decode video files by extracting audio track via <video> + MediaRecorder */
async function decodeVideo(arrayBuffer: ArrayBuffer): Promise<Float32Array> {
  const blob = new Blob([arrayBuffer]);
  const url = URL.createObjectURL(blob);

  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.src = url;

  try {
    // Wait for video to be playable
    await new Promise<void>((resolve, reject) => {
      video.oncanplaythrough = () => resolve();
      video.onerror = () => reject(new Error('无法解析视频文件'));
      setTimeout(() => reject(new Error('视频加载超时')), 60000);
    });

    const stream = (video as any).captureStream() as MediaStream;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      return new Float32Array(0);
    }

    const audioOnlyStream = new MediaStream(audioTracks);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(audioOnlyStream, { mimeType: 'audio/webm' });
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

    const recorded = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'audio/webm' }));
    });

    recorder.start();

    const playbackDone = new Promise<void>((resolve) => {
      video.onended = () => resolve();
      video.onerror = () => resolve();
    });

    await video.play();
    const timeout = Math.max((video.duration || 0) * 1000 + 5000, 30000);
    await Promise.race([playbackDone, new Promise((r) => setTimeout(r, timeout))]);

    recorder.stop();
    video.pause();

    const audioBlob = await recorded;
    if (audioBlob.size === 0) {
      return new Float32Array(0);
    }

    const audioArrayBuffer = await audioBlob.arrayBuffer();
    return decodeAudio(audioArrayBuffer);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Decode an audio or video file buffer into a 16kHz mono Float32Array.
 * Uses Chromium's built-in decoders — no external dependencies.
 */
export async function decodeAudioFile(
  arrayBuffer: ArrayBuffer,
  fileName: string,
): Promise<Float32Array> {
  if (isVideoFile(fileName)) {
    return decodeVideo(arrayBuffer);
  }
  return decodeAudio(arrayBuffer);
}

/** Split long audio into overlapping chunks */
export function chunkAudio(
  audio: Float32Array,
  chunkSec: number,
  overlapSec: number,
): Float32Array[] {
  const chunkLen = chunkSec * TARGET_RATE;
  const overlapLen = overlapSec * TARGET_RATE;
  const stepLen = chunkLen - overlapLen;

  if (audio.length <= chunkLen) return [audio];

  const chunks: Float32Array[] = [];
  for (let start = 0; start < audio.length; start += stepLen) {
    const end = Math.min(start + chunkLen, audio.length);
    const chunk = audio.slice(start, end);
    chunks.push(chunk);
    if (end >= audio.length) break;
  }
  return chunks;
}
