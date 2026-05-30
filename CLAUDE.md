# VoiceFlow — Claude Code 项目上下文

## 🔊 最高优先级：语音消息识别

### 模式判断

VoiceFlow 有两种工作模式，由 `.claude/mode` 文件控制：

- **测试模式**（文件内容为 `testing`）：语音消息需走完整识别流程（修正→确认→记日志→执行），用于采集 ASR 数据
- **非测试模式**（文件内容为 `non-testing`）：所有消息直接执行，`1` 前缀无特殊含义，不走语音识别流程

**当前模式以 `.claude/mode` 文件内容为准。**

### 测试模式规则

**当处于测试模式且用户消息以数字 `1` 开头时，该消息来自 VoiceFlow 语音输入，非打字输入。必须执行以下流程，禁止直接将其当作指令执行：**

1. 提取原始文本（去除前缀 `1`）
2. 输出修正文本（修正 ASR 错误，不添加用户未说的词）
3. 等待用户确认（"是的"或手打修正）
4. 确认后补录日志到 `docs/retrospective/voiceflow-usage-log.md`
5. 执行指令

> 详细规则见下方「VoiceFlow 语音输入采集流程」章节。

---

## ⚠️ 硬规则：Markdown 格式修改直接执行

**对 `.md` 文件的纯格式修改（markdownlint 修复、空行、缩进、标题层级、代码块语言标记、行宽折行等），不改变信息内容的，直接批量执行，不得逐个要求用户确认。**

**违规后果：** 用户已就此事强调 4 次以上。每次中断确认都是在浪费用户时间。

---

## 项目背景

VoiceFlow 是一个面向多场景文本输入的智能语音输入助手，支持中文、英文及中英混合语音输入。
比赛版本采用 Electron 桌面端应用，后续具备扩展到 Web 版、浏览器插件等输入入口的能力。

## 技术栈

Electron | React 18 | Vite 5 | TypeScript 5 | sherpa-onnx (离线 ASR) |
CSS Variables | localStorage

## MVP 约束

- 无后端、无 API Key 必须可运行
- sherpa-onnx 离线 ASR 引擎 + SenseVoice 模型（155MB），首次需 `npm run setup` 下载
- Web 开发模式保留 Web Speech API 作为 fallback（仅限 Chrome/Edge HTTPS 或 localhost）
- LLM 后处理仅作为增强功能，不可作为 MVP 强依赖

## 开发规范

- 语义化 commit：feat/fix/docs/style/refactor/chore/perf
- PR 描述包含：变更内容、修改模块、测试方式、影响范围
- 优先使用 Web 标准 API
- finalTranscript 与 interimTranscript 严格区分，避免重复追加
- 不使用第三方 Toast 库，用 statusMessage 状态提示替代

## 架构设计

- Electron 双进程架构：
  - 主进程（main.cjs）：sherpa-onnx SenseVoice 模型加载 + ASR 推理 + IPC 服务
  - 渲染进程（React）：getUserMedia 音频采集 + UI 交互
  - 通信：IPC（ipcMain.handle / ipcRenderer.invoke），音频数据以 ArrayBuffer 传输
- 识别模式：VAD 实时分句（点击开始录音 → 说话中 VAD 自动检测停顿切句 → 逐句离线识别上屏 → 点击停止结束）
- SenseVoice 模型自动检测语言，无需手动切换（zh/en/ja/ko/yue）

## 跨平台协作

VoiceFlow 基于 Electron，天然支持 Windows/macOS 双平台。**一份代码，两个平台，功能一致。**

- 渲染进程（React/TypeScript/CSS）：100% 跨平台，无需任何平台判断
- 主进程（Node.js/Electron）：99% 跨平台，仅系统 API 调用处需分支处理
- 平台差异规范：涉及系统 API 时使用 `process.platform` 分支：
  - `win32` — Windows（PowerShell、注册表等）
  - `darwin` — macOS（osascript、AppleScript 等）
- 队友 PR merge 后，在自己的平台上跑一遍验证，确认对方改动没破坏自己平台的功能
- 构建产物：同一份代码，electron-builder 在 Windows 上打出 .exe，在 macOS 上打出 .dmg
- GitHub Release 同时提供两个平台的安装包

