import { useCallback } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import type { LanguageMode } from '@/types';
import SettingsPanel from './SettingsPanel';

const LANGUAGES: { value: LanguageMode; label: string; hint: string }[] = [
  { value: 'zh-CN', label: '中文', hint: '' },
  { value: 'en-US', label: 'English', hint: '' },
  { value: 'mixed', label: '中英混合', hint: '中文识别 + 英文热词修正' },
];

interface Props {
  visible: boolean;
  settingsVisible: boolean;
  onToggleSettings: () => void;
}

export default function ExpandedPanel({ visible, settingsVisible, onToggleSettings }: Props) {
  const { transcript, interimTranscript, language, isRecording } = useAppState();
  const dispatch = useAppDispatch();
  const isEmpty = !transcript && !interimTranscript;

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

  const handleLanguage = useCallback((lang: LanguageMode) => {
    if (isRecording) {
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '请停止录音后再切换语言' });
      return;
    }
    dispatch({ type: 'SET_LANGUAGE', payload: lang });
  }, [isRecording, dispatch]);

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

      {/* ── Language selector ────────────────────────────────────────── */}
      <div className="expanded-panel__section">
        <span className="expanded-panel__label">识别语言</span>
        <div className="language-segment" role="radiogroup" aria-label="识别语言">
          {LANGUAGES.map((l) => (
            <button
              key={l.value}
              className={`language-segment__btn ${language === l.value ? 'language-segment__btn--active' : ''}`}
              onClick={() => handleLanguage(l.value)}
              disabled={isRecording}
              aria-disabled={isRecording}
              role="radio"
              aria-checked={language === l.value}
              title={l.hint || undefined}
              type="button"
            >
              {l.label}
            </button>
          ))}
        </div>
        {isRecording && (
          <span className="expanded-panel__hint">请停止录音后再切换语言</span>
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
      </div>

      {/* ── Settings ─────────────────────────────────────────────────── */}
      <SettingsPanel visible={settingsVisible} />
    </div>
  );
}
