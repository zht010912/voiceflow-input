import { useState, useEffect, useCallback } from 'react';
import { configureLLM, getCustomWords, saveCustomWords } from '../services/textCorrection';
import { getASRMode, setASRMode, getVolcanoAPIKey, saveVolcanoAPIKey } from '../services/asrManager';
import { useAppState, useAppDispatch } from '../context/AppContext';
import type { CustomWord } from '../services/textCorrection';
import type { ASRMode } from '../types';

// ── Hotkey logic ──────────────────────────────────────────────────────

const HK_STORAGE = 'voiceflow_hotkey';
const DEFAULT_HOTKEY = 'F9';

function formatHotkey(key: string): string {
  if (key.startsWith('F') && /^F\d+$/.test(key)) return key;
  return key.replace(/\+/g, ' + ');
}

function keyEventToHotkey(e: KeyboardEvent): string | null {
  if (e.key.startsWith('F') && /^F\d+$/.test(e.key)) return e.key;
  if (e.ctrlKey && e.shiftKey && e.key.length === 1) return `Ctrl+Shift+${e.key.toUpperCase()}`;
  if (e.ctrlKey && e.key.length === 1) return `Ctrl+${e.key.toUpperCase()}`;
  if (e.altKey && e.key.length === 1) return `Alt+${e.key.toUpperCase()}`;
  return null;
}

// ── LLM provider definitions ──────────────────────────────────────────