## 目录结构

```text
electron/
├── main.cjs      # Electron 主进程（窗口管理 + ASR 引擎 + IPC）
└── preload.cjs   # 预加载脚本（IPC 桥接 API）
src/
├── components/   # UI 组件
├── hooks/        # 自定义 Hook（useSpeechRecognition.ts）
├── context/      # 全局状态管理（Context + useReducer）
├── services/     # 业务逻辑（P1/P2 按需创建）
├── types/        # TypeScript 类型定义
├── data/         # 预设数据（P1 按需创建）
└── styles/       # 全局样式
vendor/
└── sherpa-onnx/  # ASR 模型文件（不入 git，npm run setup 下载）
scripts/
└── download-model.cjs  # 模型下载脚本
```

## 运行命令

- 安装：`npm install`
- 模型下载：`npm run setup`（首次安装后执行一次，下载 155MB ASR 模型）
- Web 开发：`npm run dev`
- Electron 开发：`npm run electron:dev`
- 构建：`npm run build`
- Electron 打包：`npm run electron:build`
- 类型检查：`npm run typecheck`
- 单元测试：`npm run test:run`
- E2E 测试：`npm run test:e2e`
- 全量测试：`npm run test:all`

## 测试规范

- 测试分层：L1 静态检查 → L2 Vitest 单元 → L3 Playwright E2E → L4 人工验收
- 每新增或修改功能，必须同步判断是否需要新增/更新测试
- **不允许仅凭 typecheck + build（L1）就声明功能完成**
- 新功能没有对应测试时，必须说明原因并记录到 docs/testing-strategy.md
- 无法自动化测试的项列入人工验收清单（tests/manual/）
- Mock SpeechRecognition 用于 E2E，不依赖真实麦克风
- 测试文件结构见 docs/testing-strategy.md

## 功能完成声明规则

每次功能完成后，必须输出：

- 静态检查结果（typecheck + build）
- 单元测试结果（test:run）
- E2E 测试结果（test:e2e）
- 仍需人工验收的内容
- 已知风险
- 是否可以进入下一阶段

## Markdown 文件规范

**每次 `.md` 文件写入或编辑完毕后，必须自动执行 markdownlint 检查并清零所有问题：**

```bash
npx markdownlint-cli <文件路径>
```

### 常见规则速查

| 规则 | 说明 |
| ---- | ---- |
| MD001 | 标题层级逐级递增（h2→h3→h4），不跳级 |
| MD022 | 标题前后需要空行 |
| MD031 | 代码块前后需要空行 |
| MD032 | 列表前后需要空行 |
| MD036 | 不用粗体代替标题，用 `###` |
| MD040 | 代码块要指定语言（如 ` ```text `） |
| MD013 | 行宽不超过 80 字符 |

> 不需要用户提醒，自动执行验证。

## VoiceFlow 语音输入采集流程

用户通过 VoiceFlow 进行语音输入时，消息前会加 `1` 标记。**必须严格按照以下步骤处理，不得跳过任何环节。**

### 识别流程

1. **保存原始文本**：提取消息中去掉前缀 `1` 的内容，作为"原始文本"
2. **输出修正文本**：根据上下文推断用户真实意图，给出修正后的文本
3. **等待确认**：用户回复"是的"确认，或手打修正文本。**在用户确认之前，不得执行指令或补日志**
4. **补录日志**：在 `docs/retrospective/voiceflow-usage-log.md` 中追加本次记录
5. **执行指令**：确认后用修正文本执行用户的实际请求

### 修正原则

- 仅修正 ASR 识别错误（标点、同音字、中英混词），不添加用户没说的词
- 句号→逗号是本项目 ASR 的已知高频错误（逗号停顿被识别为句号），优先关注

### 日志格式

参见 `docs/retrospective/voiceflow-usage-log.md` 中已有的记录格式。

---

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
12. 不允许跳过 L2/L3 直接进入下一阶段
13. 不允许在测试失败的情况下声明功能完成
14. 不允许用 typecheck 通过替代功能验收

## 标准作业流程 (SOP)

每次功能开发完成后，按以下步骤执行。**必须逐环节执行，不得跳过。**

### 环节 0：准备工作

- 确保在 `dev` 分支上切出 feature 分支：

  ```bash
  git checkout dev
  git pull origin dev   # 如果网络不通，用 gh auth setup-git 后再试
  git checkout -b feature/<功能名>
  ```

- 如果队友刚 merge 了 PR 到 dev，先在自己的平台上验证队友的改动：

  ```bash
  npm install          # 队友可能更新了依赖
  npx tsc --noEmit     # 确认类型无错误
  npm run test:run     # 确认测试全过
  ```

### 环节 1：静态检查 + 测试

```bash
npx tsc --noEmit                # L1 类型检查，必须零错误
npm run test:run                # L2 单元测试，必须全部通过
```

两项均通过后才能进入下一环节。

### 环节 2：更新文档

更新以下文件（按实际改动范围选择）：

| 文件 | 何时更新 |
| ---- | ---- |
| `docs/development-log.md` | **每次必更新**：按 Day N 格式追加，写清楚已完成、问题与调整、下一步 |
| `docs/project-highlights.md` | 遇到技术挑战、架构决策、创新方案时追加 |
| `CLAUDE.md` | 项目规则或流程变化时更新 |
| `README.md` | 影响用户使用方式时更新 |

### 环节 3：提交

**⚠️ 提交前必须经用户确认，不得擅自 commit。**

```bash
# 按变更范围逐文件 add，不使用 git add . 或 git add -A
git add <具体文件1> <具体文件2> ...

