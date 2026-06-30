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

- Electron 桌面端迁移：
  - 创建 electron/main.cjs（窗口管理 + IPC 服务）和 preload.cjs（contextBridge）
  - package.json 新增 electron 入口和 electron:dev / electron:build 脚本
- 离线 ASR 引擎选型与验证：
  - 调研 fcitx5-vinput 参考项目，分析可行性
  - V1 验证：sherpa-onnx + SenseVoice 在 Windows 上可用
  - 集成 sherpa-onnx SenseVoice 模型（155MB），支持中/英/日/韩/粤 5 语言
- sherpa-onnx ASR 集成：
  - main.cjs 加载 SenseVoice 模型，提供 transcribe-audio IPC handler
  - preload.cjs 暴露 transcribeAudio / getASRStatus IPC 接口
  - useSpeechRecognition.ts 重写 Electron 模式：getUserMedia + MediaRecorder → IPC 送 ASR
  - Web 模式保留 Web Speech API 作为 fallback
- 模型下载脚本：scripts/download-model.cjs（支持 curl + tar）
- .gitignore 更新：排除 vendor/（模型文件）、release/（electron-builder 输出）
- vite.config.ts 调整：open: false（避免 Electron 开发时弹出浏览器）
- Git 工作流：2 次 commit + push + PR #2 → merge 到 dev
- R1 复盘：识别模式从 push-to-talk → VAD 实时分句的必要性讨论
- 方案 B 确认：VAD 静音检测自动切句 + SenseVoice 逐句识别

### VAD 分句识别实现

- 技术路线探索：
  - v1: sherpa-onnx WASM VAD → 失败（WASM 无法加载 Silero VAD 模型文件）
  - v2: @ricky0123/vad-web → 失败（onnxruntime-web 与 Vite/Electron WASM 兼容性问题）
  - v3: 纯 JS RMS 能量检测 VAD → 成功
- RMS VAD 实现：
  - AudioContext 16000Hz + ScriptProcessorNode 实时音频采集
  - RMS 能量计算：sqrt(mean(sample^2))
  - 静音检测：连续 25 帧（~800ms）低于阈值 → 自动切句
  - 逐句送 sherpa-onnx SenseVoice ASR，结果追加到 transcript
  - 自适应噪声阈值：录音前 500ms 采集环境噪声，动态计算 speechThreshold
- IPC 接口简化：
  - 移除高频 session 流模式（startSession/sendAudioChunk/stopSession/onSegment）
  - 保留简洁 RPC：transcribeAudio（语音段 → 文本）
- Git 工作流：commit + push + PR #3 → merge 到 main

### 问题与调整

- Web Speech API 在 Electron 中不可用（service-not-allowed）→ 替换为 sherpa-onnx 离线引擎
- Windows 原生音频库编译失败（naudiodon2 缺 VS、node-record-lpcm16 缺 SoX）→ 改用 getUserMedia
- package.json "type": "module" 导致 .js 文件被按 ES module 解析 → 改为 .cjs
- sherpa-onnx WASM VAD 无法加载模型文件（silero-vad-model Init 错误）→ 切换为纯 JS VAD
- @ricky0123/vad-web 的 onnxruntime-web WASM 在 Vite/Electron 下不兼容 → 移除依赖
- RMS 固定阈值不适应不同环境噪声 → 改为自适应校准
- GitHub HTTPS 连接时断时续，部分 push 需多次重试

### 下一步

- VAD 逐句识别的精确度优化（频域加权、迟滞阈值、ASR 并行化）
- P1 功能开发：智能标点规则引擎、口语整理、热词修正、效率统计

## Day 4

### 已完成

- 文档全面更新：product-plan、project-highlights、development-log、compliance、README、CLAUDE.md 同步至当前技术栈
- F9 全局热键上屏功能：
  - Electron globalShortcut API 注册 F9 全局热键，默认 F9，可在设置中手动修改
  - 主进程剪贴板 + PowerShell Ctrl+V 实现文字注入到当前活跃应用（零新依赖）
  - 剪贴板保存/恢复机制，避免覆盖用户原有内容
  - 录音时任务栏图标叠加红点指示（nativeImage 动态生成 16x16 红点 + setOverlayIcon）
  - 录音按钮和热键双通道触发，通过 useEffect 统一上下文清理逻辑
