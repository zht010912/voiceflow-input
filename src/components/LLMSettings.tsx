import { useState, useEffect, useCallback } from 'react';
import { configureLLM } from '../services/textCorrection';

// ── Provider definitions ─────────────────────────────────────────────────

interface ProviderDef {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

const PROVIDERS: ProviderDef[] = [
  {
    id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'],
  },
  {
    id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-v4-flash',
    models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
  },
  {
    id: 'siliconflow', name: '硅基流动 (SiliconFlow)', baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen3.6-8B',
    models: ['Qwen/Qwen3.6-8B', 'Qwen/Qwen3.5-8B', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V3'],
  },
  {
    id: 'moonshot', name: '月之暗面 (Moonshot)', baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k', 'kimi-latest'],
  },
  {
    id: 'zhipu', name: '智谱 (Zhipu)', baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4-air', 'glm-4', 'glm-4-plus'],
  },
  {
    id: 'custom', name: '自定义 (Custom)', baseUrl: '',
    defaultModel: '',
    models: [],
  },
];

const PROVIDER_ENV_KEYS: Record<string, string> = {
  openai: 'VITE_LLM_OPENAI_KEY',
  deepseek: 'VITE_LLM_DEEPSEEK_KEY',
  siliconflow: 'VITE_LLM_SILICONFLOW_KEY',
  moonshot: 'VITE_LLM_MOONSHOT_KEY',
  zhipu: 'VITE_LLM_ZHIPU_KEY',
  custom: 'VITE_LLM_CUSTOM_KEY',
};

// ── localStorage (non-sensitive settings only) ───────────────────────────

interface LocalSettings {
  enabled: boolean;
  provider: string;
  models: Record<string, string>;
  baseUrls: Record<string, string>;
}

const STORAGE_KEY = 'voiceflow_llm';

function loadLocal(): LocalSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      // Migrate old format: apiKeys were stored here, drop them
      delete data.apiKeys;
      delete data.apiKey;
      return {
        enabled: data.enabled ?? false,
        provider: data.provider || 'openai',
        models: data.models || {},
        baseUrls: data.baseUrls || {},
      };
    }
  } catch { /* ignore */ }
  return { enabled: false, provider: 'openai', models: {}, baseUrls: {} };
}