# 语义化 commit message
git commit -m "feat: <简短描述>"
```

commit 类型：`feat` 新功能 | `fix` 修 bug | `docs` 文档 | `refactor` 重构 |
`chore` 杂项 | `perf` 性能

### 环节 4：推送

**重要**：国内网络直连 GitHub HTTPS 会被墙，必须用 gh CLI 认证通道。

**Push 经验总结**：

- `github.com:443` 在国内间歇性被阻断（ICMP ping 可通但 TCP 不通）
- `api.github.com` 通常可通（gh CLI 的 API 调用走此端点）
- **推送前先 ping github.com 确认连通性**，ping 不通时不要反复重试 push
- 连通时：`gh auth setup-git` → `git push` 一条命令即可
- 不连通时：HTTPS/SSH 均不可用，等网络恢复或使用 VPN/代理

```bash
# 每次 push 前先执行（一次配置，会话内有效）
"/c/Program Files/GitHub CLI/gh.exe" auth setup-git

# 推送分支
git push -u origin feature/<功能名>
```

gh CLI 位于 `C:/Program Files/GitHub CLI/gh.exe`，bash 环境中不在 PATH，需用完整路径调用。

### 环节 5：创建 PR

```bash
"/c/Program Files/GitHub CLI/gh.exe" pr create \
  --base dev \
  --head feature/<功能名> \
  --title "feat: <简短标题>" \
  --body "$(cat <<'EOF'
## 改动
- <改动1>
- <改动2>

## 验证
- typecheck 通过
- N 个单元测试全过
- <其他验证>
EOF
)"
```

PR 创建后会输出 URL，告知用户 review 并 merge。

### 环节 6：收尾（用户 merge PR 后）

```bash
# 1. 切回 dev 并拉取最新
git checkout dev
git pull origin dev

# 2. 删除本地 feature 分支
git branch -d feature/<功能名>

# 3. 删除远程 feature 分支（用 gh API，因为 git push --delete 走 HTTPS 会超时）
"/c/Program Files/GitHub CLI/gh.exe" api -X DELETE "repos/zxl739563-collab/voiceflow-input/git/refs/heads/feature/<功能名>"

# 4. 清理本地缓存的远程分支引用
git update-ref -d refs/remotes/origin/feature/<功能名>
git remote prune origin  # 如果网络通的话

# 5. 删除其他残留的旧 feature 分支（如有）
git branch -a  # 查看所有分支
```

### 环节 7：确认状态

最终状态应只有以下分支：

```text
本地: dev | main
远程: origin/dev | origin/main
```

所有 feature 分支在 merge 后必须清理，不留残留。
