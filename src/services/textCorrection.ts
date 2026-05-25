/**
 * 文本后处理 —— 热词修正 + LLM 纠错
 *
 * 两阶段上屏策略：
 * 1. ASR 原文立即上屏（零额外延迟）
 * 2. 后台静默修正后自动覆盖（仅 LLM 模式下，可配置）
 */

import type { SceneMode } from '../types';

// ── Static hot-word mapping ────────────────────────────────────────────

const HOT_WORD_MAP: Record<string, string> = {
  // ── 已有条目 ────────────────────────────────────────────────────────
  'react': 'React',
  'typescript': 'TypeScript',
  'type script': 'TypeScript',
  'java script': 'JavaScript',
  'javascript': 'JavaScript',
  'json': 'JSON',
  'jason': 'JSON',
  'api': 'API',
  'ap接口': 'API 接口',
  'ap ': 'API ',
  'hr': 'HR',
  'docker': 'Docker',
  'linux': 'Linux',
  'chat gpt': 'ChatGPT',
  'chatgpt': 'ChatGPT',
  'gpt': 'GPT',
  '咖啡喝茶': '咖啡和茶',
  'ok': 'OK',
  'okay': 'OK',

  // ── 代码托管 & 版本控制 ──────────────────────────────────────────────
  'github': 'GitHub',
  'git hub': 'GitHub',
  'gitlab': 'GitLab',
  'git lab': 'GitLab',
  'bitbucket': 'Bitbucket',

  // ── 前端框架 & 工具 ─────────────────────────────────────────────────
  'vue': 'Vue',
  'vuejs': 'Vue.js',
  'vue js': 'Vue.js',
  'nextjs': 'Next.js',
  'next js': 'Next.js',
  'nuxtjs': 'Nuxt.js',
  'nuxt js': 'Nuxt.js',
  'nodejs': 'Node.js',
  'node js': 'Node.js',
  'webpack': 'Webpack',
  'vite': 'Vite',
  'eslint': 'ESLint',
  'prettier': 'Prettier',
  'tailwind': 'Tailwind',
  'tailwindcss': 'TailwindCSS',
  'vscode': 'VS Code',
  'vs code': 'VS Code',

  // ── 编程语言 ─────────────────────────────────────────────────────────
  'python': 'Python',
  'golang': 'Golang',
  'rust': 'Rust',
  'swift': 'Swift',
  'kotlin': 'Kotlin',

  // ── 数据库 ──────────────────────────────────────────────────────────
  'mysql': 'MySQL',
  'my sql': 'MySQL',
  'mongodb': 'MongoDB',
  'mongo db': 'MongoDB',
  'redis': 'Redis',
  'postgresql': 'PostgreSQL',
  'sqlite': 'SQLite',

  // ── 运维 & 云 ───────────────────────────────────────────────────────
  'nginx': 'Nginx',
  'kubernetes': 'Kubernetes',
  'aws': 'AWS',
  'gcp': 'GCP',
  'azure': 'Azure',

  // ── AI / LLM ────────────────────────────────────────────────────────
  'openai': 'OpenAI',
  'open ai': 'OpenAI',
  'claude': 'Claude',
  'deepseek': 'DeepSeek',
  'deep seek': 'DeepSeek',
  'qwen': 'Qwen',
  'llama': 'Llama',
  'huggingface': 'HuggingFace',
  'hugging face': 'Hugging Face',
  'midjourney': 'Midjourney',
  'stable diffusion': 'Stable Diffusion',

  // ── 协议 & 网络缩写（≤5 字母，依赖 word boundary 保护）──────────────
  'http': 'HTTP',
  'https': 'HTTPS',
  'url': 'URL',
  'ssh': 'SSH',
  'html': 'HTML',
  'css': 'CSS',
  'sql': 'SQL',
  'sdk': 'SDK',
  'ide': 'IDE',
  'cli': 'CLI',
  'gui': 'GUI',
  'cpu': 'CPU',
  'gpu': 'GPU',
  'ram': 'RAM',
  'ssd': 'SSD',
  'ui': 'UI',
  'ux': 'UX',
  'pr': 'PR',

  // ── 产品 & 平台 ─────────────────────────────────────────────────────
  'macos': 'macOS',
  'mac os': 'macOS',
  'iphone': 'iPhone',
  'ipad': 'iPad',
  'wechat': 'WeChat',
  'we chat': 'WeChat',
  'alipay': 'Alipay',
  'powerpoint': 'PowerPoint',
  'power point': 'PowerPoint',
};

