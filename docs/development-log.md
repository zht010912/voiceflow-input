# Development Log

## Day 1

### 已完成
- 项目初始化：Vite + React + TypeScript 脚手架搭建，含 typecheck 脚本
- 类型定义：AppState（7 字段）、AppAction（12 种）、LanguageMode（zh-CN/en-US/mixed）、预留 AppMode
- 全局状态管理：Context + useReducer，useAppState/useAppDispatch hooks
- 首页布局：Header 组件 + 全局样式 + CSS 变量 + 响应式设计
- Web Speech API 类型声明文件（speech.d.ts）
- useSpeechRecognition Hook：区分 finalTranscript/interimTranscript，避免重复追加；浏览器兼容检测；onend 自动重连；错误友好提示
- VoiceRecorder 组件：录音按钮 + 脉冲动画 + 录音中红色状态 + 浏览器不支持红色提示框
- LanguageSelector 组件：中文/English/中英混合三选一标签式切换，录音中禁用并视觉反馈
- TranscriptPanel 组件：实时显示 finalTranscript + interimTranscript，自动滚动到底部
- ActionBar 组件：清空/复制按钮，文本为空时 disabled，通过 statusMessage 提示操作结果
- StatusBanner：所有提示 2 秒后自动消失
- CLAUDE.md 长期规则
- README.md 初版（含 Electron 桌面端定位）
- docs/product-plan.md、docs/development-log.md、docs/compliance.md
- 产品定位从 Web/PWA 调整为 Electron 桌面端应用
- CC_WORKPLAN.md 本地执行计划（不提交）

### 问题与调整
- TypeScript 缺少 Web Speech API 类型 → 添加 src/types/speech.d.ts 声明文件
- tsconfig.node.json 缺少 composite: true → 调整为 emitDeclarationOnly + declaration 模式
- npm run dev 在 PowerShell 中因执行策略无法运行 → 临时使用 cmd 或调整执行策略
- 最终交付形态确认为 Electron 桌面端 → 更新 README/CLAUDE.md/product-plan
- 中英混合模式采用 zh-CN 识别 + 英文热词修正方案，非真正全自动双语识别
- 录音中切换语言容易导致状态异常 → 设计为录音中禁用语言切换 + statusMessage 提示
- 不使用第三方 Toast 库 → 使用 AppState.statusMessage + 2s setTimeout 自动消失

### 下一步
- 人工验证 P0 完整链路：录音 → 实时转写 → 复制/清空
- 进入 P1 核心亮点开发：智能标点、口语整理、热词修正、效率统计

## Day 2

### 已完成
- P0 初始阶段通过连续 commit 完成项目骨架和核心语音输入链路
- 四层测试体系搭建完成：
  - L1 静态检查：tsc + vite build 零错误
  - L2 单元测试：Vitest 26 个用例覆盖所有 Reducer action
  - L3 E2E 测试：Playwright + Mock SpeechRecognition 12 个用例覆盖完整交互流程
  - L4 人工验收：清单已就绪（30+ 测试项）
- Mock SpeechRecognition 自包含重构：修复 helper 内联、onend 触发、数字索引缺失问题
- LanguageSelector 交互修复：HTML disabled → aria-disabled，录音中点击可显示友好提示
- Git 协作流程规范化：
  - main → 稳定分支
  - dev → 日常集成分支
  - feature/* → 新功能开发分支，通过 PR 合并到 dev
- 新增 `.github/pull_request_template.md` PR 模板

### 问题与调整
- E2E 测试初期 Mock 因 .toString() 丢失外部 helper 函数 → 重构为全部内联
- Mock stop() 未触发 onend 导致状态残留 → stop/abort 中增加 onend 回调
- LanguageSelector HTML disabled 导致点击事件无法触发 statusMessage → 改用 aria-disabled

### 下一步
- 执行 L4 人工验收（按 tests/manual/p0-manual-test-checklist.md）
- P0 四层全部通过后进入 P1 开发（智能标点、口语整理、热词修正、效率统计）

## Day 3

### 已完成
-

### 问题与调整
-

### 下一步
-
