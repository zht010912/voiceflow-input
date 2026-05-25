const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // ASR
  transcribeAudio: (sampleRate, samples) =>
    ipcRenderer.invoke('transcribe-audio', sampleRate, samples),
  transcribeInterim: (sampleRate, samples) =>
    ipcRenderer.invoke('transcribe-interim', sampleRate, samples),
  getASRStatus: () => ipcRenderer.invoke('get-asr-status'),

  // Type text into active application
  typeText: (text, replaceLength = 0) => ipcRenderer.invoke('type-text', text, replaceLength),

  // F9 hotkey event (main → renderer push)
  onF9Pressed: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('f9-pressed', handler);
    return () => ipcRenderer.removeListener('f9-pressed', handler);
  },

  // Notify main of recording state changes (for overlay icon)
  notifyRecordingState: (isRecording) =>
    ipcRenderer.send('recording-state-changed', isRecording),

  // Hotkey config
  setHotkey: (hotkey) => ipcRenderer.invoke('set-hotkey', hotkey),
  getHotkey: () => ipcRenderer.invoke('get-hotkey'),

  // Env config (read/write .env file for LLM API keys)
  readEnvConfig: () => ipcRenderer.invoke('read-env-config'),
  writeEnvConfig: (key, value) => ipcRenderer.invoke('write-env-config', key, value),

  // Window size control (for frameless dynamic resize)
  setWindowSize: (width, height) => ipcRenderer.invoke('set-window-size', width, height),

  // Quit application
  quitApp: () => ipcRenderer.invoke('quit-app'),

  // Export transcript (Markdown / TXT)
  exportTranscript: (payload) => ipcRenderer.invoke('export-transcript', payload),
  getExportSettings: () => ipcRenderer.invoke('get-export-settings'),

  // Import audio/video file for offline transcription
  selectFile: () => ipcRenderer.invoke('select-file'),
});
