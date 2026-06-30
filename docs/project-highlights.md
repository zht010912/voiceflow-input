# 项目亮点与素材积累

> 本文件持续记录开发过程中的技术挑战、解决方案、创新亮点和展示素材。最终可摘录到 README、Demo 视频和答辩中。

## 一、核心技术挑战与解决方案

### 挑战 1：Web Speech API 实时转写文本重复追加

**现象：**
连续说话时，转录文本出现重复累积——"我今天" / "我今天想" / "我今天想做" 全部被拼接到 transcript 中，导致显示为 "我今天我今天想我今天想做"。

**原因分析：**
浏览器 SpeechRecognition 在 `continuous=true` + `interimResults=true` 模式下，
每次 `onresult` 事件都会携带自录音开始以来的全部识别结果。
如果简单地将每次 interim result 追加到 transcript，必然产生重复。

**解决方案：**
区分两种转录文本：

- `finalTranscript`：仅累积 `isFinal=true` 的确认结果，每次追加新确认部分
- `interimTranscript`：每次 `onresult` 完全替换为当前临时结果

显示逻辑：`finalTranscript + interimTranscript`
保存逻辑：仅 final result 写入正式 transcript

**技术要点：**

- 通过 `event.resultIndex` 确定增量结果，避免重复处理
- 使用 `useRef` 跟踪已累积的 final text，避免 React 状态异步导致的时序问题
- `recognition.continuous=true` 在停顿后自动触发 `onend`，需在 hook 内部实现自动重连

### 挑战 2：Electron 离线 VAD 实时分句方案选型

**背景：**
MVP 初期采用 push-to-talk（手动起止录音 → 批量识别），用户体验差。需要实现"说话过程中自动检测停顿、逐句识别上屏"的 VAD 实时分句效果。

**技术路线探索（两次失败）：**

<!-- markdownlint-disable MD013 -->
| 方案 | 技术栈 | 失败原因 |
| ------ | -------- | ---------- |
| v1: sherpa-onnx WASM VAD | sherpa-onnx + Silero VAD 模型 | WASM 版无法从文件系统加载 ONNX 模型（"Please pass model data or initialize the session outside of this function"） |
| v2: @ricky0123/vad-web | onnxruntime-web + Silero VAD | onnxruntime-web WASM 文件（ort-wasm-simd-threaded.mjs）与 Vite 依赖预构建不兼容 |
| v3: 纯 JS RMS 能量检测 | AudioContext + ScriptProcessorNode | ✅ 零外部依赖，成功运行 |
<!-- markdownlint-enable MD013 -->

**v3 最终方案：**

- AudioContext 16000Hz + ScriptProcessorNode 实时音频采集（512 samples/frame，32ms）
- RMS = sqrt(mean(sample²)) 计算每帧能量
- 连续 25 帧静音（~800ms）→ 自动切句 → IPC 送 sherpa-onnx SenseVoice 逐句识别
- 自适应噪声阈值：录音前 500ms 采集环境噪声，动态计算 speechThreshold = max(noiseFloor × 3, 0.010)

**待优化方向：**

- 频域加权（对语音敏感频段加权，提高信噪比）
- 迟滞阈值（上下两个阈值避免短暂停顿误切）
- ASR 并行化（当前逐句串行识别，可改为并发提升响应速度）

### 挑战 3：Electron 双进程离线 ASR 架构

**背景：**
Web Speech API 在 Electron 中不可用（service-not-allowed），需要替换为离线引擎。

**方案：**

- Main 进程：加载 sherpa-onnx SenseVoice 模型（155MB），提供 transcribe-audio IPC handler
- Renderer 进程：getUserMedia 音频采集 + RMS VAD 分句 + IPC 调用 ASR
- 通信：ipcMain.handle / ipcRenderer.invoke，音频数据以 Float32Array 传输

**技术要点：**

- Windows 原生音频库编译失败（naudiodon2 缺 VS、node-record-lpcm16 缺 SoX）→ 改用 getUserMedia
- package.json `"type": "module"` 导致 .js 文件被按 ES module 解析 → Electron 文件改为 .cjs
- SenseVoice 模型自动检测语言（zh/en/ja/ko/yue），无需手动切换

---

## 二、原创功能亮点

