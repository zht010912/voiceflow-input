# 项目亮点与素材积累

> 本文件持续记录开发过程中的技术挑战、解决方案、创新亮点和展示素材。最终可摘录到 README、Demo 视频和答辩中。

## 一、核心技术挑战与解决方案

### 挑战 1：Web Speech API 实时转写文本重复追加

**现象：**
连续说话时，转录文本出现重复累积——"我今天" / "我今天想" / "我今天想做" 全部被拼接到 transcript 中，导致显示为 "我今天我今天想我今天想做"。

**原因分析：**
浏览器 SpeechRecognition 在 `continuous=true` + `interimResults=true` 模式下，每次 `onresult` 事件都会携带自录音开始以来的全部识别结果。如果简单地将每次 interim result 追加到 transcript，必然产生重复。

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

### 挑战 2：（后续补充）

---

## 二、原创功能亮点

### 2.1 中英混合输入方案
- 不是简单的语言切换，而是"中文语音识别引擎 + 英文热词词库修正"
- 适合中文语境下夹杂英文术语的输入场景（如 "我们在做 RAG 的时候需要考虑 LLM 的 context window"）
- 在 P0 阶段预留了 `mixed` 语言模式类型，P1 阶段接入热词修正引擎

### 2.2 录音中语言切换保护

- 录音过程中语言选择器自动 disabled，防止切换语言导致识别状态异常
- 点击时通过 statusMessage 友好提示"请停止录音后再切换语言"
- 避免了 Web Speech API 在录音中切换语言可能导致的崩溃和不一致状态

### 2.3 零第三方 UI 依赖

- 不使用 UI 组件库（MUI/Ant Design）、状态管理库（Redux/Zustand）、路由库（React Router）、Toast 库
- 全部使用 Web 标准 API + CSS Variables + React Context
- 打包体积小（JS ~149KB gzip ~48KB），加载速度快

### 2.4 MVP 零后端零 API Key
- 核心语音输入链路完全依赖浏览器原生 Web Speech API
- 无后端服务器、无数据库、无 API Key 即可完整运行
- LLM 智能整理仅作为可选增强功能，不阻塞核心体验

---

## 三、架构与设计决策

| 决策 | 选择 | 理由 |
|------|------|------|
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

---

## 五、Demo 可用素材清单

### 截图（待补充）
- [ ] 首页完整布局（桌面端 1920px）
- [ ] 录音中状态（红色脉冲动画）
- [ ] 浏览器不支持时的红色提示框
- [ ] 三种语言模式切换状态
- [ ] 转录文本实时显示
- [ ] 清空/复制后的 statusMessage 提示
- [ ] 移动端 375px 响应式布局

### 动图/GIF（待补充）
- [ ] 完整录音→转写→复制流程
- [ ] 语言切换交互
- [ ] 录音中语言切换被禁用的保护效果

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

---

> 本文件持续更新。每次遇到有价值的技术挑战、解决方案或展示素材时，及时补充。