- HotkeySettings 组件：显示当前热键 + 修改按钮 + 按键捕获（支持 F1-F12 / Ctrl+Letter / Alt+Letter）
- VAD 识别精度优化（6 项修复）：
  - 前导语音缓冲区（4 帧 / 128ms）：检测到语音时前置插入，消除句首辅音/轻声丢失
  - 噪声抑制：getUserMedia 启用 noiseSuppression + echoCancellation + autoGainControl
  - 迟滞双阈值：开始阈值 3x 噪声（防误触），结束阈值 1.8x 噪声（防句尾截断）
  - 尾帧裁剪优化：从去除尾部 800ms 缩减到 256ms，保留句尾弱音
  - 校准跳帧：校准期间高能量帧（疑似语音）跳过，不参与噪声计算
  - 最小语音段提高：256ms → 512ms，减少短噪音误识别
- Git 工作流：2 次 commit + push → PR #4

### 问题与调整

- globalShortcut 热键回调中引用 startElectron/stopElectron → useEffect 位置需在两者定义之后
- 热键启动时 VoiceRecorder 的 prevFinalRef 未重置导致文本追加错位 → useEffect 监听 isListening 翻转统一清理
- PowerShell SendKeys 在管理员窗口可能失效 → 记录为已知限制，后续可升级 koffi + Win32 SendInput

### 下一步

- 人工验收 VAD 优化效果（轻声开头、噪声环境、长句识别）
- 进入 P1 开发：智能标点规则引擎、口语整理

## Day 5

### 已完成

