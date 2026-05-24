const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  transcribeAudio: (sampleRate, samples) =>
    ipcRenderer.invoke('transcribe-audio', sampleRate, samples),
  getASRStatus: () => ipcRenderer.invoke('get-asr-status'),
  onASRResult: (callback) => {
    const handler = (_event, text) => callback(text);
    ipcRenderer.on('asr-result', handler);
    return () => ipcRenderer.removeListener('asr-result', handler);
  },
});
