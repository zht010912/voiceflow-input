/**
 * 口语化表达整理
 *
 * - 过滤口语填充词（嗯、呃、那个、就是说…）
 * - 合并重复表达（"我我"→"我"、"就是说就是说"→"就是说"）
 * - 整理冗余过渡词
 */

// ── Filler words ─────────────────────────────────────────────────────────

const CN_FILLER_PATTERNS: RegExp[] = [
  /^[嗯呃啊哦诶哎嗨嘿哟噢唔]+$/u,          // standalone interjections
  /^那个$/,
  /^就是说$/,
  /^然后呢$/,
  /^这个的话$/,
  /^所以呢$/,
];

const CN_LEADING_FILLERS = [
  '嗯，', '恩，', '呃，', '那个，', '就是说，', '然后呢，',
  '这个，', '那个那个，', '嗯嗯，', '啊，', '哦，',
  '嗯.', '恩.', '呃.', '那个.', '那个,', '就是说,',
];

const CN_TRAILING_FILLERS = [
  '，嗯', '，呃', '，那个', '吧这是', '对吧',
  ',嗯', ',呃',
];

// ── Duplicate patterns ───────────────────────────────────────────────────

const REPETITION_PATTERNS: [RegExp, string][] = [
  // Single character repetition (3+): "我我我" → "我"
  [/([一-鿿])\1{2,}/g, '$1'],
  // Two-char word repetition: "就是说就是说" → "就是说"
  [/([一-鿿]{2})\1{1,}/g, '$1'],
  // "我们吃完之后吃完之后" → "我们吃完之后"
  [/([一-鿿]{3,8})\1/g, '$1'],
];

// ── Transition word cleanup ──────────────────────────────────────────────

const TRANSITION_CLEANUP: [RegExp, string][] = [
  // "然后然后" → "然后"
  [/(然后){2,}/g, '然后'],
  // "所以所以" → "所以"
  [/(所以){2,}/g, '所以'],
  // "然后呢然后呢" → "然后呢"
  [/(然后呢){2,}/g, '然后呢'],
  // "就是说就是说" → "就是说"
  [/(就是说){2,}/g, '就是说'],
];

// ── Public API ──────────────────────────────────────────────────────────

export function normalizeText(text: string): string {
  if (!text) return text;

  let result = text;

  // Step 1: Remove leading filler words
  for (const filler of CN_LEADING_FILLERS) {
    if (result.startsWith(filler)) {
      result = result.slice(filler.length);
      result = result.trimStart();
      break;
    }
  }

  // Step 2: Remove trailing filler words
  for (const filler of CN_TRAILING_FILLERS) {
    if (result.endsWith(filler)) {
      result = result.slice(0, -filler.length);
      result = result.trimEnd();
      break;
    }
  }

  // Step 3: Remove standalone filler words (surrounded by spaces or punctuation)
  for (const pattern of CN_FILLER_PATTERNS) {
    // Only remove if they appear as standalone tokens
    result = result.replace(
      new RegExp(`(^|[，。！？,\.!\?\\s])(${pattern.source})([，。！？,\.!\?\\s]|$)`, 'gu'),
      '$1$3',
    );
  }

  // Step 4: Fix repetitions (characters and words)
  for (const [pattern, replacement] of REPETITION_PATTERNS) {
    result = result.replace(pattern, replacement);
  }

  // Step 5: Clean up transition word repetitions
  for (const [pattern, replacement] of TRANSITION_CLEANUP) {
    result = result.replace(pattern, replacement);
  }

  // Step 6: Clean up double punctuation
  result = result.replace(/[，,]{2,}/g, '，');
  result = result.replace(/[。\.]{2,}/g, '。');
  result = result.replace(/[！!]{2,}/g, '！');
  result = result.replace(/[？?]{2,}/g, '？');

  // Step 7: Trim leading/trailing whitespace
  result = result.trim();

  return result || text; // Return original if empty after normalization
}

export function countFillerWords(text: string): number {
  let count = 0;
  for (const filler of CN_LEADING_FILLERS) {
    if (text.includes(filler.replace(/[，,\.。]/g, ''))) count++;
  }
  for (const pattern of CN_FILLER_PATTERNS) {
    if (pattern.test(text)) count++;
  }
  return count;
}
