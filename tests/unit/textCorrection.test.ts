import { describe, it, expect } from 'vitest';
import { applyStaticCorrection } from '../../src/services/textCorrection';

describe('applyStaticCorrection', () => {
  // ── 已有测试 ────────────────────────────────────────────────────────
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

  // ── P0 扩充词条 ────────────────────────────────────────────────────
  it('corrects "github" to "GitHub"', () => {
    expect(applyStaticCorrection('代码放在github上').corrected).toContain('GitHub');
  });

  it('corrects "vue" to "Vue"', () => {
    expect(applyStaticCorrection('这个用vue写的').corrected).toContain('Vue');
  });

  it('corrects "python" to "Python"', () => {
    expect(applyStaticCorrection('我用python写脚本').corrected).toContain('Python');
  });

  it('corrects "mysql" to "MySQL"', () => {
    expect(applyStaticCorrection('数据库用mysql').corrected).toContain('MySQL');
  });

  it('corrects "openai" to "OpenAI"', () => {
    expect(applyStaticCorrection('调用openai的接口').corrected).toContain('OpenAI');
  });

  it('corrects "open ai" (with space) to "OpenAI"', () => {
    expect(applyStaticCorrection('调用open ai的接口').corrected).toContain('OpenAI');
  });

  it('corrects "deepseek" to "DeepSeek"', () => {
    expect(applyStaticCorrection('用deepseek模型').corrected).toContain('DeepSeek');
  });

  it('corrects "vscode" to "VS Code"', () => {
    expect(applyStaticCorrection('我用vscode开发').corrected).toContain('VS Code');
  });

  it('corrects "html" to "HTML"', () => {
    expect(applyStaticCorrection('写html页面').corrected).toContain('HTML');
  });

  it('corrects "css" to "CSS"', () => {
    expect(applyStaticCorrection('调整css样式').corrected).toContain('CSS');
  });

  it('corrects "wechat" to "WeChat"', () => {
    expect(applyStaticCorrection('发wechat消息').corrected).toContain('WeChat');
  });

  // ── word boundary 保护：短词不匹配到长词内部 ──────────────────────
  it('does NOT match "url" inside "curl"', () => {
    const r = applyStaticCorrection('curl https://example.com');
    expect(r.corrected).not.toContain('cURL');
    expect(r.corrected).not.toContain('cuURL');
  });

  it('does NOT match "css" inside "process"', () => {
    const r = applyStaticCorrection('process the files');
    expect(r.corrected).toBe('process the files');
  });

  it('matches standalone "url" correctly', () => {
    expect(applyStaticCorrection('这个url是什么').corrected).toContain('URL');
  });

  it('matches standalone "css" correctly', () => {
    expect(applyStaticCorrection('修改css文件').corrected).toContain('CSS');
  });
});
