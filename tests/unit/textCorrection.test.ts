import { describe, it, expect } from 'vitest';
import { applyStaticCorrection } from '../../src/services/textCorrection';

describe('applyStaticCorrection', () => {
  it('corrects "jason" to "JSON"', () => {
    const r = applyStaticCorrection('这个API接口需要传一个jason格式的参数');
    expect(r.corrected).toContain('JSON');
    expect(r.changed).toBe(true);
  });

  it('corrects "react" to "React"', () => {
    const r = applyStaticCorrection('我们团队使用react开发前端项目');
    expect(r.corrected).toContain('React');
  });

  it('corrects "typescript" to "TypeScript"', () => {
    const r = applyStaticCorrection('这个项目用typescript写的');
    expect(r.corrected).toContain('TypeScript');
  });

  it('corrects "chat gpt" to "ChatGPT"', () => {
    const r = applyStaticCorrection('我用chat gpt查了一下');
    expect(r.corrected).toContain('ChatGPT');
  });

  it('corrects "ap接口" to "API 接口"', () => {
    const r = applyStaticCorrection('这个ap接口需要传参');
    expect(r.corrected).toContain('API 接口');
  });

  it('corrects "咖啡喝茶" to "咖啡和茶"', () => {
    const r = applyStaticCorrection('我喜欢咖啡喝茶');
    expect(r.corrected).toContain('咖啡和茶');
  });

  it('returns unchanged for normal text', () => {
    const r = applyStaticCorrection('今天天气真好');
    expect(r.corrected).toBe('今天天气真好');
    expect(r.changed).toBe(false);
  });

  it('handles empty string', () => {
    const r = applyStaticCorrection('');
    expect(r.corrected).toBe('');
    expect(r.changed).toBe(false);
  });
});