- 自动化语音识别准确度测试框架：
  - `tests/data/test-corpus.json`：35 条测试文稿，覆盖 short-zh/short-en/long-zh/mixed-cn-en/digits-terms/noise 六类场景
  - `tests/utils/metrics.ts`：Levenshtein 编辑距离 CER 计算 + 中英文标点遗漏检测 + 按分类汇总报告
  - `tests/utils/metrics.test.ts`：14 个单元测试，覆盖边界用例（空字符串、完全相同、完全不同、标点检测）
  - `vitest.config.ts`：新增 tests/utils/** 测试路径
- VAD 第二轮优化（环境噪声防护 + 响应速度）：
  - 初始校准 512ms → 960ms，校准后持续 EMA 自适应更新噪声基线
  - 语音起始确认：连续 3 帧高于阈值才确认，过滤瞬时噪声（咳嗽、键盘声）
  - 起始阈值 3.0x → 4.0x 噪声基线，降噪更激进
  - pre-speech buffer 仅在确认真语音后注入（消除噪声帧混入 ASR）
  - 静音等待 800ms → 512ms，最小语音 512ms → 320ms，尾部裁剪 256ms → 128ms
  - 修复帧重叠 bug：onsetBuffer 与 preSpeechBuffer 尾部重叠导致重复字（"周周""我我"）
- 首轮实测：22/35 条完成，整体平均 CER 11.2%，短句表现优于长句，中英混词是薄弱项

### 问题与调整

- 环境噪声在录音开始时误触发 VAD → 自适应噪声基线 + onset debounce 解决
- preSpeechBuffer 无条件注入导致噪声帧进入 ASR → 确认真语音后才注入
- 帧重叠导致 "周周末""我我们""下下次" → preSpeechBuffer.slice(0, -onsetLen) 去重
- SenseVoice int8 对中英混词（TypeScript/JSON/API）识别弱 → 模型固有限制，后续 LLM 后处理
- 响应速度仍有延迟 → ASR 推理耗时为主因，VAD 层面已尽最大努力

### 下一步

- ~~LLM 后处理纠错（同音字纠正 + 术语还原）~~ → Day 6 完成
- 完成全部 35 条测试并生成最终报告

---

## Day 6

### 已完成

### P1-1 热词修正 + 智能标点 + 口语整理

- 新增三个原子后处理服务：
  - `src/services/textCorrection.ts`：静态热词映射表 + LLM 语义纠错
    （OpenAI 兼容接口，3s 超时）。静态映射覆盖 "jason"→"JSON"、
    "react"→"React"、"chat gpt"→"ChatGPT" 等 18 组中英混词 + 同音字。
  - `src/services/punctuation.ts`：纯规则引擎，自动判断句尾标点（。！？），修复 "？"→"。" 混淆，支持中英文混排。
  - `src/services/textNormalizer.ts`：过滤口语填充词（嗯/呃/那个/就是说/然后呢），合并重复表达，清理过渡词冗余。
- 集成到 `useSpeechRecognition.ts` 的 ASR 结果回调，在 `typeText` 前执行后处理管道。
- 两阶段上屏策略：
  - Phase 1：静态修正 + 标点 + 口语整理 → 立即上屏（零额外延迟）
  - Phase 2：若配置了 LLM API Key，后台运行 LLM 纠错 → 自动替换上屏文本
- IPC 层支持：`typeText(text, replaceLength)` 两阶段替换（Backspace N 次 + 重贴）
- 单元测试覆盖：`textCorrection.test.ts`（8 用例）、`punctuation.test.ts`（9 用例）、`textNormalizer.test.ts`（8 用例）

### LLM 配置 UI

- `src/components/LLMSettings.tsx`：开关启用/禁用 + 供应商下拉
  （OpenAI/DeepSeek/SiliconFlow/Moonshot/Zhipu/Custom）
  - API Key + 模型选择 + 自定义 Base URL
- 多供应商 Key 独立存储：切供应商自动切换对应的 API Key
- 安全架构：API Key 通过 Electron IPC 写入 `.env` 文件（已 gitignore），localStorage 仅存非敏感设置
- 展开/收起交互：默认收起为一行摘要，保存后 800ms 自动折叠
- 模型选择：`<datalist>` 可搜索下拉，每个供应商预置最新可用模型列表，同时支持手动输入自定义模型
- Electron IPC 新增：`read-env-config` / `write-env-config` / `open-env-file`

### ENV 配置桥接

- `.env` / `.env.example`：改为 per-provider 格式（`VITE_LLM_OPENAI_KEY` / `VITE_LLM_DEEPSEEK_KEY` 等 6 组）
- `src/env.d.ts`：新增对应 TypeScript 类型声明
- `main.tsx`：移除旧的单 provider 初始化，统一由 LLMSettings 组件接管

### 问题与调整

- 单字重复正则 `"天天"→"天"` 破坏合法词 → 改为 3+ 次重复才合并
- "吧" 在问句和感叹句间歧义 → 从 question marker 移除 "吧"，新增 "太好了"/"太棒了" 等感叹模式
- 修正已有标点时拼接而非替换（`"你好吗。"→"你好吗。？"`） → 重构 `getEffectiveEndingPunct` 逻辑
- `WORD_LEVEL_MAP`、`CN_PAUSE` 等未使用变量 → 清理
- 旧版 localStorage 单 key 格式兼容 → loadSettings 中自动迁移

### 下一步

- P1-4 场景模式（组合后处理策略）
- 完成全部 35 条测试并生成最终报告

---

## Day 7

### 已完成

### 极简悬浮式语音输入胶囊 UI 改造

- 组件重构：新增 VoiceCapsule（主胶囊，状态驱动 UI）、ExpandedPanel（展开面板）、StatusOrb（状态灯）、Waveform（CSS 波形动画）四个核心组件
- 删除旧组件：Header、VoiceRecorder、TranscriptPanel、ActionBar、HotkeySettings、LLMSettings（功能已迁移到新组件）
- SettingsPanel 保留并整合：合并原 HotkeySettings + LLMSettings 为统一设置面板，收起在展开面板内
- 恢复 language 状态字段：LanguageMode 类型（zh-CN/en-US/mixed）、SET_LANGUAGE action、语言选择器在展开面板内
- 录音计时器：useRef + setInterval 实时计时，停止时冻结显示最终时长
- Processing 过渡状态：停止录音后 400ms "正在整理…" 人工延迟
- 胶囊状态机：idle → recording → processing → result / error，每种状态对应不同的 UI

### Electron 无边框透明窗口

- `frame: false` + `transparent: true`：去掉 Windows 标题栏和窗口边框，胶囊直接浮在桌面
- 窗口默认 760×172（仅比胶囊略大），展开面板打开时 IPC 动态调整为 760×560
- 新增 `set-window-size` IPC 通道（renderer → main），支持 frameless 窗口动态调整大小
- CSS `-webkit-app-region: drag` / `no-drag`：胶囊区域可拖拽移动窗口，交互元素保证可点击
- body/html/#root 全部设为 `background: transparent`，消除页面层级矩形感

### 胶囊逐句文本显示

- `formatCapsuleText()`：前端截断保留最新内容（取末尾 28 字符 + 前置 "…"），替代 CSS text-overflow: ellipsis
- 录音中实时显示最新识别到的句子（非"正在聆听…"），末尾 "…" 表示仍在识别
- 文本不换行、不撑开胶囊，JS 字符串省略号始终可见

### 展开面板按钮组重构

- 操作栏从 2 按钮扩展为 4 按钮：清空 / 复制 / 导出 / 设置，统一风格右对齐
- 导出按钮：预留占位，点击提示"导出功能将在下一阶段支持"
- 设置按钮：不再孤立在底部，点击切换设置面板展开/收起，高亮指示当前状态
- SettingsPanel 改为 `visible` prop 外部控制，移除内部 toggle 按钮

### 测试更新

- 单元测试：恢复 language 相关 3 个测试用例，总计 65 用例全通过
- E2E 测试：全部选择器适配胶囊新 class 名，9 用例全通过
- 新增组件均为纯 UI，无独立单元测试（按规范不需要）

### CSS 全面重写

- 全局暗色玻璃拟态主题：CSS 变量统一管理（胶囊宽度/高度/圆角/玻璃材质/阴影/色板）
- 动画纯 CSS 实现：状态灯呼吸闪烁（orb-breathe）、光环脉冲（orb-ring-pulse）、波形跳动（wave）
- 语言选择 segmented control 内嵌展开面板、胶囊状态边框光晕、响应式 ≤ 780px 适配

### 问题与调整

- 初始方案误判"大矩形感"来源于 CSS 容器层 → 实际是 Electron 原生窗口标题栏 + 900×680 大窗口尺寸
- 固定透明大窗口方案（方案 A）存在透明区域鼠标拦截风险 → 选择 IPC 动态调整窗口尺寸（方案 B）
- 复制按钮 `--primary` 样式改为设置按钮 → E2E 选择器需同步更新（2 处）

### 下一步

- 人工验收无边框透明窗口的拖拽、点击、展开面板、逐句文本显示
- 进入 P1 功能开发（导出功能、场景模式等）
- 考虑系统托盘图标支持最小化到托盘

---

## Day 8 (2026-05-25) — 导出功能 + 视觉质感增强

### 已完成

### 视觉质感增强（纯 CSS）

- 胶囊/展开面板玻璃拟态升级：渐变背景 + `backdrop-filter: saturate()` + inset 高光
- 胶囊后方柔和紫蓝扩散光晕（`.capsule-stage::before` 伪元素）
- 状态灯呼吸动画优化（recording: scale 1→1.08 + opacity 呼吸）
- 按钮质感统一：hover 上浮 translateY(-1px)，active 缩放 scale(0.95)
- 文本色板微调（slate 色系）
- 入场动画（capsuleIn, panelIn）
- `prefers-reduced-motion: reduce` + `focus-visible` 可访问性
- 范围：仅改 `src/styles/global.css`，不变更任何组件逻辑

### 导出功能（Markdown / TXT）

- 导出按钮从占位 stub 升级为正式功能
- 点击"导出"弹出格式选择小菜单（Markdown / TXT）
- Electron 路径：IPC → `dialog.showSaveDialog` 系统保存对话框 → `fs.writeFile`
- 默认保存目录：`Documents/VoiceFlow`，支持记忆上次目录（settings.json）
- Web 降级：Blob + `<a download>` 浏览器下载
- 导出内容含：时间、识别语言、录音时长、字数、转录正文
- 新增纯函数服务 `src/services/exportService.ts`（6 个函数，方便单元测试）
- 新增 `duration` 字段到 AppState，停止录音时自动记录
- 空 transcript 时导出按钮 disabled

### 测试

- 单元测试：从 65 → 81（新增 exportService 16 个用例）
- E2E 测试：从 9 → 10（新增导出菜单 + 下载验证）
- typecheck 零错误

### 问题与调整

- countWords 初版算法对中英混合文本双计 → 改为 CJK 逐字 + 英文分词两阶段统计
- appContext 初始字段数从 7 变 8（新增 duration），测试断言同步更新

### 下一步

- 项目进入收尾阶段，更新 README 和产品文档
- 人工验收导出功能（12 项）
- 展示优化（Demo 录制、UI 微调）
- 场景模式、草稿缓存等 P1/P2 功能按需取舍

---

## Day 9 (2026-05-25) — 文本可编辑 + 窗口紧凑化

### 已完成

### 转录文本可编辑

- `<p>` 只读文本替换为 `<textarea>`，用户可直接在展开面板中编辑识别结果
- 本地 draft 状态 + context sync 双向同步：
  - 用户编辑 → `SET_TRANSCRIPT` 即时写入 context（保证复制/导出拿到编辑后值）
  - ASR 追加 → draft 自动追加到末尾
  - 新录音开始 / 清空 → draft 清空
- 只改 `ExpandedPanel.tsx` + `global.css`，不涉及类型/Context/hook/IPC
- E2E 选择器更新：`.expanded-panel__final` → `.expanded-panel__textarea`（4 处）

### 窗口尺寸紧凑化

- Electron 窗口初始尺寸从 760×172 缩小到 728×152
- `App.tsx` 折叠态常量同步缩小（展开态 560/780 不变）
- 减少胶囊周围的透明窗框，降低对其他应用的遮挡

### 验证

- typecheck 零错误
- 单元测试 81/81 通过
- E2E 测试 10/10 通过

### 下一步

- 准备 Release 二进制版本（便携版 + 安装版）
- 展示优化（Demo 录制）
- 人工验收全部功能

### 补充：跨平台协作策略确认

- 确认 Electron 一份代码跨 Windows/macOS 的策略
- 渲染进程天然跨平台，主进程仅在系统 API 处用 `process.platform` 分支
- 队友 macOS 开发，GitHub PR/merge 流程与单人开发完全一致
- 唯一已知平台差异：`electron/main.cjs` 的 `type-text` 用 PowerShell → 需加 `darwin` 分支
- GitHub Release 后续同时提供 Windows (.exe) 和 macOS (.dmg) 安装包
- CLAUDE.md 同步更新跨平台协作章节

---

## Day 10 (2026-05-25) — 音视频文件导入与离线转写

### 已完成

### 音频解码服务

- 新建 `src/services/audioDecoder.ts`：`decodeAudioFile` / `chunkAudio` 两个导出函数
- 音频文件：`AudioContext.decodeAudioData()` 直接解码 → `OfflineAudioContext` 重采样 16kHz mono
- 视频文件 fallback：`<video>` + `captureStream()` + `MediaRecorder` 提取音轨（Web 环境降级方案）
- 重叠分段：10 秒/段 + 2 秒重叠，防止 ASR 边界丢失

### 主进程 FFmpeg 视频加速

- 新增 `ffmpeg-static` 依赖：主进程 `spawn` 子进程调 FFmpeg，`-f f32le -ar 16000 -ac 1` 直接输出 PCM
- 视频提取从实时播放（10 分钟→10 分钟）加速到非实时（10 分钟→10-30 秒）
- `select-file` IPC 分支：视频文件返回 `samples`（FFmpeg PCM），音频文件返回 `buffer`（Web Audio 解码）
- `gh api` 下载 FFmpeg 二进制绕开 GitHub HTTPS 阻断（api.github.com 在国内可通）

### 导入按钮 + 进度反馈

- ExpandedPanel 操作栏新增「导入」按钮（仅在 Electron 下显示）
- 解码阶段：`importProgress = '正在解码音频…'` / 转录阶段：`'正在转录… 2/5 段'`
- CSS `@keyframes spinner-rotate` 圆形进度条，内联在按钮文字后
- 逐段调用 `transcribeAudio` IPC，累积写入 textarea

### UI 修复

- 设置面板高度不足（LLM"模型"字段被裁切一半）
  → `EXPANDED_WITH_SETTINGS_HEIGHT` 780→860
  - `.settings-body` 加 `max-height: 420px; overflow-y: auto`
- 视频提取期间 FFmpeg 多线程吃满 CPU 导致 UI 卡顿 → 尝试 `-threads 2` / 临时文件方案均未完全解决，记录为已知限制

### 问题与调整

- `OfflineAudioContext.createMediaElementSource` 不存在（TypeScript 报错 + 运行时不存在）→ 视频改用 `captureStream()` + `MediaRecorder`
- HTMLVideoElement 类型无 `captureStream` → `as any` 断言
- `ffmpeg-static` 二进制从 GitHub 下载超时（国内网络阻断）→ `--ignore-scripts` + `gh api` 手动下载

### 下一步

- README 收尾更新 + 项目文档完善

---

## Day 11 (2026-05-25) — 文档收尾

### 已完成

- README 完善：功能列表 9→14 项，新增「项目亮点」节（离线可用、FFmpeg 加速、自适应 VAD、场景 LLM、跨平台），补充 ffmpeg-static 依赖
- `docs/development-log.md` 追加 Days 10-11 开发记录
- `docs/project-highlights.md` 追加导入功能技术亮点

### 问题与调整

- README 手工编辑时 "iOS 系统" → 修正为 "macOS"
- 项目结构树不留 `node_modules/ffmpeg-static`（npm 管理，不属项目结构）

### 下一步

- 人工验收全部功能
- Demo 视频录制
- 构建 Windows 安装包
