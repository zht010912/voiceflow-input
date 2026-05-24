import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'voiceflow_hotkey';
const DEFAULT_HOTKEY = 'F9';

function formatHotkey(key: string): string {
  if (key.startsWith('F') && /^F\d+$/.test(key)) return key;
  return key.replace(/\+/g, ' + ');
}

function keyEventToHotkey(e: KeyboardEvent): string | null {
  // Function keys
  if (e.key.startsWith('F') && /^F\d+$/.test(e.key)) {
    return e.key;
  }

  // Ctrl+Shift+Letter combinations
  if (e.ctrlKey && e.shiftKey && e.key.length === 1) {
    return `Ctrl+Shift+${e.key.toUpperCase()}`;
  }

  // Ctrl+Letter
  if (e.ctrlKey && e.key.length === 1) {
    return `Ctrl+${e.key.toUpperCase()}`;
  }

  // Alt+Letter
  if (e.altKey && e.key.length === 1) {
    return `Alt+${e.key.toUpperCase()}`;
  }

  return null;
}

export default function HotkeySettings() {
  const [hotkey, setHotkey] = useState(DEFAULT_HOTKEY);
  const [capturing, setCapturing] = useState(false);
  const [saved, setSaved] = useState(false);

  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  useEffect(() => {
    // Load from localStorage, then sync to main
    const stored = localStorage.getItem(STORAGE_KEY);
    const initial = stored || DEFAULT_HOTKEY;
    setHotkey(initial);

    if (isElectron && initial !== DEFAULT_HOTKEY) {
      window.electronAPI!.setHotkey(initial);
    }
  }, [isElectron]);

  useEffect(() => {
    if (!capturing) return;

    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const newHotkey = keyEventToHotkey(e);
      if (newHotkey) {
        localStorage.setItem(STORAGE_KEY, newHotkey);
        setHotkey(newHotkey);
        setCapturing(false);
        setSaved(true);

        if (isElectron) {
          window.electronAPI!.setHotkey(newHotkey);
        }

        setTimeout(() => setSaved(false), 2000);
      }
    };

    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [capturing, isElectron]);

  const startCapture = useCallback(() => {
    setCapturing(true);
    setSaved(false);
  }, []);

  const cancelCapture = useCallback(() => {
    setCapturing(false);
  }, []);

  if (!isElectron) return null;

  return (
    <div className="hotkey-settings">
      <span className="hotkey-label">全局热键</span>
      <div className="hotkey-controls">
        {capturing ? (
          <>
            <span className="hotkey-capturing">请按下新热键…</span>
            <button className="btn btn-secondary hotkey-cancel-btn" onClick={cancelCapture} type="button">
              取消
            </button>
          </>
        ) : (
          <>
            <span className="hotkey-value">{formatHotkey(hotkey)}</span>
            <button className="btn btn-secondary hotkey-change-btn" onClick={startCapture} type="button">
              修改
            </button>
            {saved && <span className="hotkey-saved">已保存</span>}
          </>
        )}
      </div>
    </div>
  );
}
