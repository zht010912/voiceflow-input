# VoiceFlow — Claude Code 项目上下文

## 项目背景
VoiceFlow 是一个面向多场景文本输入的智能语音输入助手，支持中文、英文及中英混合语音输入。
比赛版本采用 Electron 桌面端应用，后续具备扩展到 Web 版、浏览器插件等输入入口的能力。

## 技术栈
Electron | React 18 | Vite 5 | TypeScript 5 | Web Speech API | CSS Variables | localStorage

## 运行命令
- 安装：`npm install`
- 开发：`npm run dev`
- 构建：`npm run build`
- 类型检查：`npm run typecheck`

## MVP 约束
- 无后端、无 API Key 必须可运行
- 浏览器语音识别仅支持 Chrome/Edge（HTTPS 或 localhost）
- LLM 后处理仅作为增强功能，不可作为 MVP 强依赖

## 开发规范
- 语义化 commit：feat/fix/docs/style/refactor/chore/perf
- PR 描述包含：变更内容、修改模块、测试方式、影响范围
- 优先使用 Web 标准 API
- finalTranscript 与 interimTranscript 严格区分，避免重复追加
- 不使用第三方 Toast 库，用 statusMessage 状态提示替代

## 语言模式设计
- 中文模式：使用 `zh-CN` 语音识别
- 英文模式：使用 `en-US` 语音识别
- 中英混合模式：使用 `zh-CN` 识别 + 英文热词词库修正（非真正双语识别，需如实描述）

## 目录结构
```
src/
├── components/   # UI 组件
├── hooks/        # 自定义 Hook
├── context/      # 全局状态管理（Context + useReducer）
├── services/     # 业务逻辑（P1/P2 按需创建）
├── types/        # TypeScript 类型定义
├── data/         # 预设数据（P1 按需创建）
└── styles/       # 全局样式
```

## 禁止事项
1. 不要引入不必要的依赖（不引入 UI 组件库、状态管理库、路由库、Toast 库）
2. 不要把 LLM 作为 MVP 强依赖
3. 不要提交 .env 文件
4. 不要提交 .claude/settings.local.json
5. 不要提交 CC_WORKPLAN.md
6. 不要在 P0 阶段提前创建大量 P1/P2 文件
7. 不要在 README 中宣传尚未完成的功能
8. 不要在录音过程中允许切换语言
9. 不要使用「update」「fix」「test」「最终版」等无意义 commit message
10. 不要使用第三方 Toast 库，用 statusMessage 替代
11. 不要在 src/types/index.ts 中定义名为 SpeechRecognitionResult 的类型（避免与浏览器 API 冲突）
