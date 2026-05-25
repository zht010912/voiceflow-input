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
  const { transcript, interimTranscript, language, duration, sentences } = useAppState();
  const dispatch = useAppDispatch();
  const isEmpty = sentences.length === 0 && !interimTranscript;
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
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
        {isEmpty ? (
          <span className="expanded-panel__placeholder">暂无识别内容</span>
        ) : (
          <>
            <div className="expanded-panel__sentence-list">
              {sentences.map((s) => (
                <div key={s.id} className="expanded-panel__sentence-item">
                  <span className="expanded-panel__sentence-text">{s.text}</span>
                  <button
                    className="expanded-panel__sentence-del"
                    onClick={() => dispatch({ type: 'DELETE_SENTENCE', payload: s.id })}
                    type="button"
                    aria-label="删除此句"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            {interimTranscript && (
              <p className="expanded-panel__interim">
                <span className="expanded-panel__interim-label">识别中：</span>
                {interimTranscript}
              </p>
            )}
          </>
        )}
      </div>

      {/* ── Footer: stats + actions ───────────────────────────────────── */}
      <div className="expanded-panel__footer">
        {/* Stats: word count + recording duration */}
        <div className="expanded-panel__stats">
          {!isEmpty && (
            <>
              <span>{countWords(transcript)} 词</span>
              {duration > 0 && (
                <>
                  <span className="expanded-panel__stats-sep">·</span>
                  <span>
                    {String(Math.floor(duration / 60)).padStart(2, '0')}:{String(duration % 60).padStart(2, '0')}
                  </span>
                </>
              )}
            </>
          )}
        </div>

        {/* Actions */}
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
      </div>

      {/* ── Settings ─────────────────────────────────────────────────── */}
      <SettingsPanel visible={settingsVisible} />
    </div>
  );
}
