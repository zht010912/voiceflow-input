import { useCallback } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import type { LanguageMode } from '@/types';

interface LanguageOption {
  value: LanguageMode;
  label: string;
  hint: string;
}

const LANGUAGES: LanguageOption[] = [
  { value: 'zh-CN', label: '中文', hint: 'zh-CN' },
  { value: 'en-US', label: 'English', hint: 'en-US' },
  { value: 'mixed', label: '中英混合', hint: '中文识别 + 英文热词修正' },
];

export default function LanguageSelector() {
  const { language, isRecording } = useAppState();
  const dispatch = useAppDispatch();

  const handleChange = useCallback(
    (value: LanguageMode) => {
      if (isRecording) {
        dispatch({
          type: 'SET_STATUS_MESSAGE',
          payload: '请停止录音后再切换语言',
        });
        return;
      }
      dispatch({ type: 'SET_LANGUAGE', payload: value });
    },
    [isRecording, dispatch],
  );

  return (
    <div className="language-selector">
      <label className="language-label">语言模式</label>
      <div className="language-tabs" role="radiogroup" aria-label="语言模式">
        {LANGUAGES.map((opt) => (
          <button
            key={opt.value}
            className={`language-tab ${language === opt.value ? 'active' : ''} ${isRecording ? 'disabled' : ''}`}
            role="radio"
            aria-checked={language === opt.value}
            onClick={() => handleChange(opt.value)}
            aria-disabled={isRecording}
            title={isRecording ? '请停止录音后再切换语言' : opt.hint}
            type="button"
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
