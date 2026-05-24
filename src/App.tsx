import { useEffect } from 'react';
import Header from '@/components/Header';
import VoiceRecorder from '@/components/VoiceRecorder';
import LanguageSelector from '@/components/LanguageSelector';
import TranscriptPanel from '@/components/TranscriptPanel';
import ActionBar from '@/components/ActionBar';
import HotkeySettings from '@/components/HotkeySettings';
import LLMSettings from '@/components/LLMSettings';
import { useAppState, useAppDispatch } from '@/context/AppContext';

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
  return (
    <div className="app">
      <Header />
      <main className="main-content">
        <VoiceRecorder />
        <LanguageSelector />
        <TranscriptPanel />
        <ActionBar />
        <HotkeySettings />
        <LLMSettings />
      </main>
      <StatusBanner />
    </div>
  );
}
