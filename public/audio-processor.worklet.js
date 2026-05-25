// AudioWorklet processor: batches 128-sample Web Audio quanta into 512-sample frames
// and posts them to the main thread for VAD + ASR processing.
class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(512);
    this._pos = 0;
  }

  process(inputs) {
    const ch = inputs[0]?.[0];
    if (!ch) return true;
    let r = 0;
    while (r < ch.length) {
      const n = Math.min(512 - this._pos, ch.length - r);
      this._buf.set(ch.subarray(r, r + n), this._pos);
      this._pos += n;
      r += n;
      if (this._pos === 512) {
        this.port.postMessage({ samples: this._buf.slice() });
        this._pos = 0;
      }
    }
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);
