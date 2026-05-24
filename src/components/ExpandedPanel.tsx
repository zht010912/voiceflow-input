import { useCallback } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import SettingsPanel from './SettingsPanel';

interface Props {
  visible: boolean;
  settingsVisible: boolean;
  onToggleSettings: () => void;
}

export default function ExpandedPanel({ visible, settingsVisible, onToggleSettings }: Props) {
  const { transcript, interimTranscript } = useAppState();
  const dispatch = useAppDispatch();
  const isEmpty = !transcript && !interimTranscript;
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  const handleClear = useCallback(() => {
    if (isEmpty) return;
    dispatch({ type: 'CLEAR_TRANSCRIPT' });
    dispatch({ type: 'SET_STATUS_MESSAGE', payload: '已清空' });
  }, [isEmpty, dispatch]);

  const handleCopy = useCallback(async () => {
    if (!transcript) return;
    try {
      await navigator.clipboard.writeText(transcript);
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '已复制到剪贴板' });
    } catch {
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '复制失败,请手动复制' });
    }
  }, [transcript, dispatch]);

  const handleExport = useCallback(() => {
    dispatch({ type: 'SET_STATUS_MESSAGE', payload: '导出功能将在下一阶段支持' });
  }, [dispatch]);

  const handleQuit = useCallback(() => {
    if (isElectron) {
      window.electronAPI!.quitApp();
    }
  }, [isElectron]);

  if (!visible) return null;

  return (
    <div className="expanded-panel">
      {/* ── Full transcript ──────────────────────────────────────────── */}
      <div className="expanded-panel__transcript">
        {isEmpty ? (
          <span className="expanded-panel__placeholder">暂无识别内容</span>
        ) : (
          <>
            {transcript && <p className="expanded-panel__final">{transcript}</p>}
            {interimTranscript && (
              <p className="expanded-panel__interim">
                <span className="expanded-panel__interim-label">识别中：</span>
                {interimTranscript}
              </p>
            )}
          </>
        )}
      </div>

      {/* ── Actions ──────────────────────────────────────────────────── */}
      <div className="expanded-panel__actions">
        <button className="expanded-panel__action-btn" onClick={handleClear} disabled={isEmpty} type="button">
          清空
        </button>
        <button className="expanded-panel__action-btn" onClick={handleCopy} disabled={!transcript} type="button">
          复制
        </button>
        <button className="expanded-panel__action-btn" onClick={handleExport} type="button">
          导出
        </button>
        <button
          className={`expanded-panel__action-btn${settingsVisible ? ' expanded-panel__action-btn--primary' : ''}`}
          onClick={onToggleSettings}
          type="button"
        >
          设置
        </button>
        {isElectron && (
          <button className="expanded-panel__action-btn expanded-panel__action-btn--quit" onClick={handleQuit} type="button">
            退出
          </button>
        )}
      </div>

      {/* ── Settings ─────────────────────────────────────────────────── */}
      <SettingsPanel visible={settingsVisible} />
    </div>
  );
}
