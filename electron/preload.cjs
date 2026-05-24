const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  transcribeAudio: (sampleRate, samples) =>
    ipcRenderer.invoke('transcribe-audio', sampleRate, samples),
  getASRStatus: () => ipcRenderer.invoke('get-asr-status'),
});
