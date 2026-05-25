import { useCallback, useState, useRef, useEffect } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';
import type { ExportFormat, SceneMode } from '@/types';
import { countWords, generateMarkdown, generateTxt, generateFileName } from '@/services/exportService';
import { getDailyStats } from '@/services/statsService';
import { loadHistory, deleteSession } from '@/services/historyService';
import type { HistorySession } from '@/services/historyService';
import SettingsPanel from './SettingsPanel';
import { decodeAudioFile, chunkAudio } from '@/services/audioDecoder';

const SCENE_MODE_KEY = 'voiceflow_scene_mode';
const SCENE_MODES: SceneMode[] = ['通用', '笔记', '纪要', '面试'];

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
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Scene mode
  const [sceneMode, setSceneMode] = useState<SceneMode>(
    () => (localStorage.getItem(SCENE_MODE_KEY) as SceneMode) || '通用',
  );
  const handleSceneMode = useCallback((mode: SceneMode) => {
    setSceneMode(mode);
    localStorage.setItem(SCENE_MODE_KEY, mode);
  }, []);

  // History
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<HistorySession[]>([]);
  const handleToggleHistory = useCallback(() => {
    setShowHistory((v) => {
      if (!v) setHistory(loadHistory());
      return !v;
    });
  }, []);
  const handleDeleteSession = useCallback((id: string) => {
    deleteSession(id);
    setHistory((prev) => prev.filter((s) => s.id !== id));
  }, []);

  // Daily stats
  const [dailyWords, setDailyWords] = useState(() => getDailyStats().totalWords);
  useEffect(() => {
    setDailyWords(getDailyStats().totalWords);
  }, [transcript]);

  // ── Draft state for editable textarea ──────────────────────────────
  const [draft, setDraft] = useState(transcript);
  const prevTranscriptRef = useRef(transcript);

  useEffect(() => {
    const prev = prevTranscriptRef.current;
    if (transcript === '' && prev !== '') {
      setDraft('');
    } else if (transcript.startsWith(prev) && transcript.length > prev.length) {
      setDraft(transcript);
    } else if (transcript !== prev) {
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

  const handleImport = useCallback(async () => {
    if (!isElectron) return;
    setIsImporting(true);
    setImportProgress('');
    try {
      const result = await window.electronAPI!.selectFile();
      if (!result) { setIsImporting(false); return; }

      let audio: Float32Array;
      if (result.samples) {
        // Video: FFmpeg already extracted 16kHz mono PCM
        audio = new Float32Array(result.samples);
      } else {
        // Audio: decode with Web Audio API
        setImportProgress('正在解码音频…');
        audio = await decodeAudioFile(result.buffer!, result.name);
      }

      const chunks = chunkAudio(audio, 10, 2);
      dispatch({ type: 'CLEAR_TRANSCRIPT' });

      let fullText = '';
      for (let i = 0; i < chunks.length; i++) {
        setImportProgress(`正在转录… ${i + 1}/${chunks.length} 段`);
        const text = await window.electronAPI!.transcribeAudio(16000, chunks[i]);
        if (text) {
          fullText += text;
          dispatch({ type: 'SET_TRANSCRIPT', payload: fullText });
        }
      }
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: `转录完成，共 ${chunks.length} 段` });
    } catch (err: any) {
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: err?.message || '导入失败' });
    } finally {
      setIsImporting(false);
      setImportProgress('');
    }
  }, [isElectron, dispatch]);

  if (!visible) return null;

  return (
    <div className="expanded-panel">
      {/* ── Scene selector ───────────────────────────────────────────── */}
      <div className="scene-selector">
        {SCENE_MODES.map((mode) => (
          <button
            key={mode}
            className={`scene-btn${sceneMode === mode ? ' scene-btn--active' : ''}`}
            onClick={() => handleSceneMode(mode)}
            type="button"
          >
            {mode}
          </button>
        ))}
      </div>

      {/* ── Transcript or History ─────────────────────────────────────── */}
      {showHistory ? (
        <div className="history-panel">
          {history.length === 0 ? (
            <span className="history-empty">暂无历史记录</span>
          ) : (
            history.map((session) => (
              <div key={session.id} className="history-item">
                <div className="history-item__body">
                  <div className="history-item__meta">
                    {session.date} · {session.wordCount} 字 · {String(Math.floor(session.duration / 60)).padStart(2, '0')}:{String(session.duration % 60).padStart(2, '0')}
                  </div>
                  <div className="history-item__preview">{session.preview}{session.preview.length >= 40 ? '…' : ''}</div>
                </div>
                <button
                  className="history-item__del"
                  onClick={() => handleDeleteSession(session.id)}
                  type="button"
                  aria-label="删除此条记录"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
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
      )}

      {/* ── Footer: stats + actions ───────────────────────────────────── */}
      <div className="expanded-panel__footer">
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
          {dailyWords > 0 && (
            <span className="expanded-panel__daily-stats">
              今日 {dailyWords} 字 · 节省约 {Math.ceil(dailyWords / 200)} 分钟
            </span>
          )}
        </div>

        <div className="expanded-panel__actions">
          <button
            className={`expanded-panel__action-btn${showHistory ? ' expanded-panel__action-btn--primary' : ''}`}
            onClick={handleToggleHistory}
            type="button"
          >
            历史
          </button>
          {isElectron && (
            <button
              className="expanded-panel__action-btn"
              onClick={handleImport}
              disabled={isImporting}
              type="button"
            >
              {isImporting ? (
                <>{importProgress || '导入中…'}<span className="spinner" /></>
              ) : '导入'}
            </button>
          )}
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
