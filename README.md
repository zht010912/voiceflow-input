# VoiceFlow｜智能语音输入助手

## 项目简介

VoiceFlow 是一个面向多场景文本输入的智能语音输入助手，支持中文、英文及中英混合语音输入。项目围绕"提升文本输入效率"这一核心目标，提供实时语音转写、智能标点、口语化表达整理、热词词库修正、场景化文本生成和效率统计等能力，帮助用户在学习笔记、会议记录、办公写作、内容创作和求职表达等场景中降低打字成本。

本次比赛版本采用 Electron 桌面端应用，提供完整的本地语音输入体验，后续可扩展为 Web 版、浏览器插件、移动端输入辅助工具或系统级输入法插件。

## 作品背景与用户痛点

在日常学习与工作中，大量时间被消耗在键盘输入上。对于不擅长打字、需要记录灵感、进行多语言混合输入的用户而言，传统键盘输入效率低下。现有语音输入工具往往缺乏针对中文语境的智能后处理能力，识别结果需要大量手动修正。

## 核心功能

- **实时语音转写**：基于 Electron 内置 Chromium 的 Web Speech API，本地化语音识别
- **智能标点**：自动为识别文本添加标点符号
- **口语整理**：自动去除语气词、重复表达
- **热词修正**：支持自定义专业术语词库，自动替换修正
- **场景模式**：通用输入 / 学习笔记 / 会议纪要 / 面试表达
- **效率统计**：实时统计输入字数、录音时长、输入速度和节省时间
- **历史记录**：转录历史回顾与复用

## 技术架构

| 层面 | 方案 |
|------|------|
| 桌面端框架 | Electron |
| 前端框架 | React 18 + TypeScript 5 |
| 构建工具 | Vite 5 |
| 语音识别 | Web Speech API（Chromium 内核原生支持） |
| 状态管理 | React Context + useReducer |
| 持久化存储 | localStorage |
| 样式方案 | CSS Variables |
| 打包分发 | electron-builder |

MVP 在无后端、无 API Key 的情况下完全可运行。LLM 智能整理作为可选增强功能。

## 本地运行

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 类型检查
npm run typecheck

# 生产构建
npm run build
```

> 语音识别功能需要浏览器支持 Web Speech API，建议使用 Chrome 或 Edge。开发时 localhost 自动享有麦克风权限。

## 桌面端运行

```bash
# 安装依赖
npm install

# 开发模式（浏览器中调试）
npm run dev

# 桌面端运行
npm run electron:dev

# 打包为可执行文件
npm run electron:build
```

> 语音识别功能需要 Chromium 内核支持，Electron 内置该能力。

## Demo 视频

（录制后将在此处补充链接）

## 项目结构

```
voiceflow-input/
├── src/
│   ├── components/   # UI 组件
│   ├── hooks/        # 自定义 Hook
│   ├── context/      # 全局状态管理
│   ├── services/     # 业务逻辑
│   ├── types/        # 类型定义
│   └── styles/       # 样式
├── docs/             # 项目文档
└── CLAUDE.md         # 开发上下文
```

## 第三方依赖

| 依赖 | 用途 | 协议 |
|------|------|------|
| react | UI 框架 | MIT |
| react-dom | DOM 渲染 | MIT |
| typescript | 类型系统 | Apache 2.0 |
| vite | 构建工具 | MIT |
| @vitejs/plugin-react | Vite React 插件 | MIT |

## AI 辅助开发说明

本项目在开发过程中使用 Claude Code 辅助进行代码生成、重构、测试建议和文档整理。项目的产品定位、功能设计、任务拆分、验收标准、最终代码审查和 Demo 设计由团队成员完成。

## 后续迭代方向

- 浏览器插件（网页文本框直接语音输入）
- 移动端输入辅助组件
- 系统级输入法插件
- 多语言实时翻译
- 离线语音识别（本地模型）
