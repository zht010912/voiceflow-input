import Header from '@/components/Header';
import { useAppState } from '@/context/AppContext';

function StatusBanner() {
  const { statusMessage } = useAppState();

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
        <div className="placeholder-section">
          <p className="placeholder-text">语音输入功能即将上线</p>
          <p className="placeholder-hint">请在支持 SpeechRecognition 的浏览器（Chrome / Edge）中体验完整功能</p>
        </div>
      </main>
      <StatusBanner />
    </div>
  );
}
