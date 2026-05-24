import type { ExportPayload, ExportFormat, LanguageMode } from '@/types';

export function languageLabel(mode: LanguageMode): string {
  switch (mode) {
    case 'zh-CN': return '中文';
    case 'en-US': return 'English';
    case 'mixed': return '中英混合';
  }
}

export function countWords(text: string): number {
  if (!text) return 0;
  let count = 0;
  const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

  // Each CJK character = 1 word
  const cjkMatches = text.match(CJK_RE);
  if (cjkMatches) count += cjkMatches.length;

  // Remove CJK runs, then count remaining alphanumeric words by whitespace
  const nonCJK = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu, ' ');
  const words = nonCJK.split(/\s+/).filter((w) => /[a-zA-Z0-9]/.test(w));
  count += words.length;

  return count;
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDatetime(isoString: string): string {
  const d = new Date(isoString);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${day} ${h}:${mi}`;
}

export function generateMarkdown(payload: ExportPayload): string {
  const lines = [
    '# VoiceFlow 语音记录',
    '',
    `- 时间：${formatDatetime(payload.createdAt)}`,
    `- 识别语言：${languageLabel(payload.language)}`,
    `- 录音时长：${formatDuration(payload.duration)}`,
    `- 字数：${payload.wordCount}`,
    '',
    '## 内容',
    '',
    payload.content,
  ];
  return lines.join('\n');
}

export function generateTxt(payload: ExportPayload): string {
  const lines = [
    'VoiceFlow 语音记录',
    `时间：${formatDatetime(payload.createdAt)}`,
    `识别语言：${languageLabel(payload.language)}`,
    `录音时长：${formatDuration(payload.duration)}`,
    `字数：${payload.wordCount}`,
    '',
    payload.content,
  ];
  return lines.join('\n');
}

export function generateFileName(format: ExportFormat, date?: Date): string {
  const d = date || new Date();
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ext = format === 'markdown' ? '.md' : '.txt';
  return `VoiceFlow_${y}-${mo}-${day}_${h}-${mi}${ext}`;
}
