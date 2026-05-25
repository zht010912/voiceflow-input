# VoiceFlow｜智能语音输入助手

## 项目简介

VoiceFlow 是一个面向多场景文本输入的桌面端智能语音输入助手，聚焦"提升文本输入效率"这一核心目标。当前版本基于 Electron 桌面端应用，集成 sherpa-onnx 离线语音识别引擎与 SenseVoice 多语言模型，支持离线语音转写、VAD 自动分句、全局热键启停、识别文本直接键入、智能标点还原、语言自动检测和文本导出等能力。

demo演示视频链接（百度网盘分享）： https://pan.baidu.com/s/1NmIrBLqSkRyj0hwGCmhsMQ?pwd=bfw1 提取码: bfw1

本项目希望解决学习、办公、灵感记录和多语言混合输入场景中的低效键盘输入问题。用户无需联网即可完成语音识别，并可将识别结果快速自动输入到当前应用或导出为 Markdown / TXT 文件。

LLM 智能整理作为可选增强能力提供，需用户自行配置 API Key；后续版本可继续扩展热词管理、场景化文本整理、效率统计、浏览器插件、移动端输入辅助或系统级输入法插件等能力。

## 作品背景与用户痛点

在日常学习与工作中，大量时间被消耗在键盘输入上。对于不擅长打字、需要记录灵感、进行多语言混合输入的用户而言，传统键盘输入效率低下。现有语音输入工具往往缺乏针对中文语境的智能后处理能力，识别结果需要大量手动修正。

## 核心功能

- **离线语音识别**：基于 sherpa-onnx + SenseVoice 模型，支持中/英/日/韩/粤 5 语言离线识别
- **VAD 自动分句**：自适应 RMS 能量检测，实时停顿切句、长句强制切分防截断，逐句上屏
- **F9 全局热键**：系统级快捷键一键启停录音，不打断当前工作流
- **直接键入**：识别文本自动键入当前活跃应用（剪贴板 + Ctrl+V / Cmd+V）
- **音视频文件导入**：支持 MP3/WAV/MP4/WebM 等常见格式，FFmpeg 非实时提取视频音轨，离线转写
- **场景模式**：通用/笔记/纪要/面试四种场景，联动 LLM 后处理提供不同风格文本整理
- **智能标点**：SenseVoice 内置 ITN 标点还原，自动添加标点符号
- **语言自动检测**：SenseVoice 自动识别语种，无需手动切换
- **可编辑文本区**：转录结果支持手动编辑修改，实时同步
- **历史记录**：自动保存最近录音会话，支持查看与删除
- **导出 Markdown / TXT**：转录文本导出为文件，含时间/语言/时长/字数元信息
- **使用统计**：今日输入字数 + 预估节省时间
- **玻璃拟态胶囊 UI**：无边框透明窗口，动态尺寸适配，全局半透明玻璃质感
- **LLM 智能整理**：可选 LLM 后处理（口语化整理、标点优化），需配置 API Key

## 技术架构

| 层面 | 方案 |
|------|------|
| 桌面端框架 | Electron |
| 前端框架 | React 18 + TypeScript 5 |
| 构建工具 | Vite 5 |
| 语音识别 | sherpa-onnx SenseVoice 离线 ASR（155MB 模型） |
| VAD 分句 | RMS 能量检测 + 自适应阈值（渲染进程） |
| Web fallback | Web Speech API（仅限 Chrome/Edge） |
| 视频音轨提取 | FFmpeg（主进程子进程） |
| 状态管理 | React Context + useReducer |
| 持久化存储 | localStorage + settings.json |
| 样式方案 | CSS Variables |
| 打包分发 | electron-builder |

MVP 在无后端、无 API Key 的情况下完全可运行。LLM 智能整理作为可选增强功能。

## 项目亮点

- **完全离线可用**：sherpa-onnx SenseVoice 模型本地运行，无后端、无 API Key 即可完成全部核心功能
- **FFmpeg 非实时音轨提取**：视频文件导入时，主进程调用 FFmpeg 直接提取 16kHz PCM 音轨，无需实时播放，处理速度远超实时
- **自适应 VAD 分句**：基于 RMS 能量检测 + 噪声基线校准 + 长句强制切分，有效防止 ASR 上下文溢出导致的长文本截断
- **场景感知 LLM 后处理**：四种场景模式提供不同的系统提示词，LLM 按场景风格整理文本
- **多系统可用**：适配 Windows 和 macOS 双平台

## 本地运行

```bash
# 安装依赖
npm install

# 下载离线 ASR 模型（首次必执行，155MB）
npm run setup

# Web 开发模式（使用 Web Speech API fallback）
npm run dev

# Electron 桌面端运行（使用 sherpa-onnx 离线 ASR）
npm run electron:dev

# 类型检查
npm run typecheck

# 生产构建
npm run build

# Electron 打包
npm run electron:build
```

> Electron 模式使用 sherpa-onnx 离线 ASR 引擎，无需联网。Web 开发模式使用浏览器内置 Web Speech API，建议使用 Chrome 或 Edge。

## 测试

```bash
# 单元测试（Vitest）
npm run test:run

# E2E 测试（Playwright + Mock）
npm run test:e2e

# 全量测试
npm run test:all
```

## Demo 视频

（录制后将在此处补充链接）

## 项目结构

```
voiceflow-input/
├── electron/
│   ├── main.cjs         # Electron 主进程（窗口 + ASR 引擎 + IPC）
│   └── preload.cjs      # IPC 桥接（contextBridge）
├── src/
│   ├── components/      # UI 组件
│   ├── hooks/           # 自定义 Hook（useSpeechRecognition）
│   ├── context/         # 全局状态管理
│   ├── services/        # 业务逻辑
│   ├── types/           # 类型定义
│   └── styles/          # 样式
├── vendor/
│   └── sherpa-onnx/     # ASR/VAD 模型（不入 git，npm run setup 下载）
├── scripts/
│   └── download-model.cjs  # 模型下载脚本
├── tests/
│   ├── unit/            # Vitest 单元测试
│   ├── e2e/             # Playwright E2E 测试
│   └── manual/          # 人工验收清单
├── docs/                # 项目文档
└── CLAUDE.md            # 开发上下文
```

## 第三方依赖

| 依赖 | 用途 | 协议 |
|------|------|------|
| electron | 桌面端框架 | MIT |
| react / react-dom | UI 框架 | MIT |
| typescript | 类型系统 | Apache 2.0 |
| vite | 构建工具 | MIT |
| @vitejs/plugin-react | Vite React 插件 | MIT |
| sherpa-onnx | 离线 ASR/VAD 引擎 | Apache 2.0 |
| ffmpeg-static | 视频音轨提取 | GPL 3.0 / LGPL 3.0 |
| electron-builder | 桌面端打包 | MIT |
| vitest | 单元测试 | MIT |
| playwright | E2E 测试 | Apache 2.0 |

## AI 辅助开发说明

本项目在开发过程中使用 Claude Code 辅助进行代码生成、重构、测试建议和文档整理。项目的产品定位、功能设计、任务拆分、验收标准、最终代码审查和 Demo 设计由团队成员完成。

## 后续迭代方向

- 热词管理与可视化词库编辑
- 浏览器插件（网页文本框直接语音输入）
- 移动端输入辅助组件
- 系统级输入法插件