interface ProviderDef {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

const PROVIDERS: ProviderDef[] = [
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'] },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'siliconflow', name: '硅基流动 (SiliconFlow)', baseUrl: 'https://api.siliconflow.cn/v1', defaultModel: 'Qwen/Qwen3.6-8B', models: ['Qwen/Qwen3.6-8B', 'Qwen/Qwen3.5-8B', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V3'] },
  { id: 'moonshot', name: '月之暗面 (Moonshot)', baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k', models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k', 'kimi-latest'] },
  { id: 'zhipu', name: '智谱 (Zhipu)', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', defaultModel: 'glm-4-flash', models: ['glm-4-flash', 'glm-4-air', 'glm-4', 'glm-4-plus'] },
  { id: 'custom', name: '自定义 (Custom)', baseUrl: '', defaultModel: '', models: [] },
];

const PROVIDER_ENV_KEYS: Record<string, string> = {
  openai: 'VITE_LLM_OPENAI_KEY', deepseek: 'VITE_LLM_DEEPSEEK_KEY', siliconflow: 'VITE_LLM_SILICONFLOW_KEY',
  moonshot: 'VITE_LLM_MOONSHOT_KEY', zhipu: 'VITE_LLM_ZHIPU_KEY', custom: 'VITE_LLM_CUSTOM_KEY',
};

// ── localStorage ──────────────────────────────────────────────────────

interface LocalSettings {
  enabled: boolean;
  provider: string;
  models: Record<string, string>;
  baseUrls: Record<string, string>;
}

const LLM_STORAGE = 'voiceflow_llm';

function loadLocal(): LocalSettings {
  try {
    const raw = localStorage.getItem(LLM_STORAGE);
    if (raw) {
      const data = JSON.parse(raw);
      delete data.apiKeys;
      return { enabled: data.enabled ?? false, provider: data.provider || 'openai', models: data.models || {}, baseUrls: data.baseUrls || {} };
    }
  } catch { /* ignore */ }
  return { enabled: false, provider: 'openai', models: {}, baseUrls: {} };
}

function saveLocal(data: LocalSettings) {
  localStorage.setItem(LLM_STORAGE, JSON.stringify(data));
}

function getProvider(id: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

function applyConfig(provider: string, models: Record<string, string>, apiKey: string, baseUrls: Record<string, string>) {
  if (!apiKey) { configureLLM(null); return; }
  const def = getProvider(provider);
  const baseUrl = baseUrls[provider] || def?.baseUrl || 'https://api.openai.com/v1';
  const model = models[provider] || def?.defaultModel || 'gpt-3.5-turbo';
  configureLLM({ apiKey, baseUrl, model });
}

// ── Component ─────────────────────────────────────────────────────────

interface Props {
  visible: boolean;
}

export default function SettingsPanel({ visible }: Props) {
  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  // Hotkey state
  const [hotkey, setHotkey] = useState(DEFAULT_HOTKEY);
  const [capturing, setCapturing] = useState(false);
  const [hkSaved, setHkSaved] = useState(false);

  // LLM state
  const [local, setLocal] = useState<LocalSettings>(loadLocal);
  const [envKeys, setEnvKeys] = useState<Record<string, string>>({});
  const [llmSaved, setLlmSaved] = useState(false);

  // VAD sensitivity state
  const VAD_SENSITIVITY_KEY = 'voiceflow_vad_sensitivity';
  type SensitivityLevel = '快' | '中' | '慢';
  const [vadSensitivity, setVadSensitivity] = useState<SensitivityLevel>(() => {
    const stored = localStorage.getItem(VAD_SENSITIVITY_KEY);
    return (stored === '快' || stored === '慢') ? stored : '中';
  });

  const handleVadSensitivity = useCallback((level: SensitivityLevel) => {
    setVadSensitivity(level);
    localStorage.setItem(VAD_SENSITIVITY_KEY, level);
  }, []);

  // Custom words state
  const [customWords, setCustomWords] = useState<CustomWord[]>(() => getCustomWords());
  const [cwFrom, setCwFrom] = useState('');
  const [cwTo, setCwTo] = useState('');

  // ASR mode state
  const { asrMode } = useAppState();
  const dispatch = useAppDispatch();
  const [asrModeLocal, setAsrModeLocal] = useState<ASRMode>(() => getASRMode());
  const [volcanoKey, setVolcanoKey] = useState('');
  const [volcanoKeyLoaded, setVolcanoKeyLoaded] = useState(false);

  // Load Volcano API key on mount
  useEffect(() => {
    getVolcanoAPIKey().then((key) => {
      setVolcanoKey(key);
      setVolcanoKeyLoaded(true);
    });
  }, []);

  // Sync asrMode from AppContext
  useEffect(() => {
    setAsrModeLocal(asrMode);
  }, [asrMode]);

  const handleASRModeChange = useCallback((mode: ASRMode) => {
    setAsrModeLocal(mode);
    setASRMode(mode);
    dispatch({ type: 'SET_ASR_MODE', payload: mode });
  }, [dispatch]);

  const handleVolcanoKeySave = useCallback(async () => {
    await saveVolcanoAPIKey(volcanoKey);
  }, [volcanoKey]);

  const handleAddCustomWord = useCallback(() => {
    const from = cwFrom.trim();
    const to = cwTo.trim();
    if (!from || !to) return;
    const updated = [...customWords, { from, to }];
    setCustomWords(updated);
    saveCustomWords(updated);
    setCwFrom('');
    setCwTo('');
  }, [cwFrom, cwTo, customWords]);

  const handleDeleteCustomWord = useCallback((index: number) => {
    const updated = customWords.filter((_, i) => i !== index);
    setCustomWords(updated);
    saveCustomWords(updated);
  }, [customWords]);

  // Init hotkey
  useEffect(() => {
    const stored = localStorage.getItem(HK_STORAGE);
    const initial = stored || DEFAULT_HOTKEY;
    setHotkey(initial);
    if (isElectron && initial !== DEFAULT_HOTKEY) {
      window.electronAPI!.setHotkey(initial);
    }
  }, [isElectron]);

  // Init LLM env keys
  useEffect(() => {
    if (isElectron) {
      window.electronAPI!.readEnvConfig().then(setEnvKeys).catch(() => {});
    }
  }, [isElectron]);

  // Apply LLM config on changes
  useEffect(() => {
    const apiKey = envKeys[PROVIDER_ENV_KEYS[local.provider]] || '';
    if (local.enabled) {
      applyConfig(local.provider, local.models, apiKey, local.baseUrls);
    } else {
      configureLLM(null);
    }
  }, [local.enabled, local.provider, local.models, local.baseUrls, envKeys]);

  // Hotkey capture listener
  useEffect(() => {
    if (!capturing) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      const newHk = keyEventToHotkey(e);
      if (newHk) {
        localStorage.setItem(HK_STORAGE, newHk);
        setHotkey(newHk); setCapturing(false); setHkSaved(true);
        if (isElectron) window.electronAPI!.setHotkey(newHk);
        setTimeout(() => setHkSaved(false), 2000);
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [capturing, isElectron]);

  const updateLocal = useCallback((partial: Partial<LocalSettings>) => {
    setLocal((prev) => {
      const next = { ...prev, ...partial };
      if (partial.provider && partial.provider !== prev.provider) {
        if (!next.models[partial.provider]) {
          const def = getProvider(partial.provider);
          next.models = { ...next.models, [partial.provider]: def?.defaultModel || '' };
        }
      }
      return next;
    });
  }, []);

  const handleSave = async () => {
    const currentEnvKey = PROVIDER_ENV_KEYS[local.provider];
    const currentApiKey = envKeys[currentEnvKey] || '';
    if (isElectron) {
      try { await window.electronAPI!.writeEnvConfig(currentEnvKey, currentApiKey); } catch { /* ignore */ }
      setEnvKeys((prev) => ({ ...prev, [currentEnvKey]: currentApiKey }));
    }
    saveLocal(local);
    applyConfig(local.provider, local.models, currentApiKey, local.baseUrls);
    setLlmSaved(true);
    setTimeout(() => setLlmSaved(false), 2000);
  };

  const provider = getProvider(local.provider);
  const currentEnvKey = PROVIDER_ENV_KEYS[local.provider];
  const currentApiKey = envKeys[currentEnvKey] || '';
  const currentModel = local.models[local.provider] || '';
  const currentBaseUrl = local.baseUrls[local.provider] || '';
  const datalistId = `llm-models-${local.provider}`;

  if (!visible) return null;

  return (
    <div className="settings-panel">
      <div className="settings-body">
        {/* ── Hotkey ──────────────────────────────────────────── */}
        <div className="settings-section">
          <span className="settings-label">全局热键</span>
          <div className="settings-row">
            {capturing ? (
              <>
                <span className="settings-capturing">请按下新热键…</span>
                <button className="btn btn-secondary settings-sm-btn" onClick={() => setCapturing(false)} type="button">取消</button>
              </>
            ) : (
              <>
                <span className="settings-hotkey-value">{formatHotkey(hotkey)}</span>
                <button className="btn btn-secondary settings-sm-btn" onClick={() => { setCapturing(true); setHkSaved(false); }} type="button">修改</button>
                {hkSaved && <span className="settings-saved">已保存</span>}
              </>
            )}
          </div>
        </div>

        {/* ── VAD Sensitivity ──────────────────────────────── */}
        <div className="settings-section">
          <span className="settings-label">切句速度</span>
          <div className="settings-row">
            {(['快', '中', '慢'] as const).map((level) => (
              <button
                key={level}
                className={`btn settings-sm-btn ${vadSensitivity === level ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleVadSensitivity(level)}
                type="button"
              >
                {level}
              </button>
            ))}
          </div>
          <span className="expanded-panel__hint">快=0.25s · 中=0.32s · 慢=0.45s，下次录音起效</span>
        </div>

        {/* ── ASR Engine ──────────────────────────────────────── */}
        <div className="settings-section">
          <span className="settings-label">语音识别引擎</span>
          <div className="settings-row">
            <button
              className={`btn settings-sm-btn ${asrModeLocal === 'online' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleASRModeChange('online')}
              type="button"
            >
              在线（推荐）
            </button>
            <button
              className={`btn settings-sm-btn ${asrModeLocal === 'offline' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleASRModeChange('offline')}
              type="button"
            >
              离线
            </button>
          </div>
          <span className="expanded-panel__hint">
            {asrModeLocal === 'online'
              ? '火山引擎 Seed-ASR 2.0 · 流式边说边出 · 免费 20h/月'
              : 'sherpa-onnx SenseVoice · 本地推理 · 无需网络'}
          </span>

          {asrModeLocal === 'online' && (
            <div className="settings-fields" style={{ marginTop: '10px' }}>
              <div className="settings-field">
                <label className="settings-field-label">
                  火山引擎 API Key{volcanoKey ? ' · 已配置' : ''}
                </label>
                <input
                  className="settings-input"
                  type="password"
                  value={volcanoKey}
                  onChange={(e) => setVolcanoKey(e.target.value)}
                  placeholder={volcanoKeyLoaded ? (volcanoKey ? '●●●●●●●●' : '粘贴 API Key…') : '加载中…'}
                />
              </div>
              <div className="settings-actions">
                <button className="btn btn-primary settings-sm-btn" onClick={handleVolcanoKeySave} type="button">
                  保存
                </button>
              </div>
              <span className="expanded-panel__hint">
                获取方式：火山引擎控制台 → 语音技术 → 豆包语音识别 →
                免费 20 小时/月
              </span>
            </div>
          )}
        </div>

        {/* ── LLM ────────────────────────────────────────────── */}
        <div className="settings-section">
          <div className="settings-row">
            <span className="settings-label">LLM 纠错</span>
            <label className="llm-toggle">
              <input type="checkbox" checked={local.enabled} onChange={(e) => updateLocal({ enabled: e.target.checked })} />
              <span className="llm-toggle-slider" />
            </label>
          </div>

          {local.enabled && (
            <div className="settings-fields">
              <div className="settings-field">
                <label className="settings-field-label">供应商</label>
                <select className="settings-select" value={local.provider} onChange={(e) => updateLocal({ provider: e.target.value })}>
                  {PROVIDERS.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </div>

              <div className="settings-field">
                <label className="settings-field-label">
                  API Key{currentApiKey ? ' · 已配置' : ''}
                </label>
                <input className="settings-input" type="password" value={currentApiKey}
                  onChange={(e) => setEnvKeys((prev) => ({ ...prev, [currentEnvKey]: e.target.value }))}
                  placeholder={currentApiKey ? '●●●●●●●●' : 'sk-...'}
                />
              </div>

              {local.provider === 'custom' && (
                <div className="settings-field">
                  <label className="settings-field-label">Base URL</label>
                  <input className="settings-input" type="text" value={currentBaseUrl}
                    placeholder="https://api.example.com/v1"
                    onChange={(e) => setLocal((prev) => ({ ...prev, baseUrls: { ...prev.baseUrls, [prev.provider]: e.target.value } }))}
                  />
                </div>
              )}

              <div className="settings-field">
                <label className="settings-field-label">模型</label>
                <input className="settings-input" type="text" list={datalistId} value={currentModel}
                  placeholder={provider?.defaultModel || ''}
                  onChange={(e) => setLocal((prev) => ({ ...prev, models: { ...prev.models, [prev.provider]: e.target.value } }))}
                />
                <datalist id={datalistId}>
                  {provider?.models.map((m) => (<option key={m} value={m} />))}
                </datalist>
              </div>

              <div className="settings-actions">
                <button className="btn btn-primary settings-sm-btn" onClick={handleSave}>保存设置</button>
                {llmSaved && <span className="settings-saved">已保存</span>}
              </div>
            </div>
          )}
        </div>
        {/* ── Custom hot-words ─────────────────────────────── */}
        <div className="settings-section">
          <span className="settings-label">自定义纠错词</span>
          <div className="settings-fields">
            <div className="settings-row">
              <input
                className="settings-input"
                value={cwFrom}
                onChange={(e) => setCwFrom(e.target.value)}
                placeholder="说的词"
                style={{ flex: 1, minWidth: 0 }}
              />
              <span style={{ flexShrink: 0, color: 'var(--text-muted)' }}>→</span>
              <input
                className="settings-input"
                value={cwTo}
                onChange={(e) => setCwTo(e.target.value)}
                placeholder="替换为"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button
                className="btn btn-primary settings-sm-btn"
                onClick={handleAddCustomWord}
                type="button"
                disabled={!cwFrom.trim() || !cwTo.trim()}
                style={{ flexShrink: 0 }}
              >
                添加
              </button>
            </div>
            {customWords.length === 0 ? (
              <span className="expanded-panel__hint">暂无自定义词条，录音时自动应用</span>
            ) : (
              customWords.map((cw, i) => (
                <div key={i} className="settings-row settings-custom-word-row">
                  <span className="settings-hotkey-value" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{cw.from}</span>
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>→</span>
                  <span className="settings-hotkey-value" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{cw.to}</span>
                  <button
                    className="btn btn-secondary settings-sm-btn"
                    onClick={() => handleDeleteCustomWord(i)}
                    type="button"
                    style={{ flexShrink: 0 }}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
