/**
 * VoiceFlow 语音识别准确度测试指标
 *
 * 用于比对预设原文和 VoiceFlow 实际识别结果，
 * 计算字错率 (CER) 和标点遗漏率等客观指标。
 */

// ── Types ────────────────────────────────────────────────────────────

export interface MetricsResult {
  /** 字错率 0-100%，编辑距离 / 原文长度 */
  cer: number;
  /** 原文长度（字符数，不含空格） */
  originalLength: number;
  /** 识别结果长度（字符数，不含空格） */
  recognizedLength: number;
  /** 编辑操作：替换次数 */
  substitutions: number;
  /** 编辑操作：删除次数 */
  deletions: number;
  /** 编辑操作：插入次数 */
  insertions: number;
  /** 原文标点总数 */
  punctuationTotal: number;
  /** 识别结果中缺失的标点数 */
  punctuationMissing: number;
  /** 标点遗漏率 0-100% */
  punctuationOmissionRate: number;
}

export interface TestRecord {
  id: number;
  category: string;
  original: string;
  recognized: string;
  metrics: MetricsResult;
  timestamp: string;
}

export interface TestReport {
  date: string;
  totalCases: number;
  results: TestRecord[];
  summaryByCategory: Record<string, {
    count: number;
    avgCER: number;
    avgPunctuationOmission: number;
  }>;
  overallAvgCER: number;
}

// ── Helpers ──────────────────────────────────────────────────────────

// Chinese punctuation: ， 。 ！ ？ 、 ； ： " " ' ' （ ） 《 》 【 】 … — ～
const CN_PUNCT = '，。！？、；：“”‘’（）《》【】…—～';
// English punctuation: , . ! ? ; : " ' ( )
const EN_PUNCT = ',.!?;:()';
const QUOTES = '"\'';

const PUNCTUATION = new Set([...CN_PUNCT, ...EN_PUNCT, ...QUOTES]);

function isPunctuation(ch: string): boolean {
  return PUNCTUATION.has(ch);
}

// ── Levenshtein distance ─────────────────────────────────────────────

function editDistance(a: string, b: string): {
  distance: number;
  substitutions: number;
  deletions: number;
  insertions: number;
} {
  // Remove spaces for fair comparison
  const s1 = a.replace(/\s/g, '');
  const s2 = b.replace(/\s/g, '');

  const m = s1.length;
  const n = s2.length;

  // DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,       // deletion
        dp[i][j - 1] + 1,       // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }

  // Backtrack to count operations
  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;

  let i = m, j = n;
  // Limit backtrack steps to avoid infinite loop on edge cases
  let steps = 0;
  const maxSteps = m + n + 10;

  while ((i > 0 || j > 0) && steps < maxSteps) {
    steps++;
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] && s1[i - 1] === s2[j - 1]) {
      // Match — no operation
      i--; j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      substitutions++;
      i--; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      deletions++;
      i--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      insertions++;
      j--;
    } else if (i > 0) {
      deletions++;
      i--;
    } else if (j > 0) {
      insertions++;
      j--;
    }
  }

  return { distance: dp[m][n], substitutions, deletions, insertions };
}

// ── Punctuation analysis ─────────────────────────────────────────────

function countPunctuation(text: string): number {
  let count = 0;
  for (const ch of text) {
    if (isPunctuation(ch)) count++;
  }
  return count;
}

function countMissingPunctuation(original: string, recognized: string): number {
  const origPunct: Record<string, number> = {};
  for (const ch of original) {
    if (isPunctuation(ch)) {
      origPunct[ch] = (origPunct[ch] || 0) + 1;
    }
  }

  const recogPunct: Record<string, number> = {};
  for (const ch of recognized) {
    if (isPunctuation(ch)) {
      recogPunct[ch] = (recogPunct[ch] || 0) + 1;
    }
  }

  let missing = 0;
  for (const [ch, count] of Object.entries(origPunct)) {
    const recogCount = recogPunct[ch] || 0;
    if (count > recogCount) {
      missing += count - recogCount;
    }
  }

  return missing;
}

// ── Public API ───────────────────────────────────────────────────────

export function computeMetrics(original: string, recognized: string): MetricsResult {
  const { substitutions, deletions, insertions } = editDistance(original, recognized);
  const originalLen = original.replace(/\s/g, '').length;
  const recognizedLen = recognized.replace(/\s/g, '').length;

  const cer = originalLen > 0
    ? parseFloat(((substitutions + deletions + insertions) / originalLen * 100).toFixed(1))
    : 0;

  const punctuationTotal = countPunctuation(original);
  const punctuationMissing = countMissingPunctuation(original, recognized);
  const punctuationOmissionRate = punctuationTotal > 0
    ? parseFloat((punctuationMissing / punctuationTotal * 100).toFixed(1))
    : 0;

  return {
    cer,
    originalLength: originalLen,
    recognizedLength: recognizedLen,
    substitutions,
    deletions,
    insertions,
    punctuationTotal,
    punctuationMissing,
    punctuationOmissionRate,
  };
}

export function createTestRecord(
  id: number,
  category: string,
  original: string,
  recognized: string,
): TestRecord {
  return {
    id,
    category,
    original,
    recognized,
    metrics: computeMetrics(original, recognized),
    timestamp: new Date().toISOString(),
  };
}

export function generateReport(records: TestRecord[]): TestReport {
  const byCategory: Record<string, { count: number; totalCER: number; totalPunctOmit: number }> = {};

  for (const r of records) {
    if (!byCategory[r.category]) {
      byCategory[r.category] = { count: 0, totalCER: 0, totalPunctOmit: 0 };
    }
    byCategory[r.category].count++;
    byCategory[r.category].totalCER += r.metrics.cer;
    byCategory[r.category].totalPunctOmit += r.metrics.punctuationOmissionRate;
  }

  const summaryByCategory: TestReport['summaryByCategory'] = {};
  for (const [cat, data] of Object.entries(byCategory)) {
    summaryByCategory[cat] = {
      count: data.count,
      avgCER: parseFloat((data.totalCER / data.count).toFixed(1)),
      avgPunctuationOmission: parseFloat((data.totalPunctOmit / data.count).toFixed(1)),
    };
  }

  const overallAvgCER = records.length > 0
    ? parseFloat((records.reduce((s, r) => s + r.metrics.cer, 0) / records.length).toFixed(1))
    : 0;

  return {
    date: new Date().toISOString().split('T')[0],
    totalCases: records.length,
    results: records,
    summaryByCategory,
    overallAvgCER,
  };
}
