const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // ASR
  transcribeAudio: (sampleRate, samples) =>
    ipcRenderer.invoke('transcribe-audio', sampleRate, samples),
  getASRStatus: () => ipcRenderer.invoke('get-asr-status'),

  // Type text into active application
  typeText: (text) => ipcRenderer.invoke('type-text', text),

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
});