// ── Static correction ───────────────────────────────────────────────────

export interface CorrectionResult {
  corrected: string;
  changed: boolean;
  corrections: string[];
}

// ── User-defined custom words ──────────────────────────────────────────

const CUSTOM_WORDS_KEY = 'voiceflow_custom_words';

export interface CustomWord { from: string; to: string; }

export function getCustomWords(): CustomWord[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_WORDS_KEY) : null;
    return raw ? (JSON.parse(raw) as CustomWord[]) : [];
  } catch { return []; }
}

export function saveCustomWords(words: CustomWord[]): void {
  localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(words));
}

export function applyStaticCorrection(text: string): CorrectionResult {
  let result = text;
  const corrections: string[] = [];

  // Phase 1: multi-word patterns (longer matches first)
  const sortedKeys = Object.keys(HOT_WORD_MAP).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Short single-word ASCII keys (≤5 chars) get word boundaries to avoid
    // matching inside longer words, e.g. 'url' must not match inside 'curl'.
    const needsBoundary = /^[a-zA-Z]{1,5}$/.test(key);
    const regex = needsBoundary
      ? new RegExp(`\\b${escapedKey}\\b`, 'gi')
      : new RegExp(escapedKey, 'gi');
    const before = result;
    result = result.replace(regex, (match) => {
      // Preserve case pattern
      if (match === match.toUpperCase()) return HOT_WORD_MAP[key].toUpperCase();
      if (match[0] === match[0].toUpperCase()) {
        const v = HOT_WORD_MAP[key];
        return v[0].toUpperCase() + v.slice(1);
      }
      return HOT_WORD_MAP[key];
    });
    if (result !== before) {
      corrections.push(`${key} → ${HOT_WORD_MAP[key]}`);
    }
  }

  // User-defined corrections (highest priority, same word-boundary rules as built-in)
  for (const cw of getCustomWords()) {
    if (!cw.from || !cw.to) continue;
    const escapedFrom = cw.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const needsBoundary = /^[a-zA-Z]{1,5}$/.test(cw.from);
    const cwRegex = needsBoundary
      ? new RegExp(`\\b${escapedFrom}\\b`, 'gi')
      : new RegExp(escapedFrom, 'gi');
    const before = result;
    result = result.replace(cwRegex, cw.to);
    if (result !== before) corrections.push(`${cw.from} → ${cw.to}`);
  }

  return {
    corrected: result,
    changed: result !== text,
    corrections,
  };
}

// ── LLM correction (optional, requires API key) ─────────────────────────

const SCENE_PROMPTS: Record<SceneMode, string> = {
  '通用': `你是一个语音识别后处理助手。请纠正以下语音识别文本中的错误：
- 修复同音字错误（根据上下文判断正确用字）
- 修复中英混词的拼写和大小写（如 "jason"→"JSON"、"ap"→"API"、"r e a c t"→"React"）
- 保持原意不变，只修复明显的识别错误
- 直接返回修正后的文本，不要加任何解释`,
  '笔记': `你是一个学习笔记整理助手。请对以下语音识别文本进行整理：
- 修复识别错误（同音字、中英混词大小写）
- 补全缺失标点，使语句完整清晰
- 保留所有关键词和原意，不要删减内容
- 直接返回整理后的文本，不要加任何解释`,
  '纪要': `你是一个会议纪要助手。请将以下语音识别文本整理为会议纪要格式：
- 修复识别错误
- 提炼核心要点，使用简洁的陈述句
- 如有多个话题，适当分段
- 直接返回整理后的文本，不要加任何解释`,
  '面试': `你是一个表达优化助手。请优化以下语音识别文本的表达：
- 修复识别错误
- 使语言更正式、结构更清晰
- 保留原意，不要添加未提及的内容
- 直接返回优化后的文本，不要加任何解释`,
};

