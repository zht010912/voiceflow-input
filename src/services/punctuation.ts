/**
 * 智能标点引擎 —— 纯规则驱动
 *
 * 为 ASR 输出补全/修正标点符号。规则基于中文和英文的标点使用习惯。
 */

const CN_ENDING_PUNCT = new Set(['。', '！', '？', '…', '~', '～', '」', '』', '》', '）', '】']);
const EN_ENDING_PUNCT = new Set(['.', '!', '?', ')', ']']);

function isChinese(ch: string): boolean {
  return /[一-鿿]/.test(ch);
}


function getEffectiveEndingPunct(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';

  const lastChar = trimmed[trimmed.length - 1];
  const hasEnding = CN_ENDING_PUNCT.has(lastChar) || EN_ENDING_PUNCT.has(lastChar);

  // Determine the correct ending punctuation
  let desired = '';
  const body = hasEnding ? trimmed.slice(0, -1) : trimmed;

  if (isExclamation(body)) desired = '！';
  else if (isQuestion(body)) desired = '？';
  else if (!hasEnding) {
    if (isChinese(lastChar)) desired = '。';
    else if (/[a-zA-Z]/.test(lastChar)) desired = '.';
  }

  // If text already has ending punct and we want to change it
  if (hasEnding && desired && lastChar !== desired) return desired;

  // If text has no ending punct, return the desired one
  if (!hasEnding && desired) return desired;

  return '';
}

function isQuestion(text: string): boolean {
  const questionMarkers = [
    /[什么怎哪谁何几多少][一-鿿]*[？?]?$/,
    /[吗呢呀][？?]?$/,
    /^(what|who|where|when|why|how|which|whose|whom|can|could|would|will|shall|should|is|are|was|were|do|does|did|has|have|had|may|might|must)\b/i,
    /\?$/,
  ];
  return questionMarkers.some(r => r.test(text));
}

function isExclamation(text: string): boolean {
  if (/[！!]$/.test(text)) return true;
  if (/[啊吧呀哇啦耶呢哦哈嘿哟]{2,}$/.test(text)) return true;
  if (/太好了|太棒了|太赞了|太厉害了/.test(text)) return true;
  if (/真[一-鿿]{1,3}[啊呀哇啦]/.test(text)) return true;
  return false;
}

// ── Public API ──────────────────────────────────────────────────────────

export function applyPunctuation(text: string): string {
  if (!text) return text;

  let result = text.trim();
  if (!result) return text;

  // Fix: ensure sentence ends with appropriate punctuation
  const lastChar = result[result.length - 1];
  const hasEnding = CN_ENDING_PUNCT.has(lastChar) || EN_ENDING_PUNCT.has(lastChar);
  const ending = getEffectiveEndingPunct(result);
  if (ending) {
    if (hasEnding) {
      result = result.slice(0, -1) + ending;
    } else {
      result += ending;
    }
  }

  // Fix: ensure Chinese text doesn't end with English period when it should have Chinese period
  if (result.endsWith('.') && isChinese(result[result.length - 2] || '')) {
    result = result.slice(0, -1) + '。';
  }

  // Fix: English text that should end with ? but has .
  if (result.endsWith('.') && isQuestion(result.slice(0, -1))) {
    result = result.slice(0, -1) + '?';
  }

  return result;
}