function saveLocal(data: LocalSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// ── Helpers ──────────────────────────────────────────────────────────────

function getProvider(id: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

function applyConfig(provider: string, models: Record<string, string>, apiKey: string, baseUrls: Record<string, string>) {
  if (!apiKey) {
    configureLLM(null);
    return;
  }
  const def = getProvider(provider);
  const baseUrl = baseUrls[provider] || def?.baseUrl || 'https://api.openai.com/v1';
  const model = models[provider] || def?.defaultModel || 'gpt-3.5-turbo';
  configureLLM({ apiKey, baseUrl, model });
}

// ── Component ────────────────────────────────────────────────────────────

export default function LLMSettings() {
  const [local, setLocal] = useState<LocalSettings>(loadLocal);
  const [envKeys, setEnvKeys] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState(false);

  const isElectron = typeof window !== 'undefined' && !!window.electronAPI;

  // Load env keys on mount
  useEffect(() => {
    if (isElectron) {
      window.electronAPI!.readEnvConfig().then(setEnvKeys).catch(() => {});
    }
  }, [isElectron]);

  // Apply config on mount and when enabled/provider changes
  useEffect(() => {
    const apiKey = envKeys[PROVIDER_ENV_KEYS[local.provider]] || '';
    if (local.enabled) {
      applyConfig(local.provider, local.models, apiKey, local.baseUrls);
    } else {
      configureLLM(null);
    }
  }, [local.enabled, local.provider, local.models, local.baseUrls, envKeys]);

  const provider = getProvider(local.provider);
  const currentEnvKey = PROVIDER_ENV_KEYS[local.provider];
  const currentApiKey = envKeys[currentEnvKey] || '';
  const currentModel = local.models[local.provider] || '';
  const currentBaseUrl = local.baseUrls[local.provider] || '';
  const datalistId = `llm-models-${local.provider}`;

  const updateLocal = useCallback((partial: Partial<LocalSettings>) => {
    setLocal((prev) => {
      const next = { ...prev, ...partial };
      if (partial.provider && partial.provider !== prev.provider) {
        // Auto-fill model from saved or default
        if (!next.models[partial.provider]) {
          const def = getProvider(partial.provider);
          next.models = { ...next.models, [partial.provider]: def?.defaultModel || '' };
        }
      }
      return next;
    });
  }, []);

  const handleSave = async () => {
    // Write API key to .env via IPC
    if (isElectron) {
      try {
        await window.electronAPI!.writeEnvConfig(currentEnvKey, currentApiKey);
        setEnvKeys((prev) => ({ ...prev, [currentEnvKey]: currentApiKey }));
      } catch { /* write failed, continue */ }
    }
    saveLocal(local);
    applyConfig(local.provider, local.models, currentApiKey, local.baseUrls);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setExpanded(false);
    }, 800);
  };

  const providerName = provider?.name || local.provider;
  const displayModel = currentModel || provider?.defaultModel || '';

  return (
    <div className="llm-settings">
      {/* ── Collapsed summary row ─────────────────────────────────────── */}
      <div className="llm-summary" onClick={() => setExpanded((v) => !v)} role="button" tabIndex={0}>
        <div className="llm-summary-left">
          <span className="llm-label" onClick={(e) => e.stopPropagation()}>
            <label className="llm-toggle">
              <input
                type="checkbox"
                checked={local.enabled}
                onChange={(e) => updateLocal({ enabled: e.target.checked })}
              />
              <span className="llm-toggle-slider" />
            </label>
          </span>
          {!expanded && (
            <span className="llm-summary-text">
              {providerName}{displayModel ? ` · ${displayModel}` : ''}
            </span>
          )}
        </div>
        <span className={`llm-expand-arrow ${expanded ? 'expanded' : ''}`}>▼</span>
      </div>

      {/* ── Expanded form ─────────────────────────────────────────────── */}
      {expanded && (
        <div className="llm-fields">
          <div className="llm-row">
            <label className="llm-field-label">供应商</label>
            <select
              className="llm-select"
              value={local.provider}
              onChange={(e) => updateLocal({ provider: e.target.value })}
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="llm-row">
            <label className="llm-field-label">
              API Key
              {currentApiKey && <span className="llm-key-status"> · 已配置</span>}
            </label>
            <input
              className="llm-input"
              type="password"
              value={currentApiKey}
              onChange={(e) =>
                setEnvKeys((prev) => ({ ...prev, [currentEnvKey]: e.target.value }))
              }
              placeholder={currentApiKey ? '●●●●●●●●' : 'sk-...'}
            />
          </div>

          {local.provider === 'custom' && (
            <div className="llm-row">
              <label className="llm-field-label">Base URL</label>
              <input
                className="llm-input"
                type="text"
                value={currentBaseUrl}
                placeholder="https://api.example.com/v1"
                onChange={(e) =>
                  setLocal((prev) => ({
                    ...prev,
                    baseUrls: { ...prev.baseUrls, [prev.provider]: e.target.value },
                  }))
                }
              />
            </div>
          )}

          <div className="llm-row">
            <label className="llm-field-label">模型</label>
            <input
              className="llm-input"
              type="text"
              list={datalistId}
              value={currentModel}
              placeholder={provider?.defaultModel || ''}
              onChange={(e) =>
                setLocal((prev) => ({
                  ...prev,
                  models: { ...prev.models, [prev.provider]: e.target.value },
                }))
              }
            />
            <datalist id={datalistId}>
              {provider?.models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="llm-actions">
            <button className="btn btn-primary llm-save-btn" onClick={handleSave}>
              保存设置
            </button>
            {saved && <span className="llm-saved">已保存</span>}
            {isElectron && (
              <button
                className="btn btn-secondary llm-env-btn"
                onClick={() => window.electronAPI!.openEnvFile()}
              >
                编辑 .env
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
