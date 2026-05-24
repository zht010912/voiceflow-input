/**
 * 文本后处理 —— 热词修正 + LLM 纠错
 *
 * 两阶段上屏策略：
 * 1. ASR 原文立即上屏（零额外延迟）
 * 2. 后台静默修正后自动覆盖（仅 LLM 模式下，可配置）
 */

// ── Static hot-word mapping ────────────────────────────────────────────

const HOT_WORD_MAP: Record<string, string> = {
  // 中英混词 → 正确写法（大小写修正）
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
  // 同音字纠错（中文）
  '咖啡喝茶': '咖啡和茶',
  // 常见英文缩写
  'ok': 'OK',
  'okay': 'OK',
};

// ── Static correction ───────────────────────────────────────────────────

export interface CorrectionResult {
  corrected: string;
  changed: boolean;
  corrections: string[];
}

export function applyStaticCorrection(text: string): CorrectionResult {
  let result = text;
  const corrections: string[] = [];

  // Phase 1: multi-word patterns (longer matches first)
  const sortedKeys = Object.keys(HOT_WORD_MAP).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    const regex = new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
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

  return {
    corrected: result,
    changed: result !== text,
    corrections,
  };
}

// ── LLM correction (optional, requires API key) ─────────────────────────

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

export async function applyLLMCorrection(text: string): Promise<CorrectionResult> {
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
          {
            role: 'system',
            content: `你是一个语音识别后处理助手。请纠正以下语音识别文本中的错误：
- 修复同音字错误（根据上下文判断正确用字）
- 修复中英混词的拼写和大小写（如 "jason"→"JSON"、"ap"→"API"、"r e a c t"→"React"）
- 保持原意不变，只修复明显的识别错误
- 直接返回修正后的文本，不要加任何解释`,
          },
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
