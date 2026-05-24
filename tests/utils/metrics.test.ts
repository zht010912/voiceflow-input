import { describe, it, expect } from 'vitest';
import { computeMetrics, createTestRecord, generateReport } from './metrics';

describe('computeMetrics', () => {
  it('should return 0% CER for identical strings', () => {
    const result = computeMetrics('今天天气真好。', '今天天气真好。');
    expect(result.cer).toBe(0);
    expect(result.substitutions).toBe(0);
    expect(result.deletions).toBe(0);
    expect(result.insertions).toBe(0);
  });

  it('should detect missing punctuation (deletions)', () => {
    const result = computeMetrics('今天天气真好。', '今天天气真好');
    expect(result.cer).toBeGreaterThan(0);
    expect(result.punctuationTotal).toBe(1);
    expect(result.punctuationMissing).toBe(1);
    expect(result.punctuationOmissionRate).toBe(100);
  });

  it('should compute CER for substitutions', () => {
    const result = computeMetrics('今天天气真好。', '今天天气正好。');
    expect(result.cer).toBeGreaterThan(0);
    expect(result.substitutions).toBeGreaterThanOrEqual(1);
  });

  it('should detect missing comma and period', () => {
    const result = computeMetrics('我喜欢苹果，香蕉和橘子。', '我喜欢苹果香蕉和橘子');
    expect(result.punctuationTotal).toBe(2);
    expect(result.punctuationMissing).toBe(2);
  });

  it('should handle empty recognized string', () => {
    const result = computeMetrics('今天天气真好。', '');
    expect(result.cer).toBe(100);
    expect(result.originalLength).toBe(7);
    expect(result.recognizedLength).toBe(0);
    expect(result.deletions).toBeGreaterThan(0);
  });

  it('should handle empty original string', () => {
    const result = computeMetrics('', 'hello');
    expect(result.cer).toBe(0); // Original length is 0, no reference to compare
    expect(result.insertions).toBe(5);
  });

  it('should ignore spaces in comparison', () => {
    const result = computeMetrics('Hello world.', 'Helloworld.');
    expect(result.cer).toBe(0);
  });

  it('should handle completely different texts', () => {
    const result = computeMetrics('今天天气真好。', 'Hello world.');
    expect(result.cer).toBeGreaterThan(50);
  });

  it('should compute CER for insertion errors', () => {
    const ref = '今天天气真好。';
    const hyp = '今天天气真是好。';
    const result = computeMetrics(ref, hyp);
    // 真 好 → 真是好 (substitution: 好→是 + insertion: 好)
    expect(result.insertions + result.substitutions).toBeGreaterThanOrEqual(1);
  });

  it('should count English punctuation correctly', () => {
    const result = computeMetrics('Hello, world!', 'Hello world');
    expect(result.punctuationTotal).toBe(2);
    expect(result.punctuationMissing).toBe(2);
  });

  it('should count mixed CN/EN punctuation correctly', () => {
    const result = computeMetrics('我们使用 React，对吧？', '我们使用React对吧');
    expect(result.punctuationTotal).toBe(2);
    expect(result.punctuationMissing).toBeGreaterThanOrEqual(1);
  });
});

describe('createTestRecord', () => {
  it('should create a valid test record', () => {
    const record = createTestRecord(1, 'short-zh', '今天天气真好。', '今天天气真好');
    expect(record.id).toBe(1);
    expect(record.category).toBe('short-zh');
    expect(record.metrics).toBeDefined();
    expect(record.metrics.cer).toBeGreaterThan(0);
  });
});

describe('generateReport', () => {
  it('should generate summary by category', () => {
    const records = [
      createTestRecord(1, 'short-zh', '今天天气真好。', '今天天气真好'),
      createTestRecord(2, 'short-zh', '我喜欢苹果。', '我喜欢苹果'),
      createTestRecord(3, 'short-en', 'Hello world.', 'Hello world'),
    ];

    const report = generateReport(records);
    expect(report.totalCases).toBe(3);
    expect(report.summaryByCategory['short-zh']).toBeDefined();
    expect(report.summaryByCategory['short-zh'].count).toBe(2);
    expect(report.summaryByCategory['short-en'].count).toBe(1);
    expect(report.overallAvgCER).toBeGreaterThanOrEqual(0);
  });

  it('should handle empty records', () => {
    const report = generateReport([]);
    expect(report.totalCases).toBe(0);
    expect(report.overallAvgCER).toBe(0);
  });
});
