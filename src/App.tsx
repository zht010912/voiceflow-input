import { useState, useEffect, useCallback } from 'react';
import VoiceCapsule from '@/components/VoiceCapsule';
import ExpandedPanel from '@/components/ExpandedPanel';
import { useAppState, useAppDispatch } from '@/context/AppContext';

const CAPSULE_HEIGHT = 152;
const EXPANDED_HEIGHT = 560;
const EXPANDED_WITH_SETTINGS_HEIGHT = 860;
const WINDOW_WIDTH = 728;

function StatusBanner() {
  const { statusMessage } = useAppState();
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => {
        dispatch({ type: 'CLEAR_STATUS_MESSAGE' });
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [statusMessage, dispatch]);

  if (!statusMessage) return null;

  return (
    <div className="status-banner" role="status" aria-live="polite">
      {statusMessage}
    </div>
  );
}

export default function App() {
  const [expanded, setExpanded] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  // ── IPC window resize ────────────────────────────────────────────────
  useEffect(() => {
    if (!isElectron) return;
    if (!expanded) {
      window.electronAPI!.setWindowSize(WINDOW_WIDTH, CAPSULE_HEIGHT);
    } else if (settingsVisible) {
      window.electronAPI!.setWindowSize(WINDOW_WIDTH, EXPANDED_WITH_SETTINGS_HEIGHT);
    } else {
      window.electronAPI!.setWindowSize(WINDOW_WIDTH, EXPANDED_HEIGHT);
    }
  }, [expanded, settingsVisible, isElectron]);

  const handleToggleExpand = useCallback(() => {
    setExpanded((v) => !v);
    if (expanded) setSettingsVisible(false);
  }, [expanded]);

  const handleToggleSettings = useCallback(() => {
    setSettingsVisible((v) => !v);
  }, []);

  return (
    <div className="app">
      <div className="capsule-stage">
        <VoiceCapsule onToggleExpand={handleToggleExpand} />
        <ExpandedPanel
          visible={expanded}
          settingsVisible={settingsVisible}
          onToggleSettings={handleToggleSettings}
        />
      </div>
      <StatusBanner />
    </div>
  );
}
