import { useCallback, useState, useRef, useEffect } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import type { ExportFormat } from '@/types';
import { countWords, generateMarkdown, generateTxt, generateFileName } from '@/services/exportService';
import SettingsPanel from './SettingsPanel';

interface Props {
  visible: boolean;
  settingsVisible: boolean;
  onToggleSettings: () => void;
}

export default function ExpandedPanel({ visible, settingsVisible, onToggleSettings }: Props) {
  const { transcript, interimTranscript, language, duration } = useAppState();
  const dispatch = useAppDispatch();
  const isEmpty = !transcript && !interimTranscript;
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Draft state for editable textarea ──────────────────────────────
  const [draft, setDraft] = useState(transcript);
  const prevTranscriptRef = useRef(transcript);

  useEffect(() => {
    const prev = prevTranscriptRef.current;
    if (transcript === '' && prev !== '') {
      // Cleared externally (new recording)
      setDraft('');
    } else if (transcript.startsWith(prev) && transcript.length > prev.length) {
      // ASR appended — sync draft and keep cursor at end
      setDraft(transcript);
    } else if (transcript !== prev) {
      // Replaced or truncated
      setDraft(transcript);
    }
    prevTranscriptRef.current = transcript;
  }, [transcript]);

  // Click outside to close export menu
  useEffect(() => {
    if (!showExportMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showExportMenu]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setDraft(value);
    dispatch({ type: 'SET_TRANSCRIPT', payload: value });
  }, [dispatch]);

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

  const handleExport = useCallback((format: ExportFormat) => {
    setShowExportMenu(false);
    if (!transcript) {
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '暂无内容可导出' });
      return;
    }
    setIsExporting(true);

    const payload = {
      content: transcript,
      format,
      language,
      duration,
      wordCount: countWords(transcript),
      createdAt: new Date().toISOString(),
    };

    if (isElectron) {
      window.electronAPI!.exportTranscript(payload).then((result) => {
        setIsExporting(false);
        if (result.canceled) {
          dispatch({ type: 'SET_STATUS_MESSAGE', payload: '已取消导出' });
        } else if (result.success) {
          const label = format === 'markdown' ? 'Markdown' : 'TXT';
          dispatch({ type: 'SET_STATUS_MESSAGE', payload: `已导出 ${label} 文件` });
        } else {
          dispatch({ type: 'SET_STATUS_MESSAGE', payload: result.error || '导出失败' });
        }
      }).catch((err) => {
        setIsExporting(false);
        dispatch({ type: 'SET_STATUS_MESSAGE', payload: err?.message || '导出失败' });
      });
    } else {
      // Web fallback: Blob download
      const content = format === 'markdown' ? generateMarkdown(payload) : generateTxt(payload);
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = generateFileName(format);
      a.click();
      URL.revokeObjectURL(url);
      setIsExporting(false);
      const label = format === 'markdown' ? 'Markdown' : 'TXT';
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: `已导出 ${label} 文件` });
    }
  }, [transcript, language, duration, isElectron, dispatch]);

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
        <textarea
          ref={textareaRef}
          className="expanded-panel__textarea"
          value={draft}
          onChange={handleChange}
          placeholder="暂无识别内容"
          aria-label="转录文本编辑区"
        />
        {interimTranscript && (
          <p className="expanded-panel__interim">
            <span className="expanded-panel__interim-label">识别中：</span>
            {interimTranscript}
          </p>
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
        <div className="expanded-panel__export-wrapper" ref={menuRef}>
          <button
            className="expanded-panel__action-btn"
            onClick={() => setShowExportMenu((v) => !v)}
            disabled={!transcript || isExporting}
            type="button"
          >
            {isExporting ? '导出中…' : '导出'}
          </button>
          {showExportMenu && (
            <div className="expanded-panel__export-menu">
              <button
                className="expanded-panel__export-menu-item"
                onClick={() => handleExport('markdown')}
                type="button"
              >
                Markdown
              </button>
              <button
                className="expanded-panel__export-menu-item"
                onClick={() => handleExport('txt')}
                type="button"
              >
                TXT
              </button>
            </div>
          )}
        </div>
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