### 2.1 自适应 VAD 实时分句算法

- 纯 JS 实现 RMS 能量检测，零外部依赖
- 录音前 500ms 自动校准环境噪声基线，动态计算语音阈值
- 最短语音帧数保护（8 帧 ~256ms），避免瞬时噪声误触发
- 静音尾帧剔除（切句时丢弃末尾静音帧），保证识别片段纯净

### 2.2 中英混合输入方案

- 不是简单的语言切换，而是"中文语音识别引擎 + 英文热词词库修正"
- 适合中文语境下夹杂英文术语的输入场景（如 "我们在做 RAG 的时候需要考虑 LLM 的 context window"）
- SenseVoice 自动语种检测，无需手动切换

### 2.3 录音中语言切换保护

- 录音过程中语言选择器自动 disabled，防止切换语言导致识别状态异常
- 点击时通过 statusMessage 友好提示"请停止录音后再切换语言"
- 使用 aria-disabled 替代 HTML disabled，保留点击事件以显示提示

### 2.4 离线优先、零后端零 API Key

- Electron 模式：sherpa-onnx SenseVoice 离线 ASR，无需联网
- Web fallback 模式：浏览器内置 Web Speech API（仅限 Chrome/Edge）
- 无后端服务器、无数据库、无 API Key 即可完整运行
- LLM 智能整理仅作为可选增强功能，不阻塞核心体验

### 2.5 全局热键上屏

- F9 全局热键控制录音起止，在任意应用中按下即可开始语音输入
- 识别文字通过剪贴板 + Ctrl+V 自动注入当前活跃应用的光标位置，零新依赖
- 录音时任务栏图标叠加红点指示（nativeImage 动态生成 + setOverlayIcon）
- 热键可在设置中手动调整（F1-F12 / Ctrl+Letter / Alt+Letter），支持按键捕获
- 录音按钮和热键双通道触发，统一的状态管理确保上下文正确清理

### 2.6 VAD 识别精度优化

- 前导语音缓冲（128ms）：消除句首辅音和轻声丢失
- 迟滞双阈值：开始阈值高（3x 噪声）防误触，结束阈值低（1.8x 噪声）防句尾截断
- 浏览器噪声抑制（noiseSuppression + echoCancellation + autoGainControl）
- 尾帧裁剪优化（800ms → 256ms），保留句尾弱音
- 校准期智能跳帧：高能量疑似语音帧不参与噪声计算

### 2.7 零第三方 UI 依赖

- 不使用 UI 组件库（MUI/Ant Design）、状态管理库（Redux/Zustand）、路由库（React Router）、Toast 库
- 全部使用 Web 标准 API + CSS Variables + React Context
- 打包体积小，加载速度快

### 2.8 FFmpeg 非实时视频音轨提取

- 视频文件导入时，主进程 `spawn` FFmpeg 子进程直接提取 16kHz mono PCM 音轨
- 绕开 `<video>` 元素的 1x 实时播放限制，10 分钟视频约 10-30 秒完成提取
- 音频文件走 Web Audio API `decodeAudioData()` 快速解码，双路径各取所长
- 重叠分段（10s/段 + 2s 重叠）防止 ASR 边界切词丢失

### 2.9 自适应长句 VAD 防截断

- 连续语音超过 ~8 秒时强制切句（MAX_SEGMENT_FRAMES=250），防止 sherpa-onnx 上下文溢出
- 切句时保留重叠帧（OVERLAP_FRAMES=16, ~0.5s），避免词尾丢失
- 噪声基线缓存（cachedNoiseFloor）：后续录音跳过校准阶段，零延迟开始
- 录音停止时强制 flush 残留语音段，不留未识别内容

---

## 三、架构与设计决策

