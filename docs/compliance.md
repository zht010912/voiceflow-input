# 合规说明

## 一、第三方依赖说明

| 依赖 | 版本 | 用途 | 协议 |
| ------ | ------ | ------ | ------ |
| electron | ^34.x | 桌面端框架 | MIT |
| react | ^18.x | UI 框架 | MIT |
| react-dom | ^18.x | DOM 渲染 | MIT |
| typescript | ^5.x | 类型系统 | Apache 2.0 |
| vite | ^5.x | 构建工具 | MIT |
| @vitejs/plugin-react | ^4.x | Vite React 插件 | MIT |
| sherpa-onnx | ^1.13.2 | 离线 ASR/VAD 引擎 | Apache 2.0 |
| electron-builder | ^25.x | 桌面端打包 | MIT |
| vitest | ^4.x | 单元测试 | MIT |
| @testing-library/react | ^16.x | React 测试工具 | MIT |
| jsdom | ^26.x | DOM 模拟 | MIT |
| playwright | ^1.x | E2E 测试 | Apache 2.0 |

## 二、AI 辅助开发说明

本项目在开发过程中使用 Claude Code 辅助进行代码生成、重构、测试建议和文档整理。项目的产品定位、功能设计、任务拆分、验收标准、最终代码审查和 Demo 设计由团队成员完成。AI 工具仅作为开发效率辅助，不替代团队成员对项目原创性、代码质量和最终交付内容的负责。

## 三、代码来源说明

本项目全部代码为团队成员原创开发，未复用第三方代码。

## 四、原创功能声明

以下功能为团队原创设计：

1. **产品设计与交互流程**：语音输入法的桌面端交互设计，包括 VAD 实时分句、语言切换保护、转录文本展示方式
2. **Electron 双进程架构**：Main 进程 sherpa-onnx 离线 ASR + Renderer 进程 RMS VAD 实时分句的 IPC 通信架构
3. **自适应 VAD 算法**：基于环境噪声校准的自适应能量检测分句算法
4. **文本处理逻辑**：智能标点规则引擎、口语化表达整理算法（P1）
5. **热词修正机制**：基于词库匹配的转录后文本替换修正方案（P1）
6. **中英混合输入方案**：基于多语言模型 + 热词修正的中英混合输入策略