let llmConfig: { apiKey: string; baseUrl: string; model: string } | null = null;

export function configureLLM(config: { apiKey: string; baseUrl?: string; model?: string } | null) {
  if (config) {
    llmConfig = {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl || 'https://api.openai.com/v1',
      model: config.model || 'gpt-3.5-turbo',
    };
  } else {
    llmConfig = null;
  }
}

export function getLLMConfig() {
  return llmConfig;
}

export async function applyLLMCorrection(text: string, mode: SceneMode = '通用'): Promise<CorrectionResult> {
  if (!llmConfig) {
    return { corrected: text, changed: false, corrections: [] };
  }

  try {
    const response = await fetch(`${llmConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${llmConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: llmConfig.model,
        messages: [
          { role: 'system', content: SCENE_PROMPTS[mode] },
          { role: 'user', content: text },
        ],
        temperature: 0.1,
        max_tokens: Math.ceil(text.length * 1.5),
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
      console.warn('[TextCorrection] LLM request failed:', response.status);
      return { corrected: text, changed: false, corrections: [] };
    }

    const data = await response.json();
    const corrected = data.choices?.[0]?.message?.content?.trim() || text;

    return {
      corrected,
      changed: corrected !== text,
      corrections: corrected !== text ? ['LLM semantic correction'] : [],
    };
  } catch (err) {
    console.warn('[TextCorrection] LLM request error:', err);
    return { corrected: text, changed: false, corrections: [] };
  }
}

// ── Pipeline ────────────────────────────────────────────────────────────

export async function streamLLMCorrection(
  text: string,
  onChunk: (accumulated: string) => void,
  mode: SceneMode = '通用',
): Promise<CorrectionResult> {
  if (!llmConfig) return { corrected: text, changed: false, corrections: [] };
  try {
    const response = await fetch(`${llmConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llmConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: llmConfig.model,
        messages: [
          { role: 'system', content: SCENE_PROMPTS[mode] },
          { role: 'user', content: text },
        ],
        temperature: 0.1,
        max_tokens: Math.ceil(text.length * 1.5),
        stream: true,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok || !response.body) {
      console.warn('[TextCorrection] LLM stream request failed:', response.status);
      return { corrected: text, changed: false, corrections: [] };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let accumulated = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (data === '[DONE]') continue;
        try {
          const delta = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] })
            .choices?.[0]?.delta?.content;
          if (delta) { accumulated += delta; onChunk(accumulated); }
        } catch { /* skip malformed SSE line */ }
      }
    }

    const corrected = accumulated.trim() || text;
    return {
      corrected,
      changed: corrected !== text,
      corrections: corrected !== text ? ['LLM streaming correction'] : [],
    };
  } catch (err) {
    console.warn('[TextCorrection] LLM stream error:', err);
    return { corrected: text, changed: false, corrections: [] };
  }
}

export async function correctText(text: string): Promise<{
  finalText: string;
  immediateText: string;
  needsFollowUp: boolean;
}> {
  // Phase 1: static correction (fast, blocking, included in immediate output)
  const staticResult = applyStaticCorrection(text);
  const immediateText = staticResult.corrected;

  // Phase 2: LLM correction (if configured, background)
  if (llmConfig && staticResult.corrected === text) {
    // Only use LLM if static correction didn't change anything significant
    const llmResult = await applyLLMCorrection(text);
    if (llmResult.changed) {
      return { finalText: llmResult.corrected, immediateText, needsFollowUp: true };
    }
  }

  return {
    finalText: immediateText,
    immediateText,
    needsFollowUp: false,
  };
}