| 决策 | 选择 | 理由 |
| ------ | ------ | ------ |
| 桌面框架 | Electron | 比赛定位桌面端，支持 Node.js 直接调用原生 ASR 库 |
| 离线 ASR | sherpa-onnx SenseVoice | 离线运行、多语言自动检测、Node.js binding 成熟 |
| VAD 方案 | 纯 JS RMS 能量检测 | WASM 方案两次失败，纯 JS 零依赖且可控 |
| 构建工具 | Vite 5 | HMR 极快，TypeScript 原生支持 |
| 状态管理 | Context + useReducer | 状态简单，不需要 Redux 复杂度 |
| 样式方案 | CSS Variables | 零依赖，天然支持深色模式扩展 |
| 持久化 | localStorage | 无需后端数据库，数据本地化 |
| Toast 替代 | statusMessage + 2s 自动消失 | 不引入额外依赖，状态可控 |
| 类型命名 | 避免 `SpeechRecognitionResult` | 防止与浏览器内置类型冲突 |

---

## 四、效率数据与对比（待实测）

- 语音输入速度 vs 键盘输入速度对比
- 智能标点前后的文本编辑成本对比
- 口语整理前后的文本可读性对比
- 热词修正准确率
- VAD 切句准确率（不同噪声环境）

---

## 五、Demo 可用素材清单

### 截图（待补充）

- [ ] 胶囊悬浮态 + 背景辉光
- [ ] 录音中状态（紫色胶囊光晕 + 脉冲动画）
- [ ] 展开面板：可编辑 textarea + interim 实时预览
- [ ] 场景模式四选一（通用/笔记/纪要/面试）
- [ ] 音视频文件导入：spinner 进度 → 转录结果
- [ ] 设置面板（热键 + VAD 切句速度 + LLM 纠错 + 自定义纠错词）
- [ ] 导出 Markdown/TXT 菜单
- [ ] 历史记录面板

### 动图/GIF（待补充）

- [ ] 完整录音→VAD 自动分句→逐句上屏流程
- [ ] 导入视频文件 → FFmpeg 提取 → 转录完成全流程
- [ ] 场景模式切换 + LLM 纠错效果对比
- [ ] F9 全局热键在任意应用中一键输入

### 对比素材（待补充）

- [ ] 语音输入 vs 键盘输入效率对比
- [ ] 原始转录 vs 智能标点后对比
- [ ] 原始转录 vs 口语整理后对比

---

## 六、开发过程中的技术决策记录

### 决策 1：不使用第三方 Toast 库

- **时间**：Day 1
- **背景**：需要操作提示（复制成功/清空/错误）
- **方案对比**：react-hot-toast vs 自建 statusMessage
- **选择**：自建 statusMessage + 2s setTimeout 自动消失
- **理由**：零依赖，完全可控，2s 延迟足够用户感知

### 决策 2：最终交付形态从 Web/PWA 调整为 Electron 桌面端

- **时间**：Day 1
- **背景**：用户确认最终交付为桌面端应用
- **影响**：移除 PWA 需求，增加 Electron 打包计划；核心代码不变
- **调整**：README、product-plan、CLAUDE.md 定位描述更新

### 决策 3：P0 优先建立测试机制再进入 P1

- **时间**：Day 1
- **背景**：用户实测发现 Bug，此前仅通过 typecheck/build 验收不充分
- **调整**：建立 L1-L4 四层测试体系（Vitest + Playwright + Mock + 人工验收）
- **影响**：P1 开发推迟，但后续功能质量有保障

### 决策 4：VAD 采用纯 JS RMS 能量检测

- **时间**：Day 3
- **背景**：sherpa-onnx WASM VAD 和 vad-web 两次尝试均失败
- **选择**：AudioContext + ScriptProcessorNode 自研 RMS VAD
- **理由**：零依赖、完全可控、2 小时内完成实现和调试
- **代价**：精确度不如 Silero VAD 模型，需后续频域加权优化

### 决策 5：基于 Claude Code 的自动化语音准确度测试

- **时间**：Day 5
- **背景**：F9 上屏功能使 CC 输入框能直接接收 VoiceFlow 识别文字，为自动化测试创造了条件
- **方案**：CC 逐条展示预设原文 → 用户按 F9 朗读 → 识别文字回传 CC → CC 自动计算 CER/标点遗漏率并汇总报告
- **理由**：用 Levenshtein 编辑距离精确量化准确度（CER），替代主观"好不好"判断；6 类 35 条测试文稿覆盖核心场景
- **影响**：L4 人工验收从主观感受升级为客观数据，可持续追踪版本间准确度变化

---

> 本文件持续更新。每次遇到有价值的技术挑战、解决方案或展示素材时，及时补充。
