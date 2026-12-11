# WorkBuddy CLI 桥（wbcli）

把本机 WorkBuddy / CodeBuddy 官方 CLI 的 ACP 会话，包装成 **OpenAI 兼容** 的 `/v1/chat/completions`。
效果：AI 小说创作工作台不用任何第三方 API Key，直接吃 WorkBuddy 的会员额度。

## 文件

| 文件 | 作用 |
| --- | --- |
| `bridge.mjs` | HTTP 服务，暴露 `/v1/chat/completions`、`/v1/models`、`/health`、`/config`、`/login`、`/login/status` |
| `acp.mjs` | ACP（JSON-RPC over stdio）客户端 + 协议工具函数 |
| `cliResolve.mjs` | 官方 CLI 探测（项目 runtime → PATH → 用户目录 → npm 全局 → 外部软件兜底） |
| `login.mjs` | 命令行版一次性授权，打印授权链接 |
| `config.json` | **桥的设置**：端口、默认模型、别名、登录方式、runtime 策略 |
| `runtime/` | **项目自带的独立 CLI runtime**（约 360MB，已 gitignore） |
| `scratch/` | CLI 会话的临时工作目录（别往里放东西） |

## 命脉：项目自带的 runtime

```
.workbuddy/wbcli/runtime/node_modules/@tencent-ai/codebuddy-code   ← 当前版本 2.190.0
```

桥优先用这一份，**不再依赖任何外部软件目录**（例如原来的 `D:\Program Files\yangzhi\...`），
那个软件卸载或升级都不会把桥带走。解释器也优先用跑桥自身的 node（`C:\Program Files\nodejs\node.exe`）。

- 重装 / 升级 runtime：

```bat
cd .workbuddy\wbcli\runtime
npm install @tencent-ai/codebuddy-code@latest
```

- 想强制只认本地、连兜底都不许（缺了直接报错，避免悄悄借别人的）：`config.json` 里 `runtimeMode: "local"`。
- 想临时验证兜底是否可用：`runtimeMode: "external"`，或用环境变量 `WB_CLI_RUNTIME_MODE=external`。

## 设置（config.json）

改完需要重启桥（重跑 `Start-Novel-Studio.bat`，或单独起 `bridge.mjs`）。

| 字段 | 说明 |
| --- | --- |
| `port` / `host` | 监听地址，默认 `8787` / `127.0.0.1`（只本机可用） |
| `defaultModel` | 传了未知模型时的回落目标 |
| `aliases` | 别名 → 真实模型 id；小说应用里填 `wb-*` 也能用 |
| `loginMethod` | `internal`（微信扫码）/ `external`（Google / GitHub） |
| `loginTimeoutMs` | 等待扫码的最长时间 |
| `runtimeMode` | `any` 本地优先并可兜底 / `local` 只用本地 / `external` 优先外部 |

改端口记得同步小说应用里那个厂商的 baseURL，否则会连到空气上。

## 启动

```bat
node .workbuddy\wbcli\bridge.mjs
```

或双击仓库根目录的 `Start-Novel-Studio.bat`：它是一个控制面板，桥的启动、状态、登录、设置
全在里面，不需要再记别的脚本。

| 菜单 | 用途 |
| --- | --- |
| `[1] Start services` | 起桥 + 起 dev，端口就绪后自动开一次浏览器 |
| `[2] Bridge status` | CLI 版本、来源、Node、模型数、登录状态、配置路径 |
| `[3] WorkBuddy login` | 发起授权并打印链接，自动开浏览器，等到扫码完成 |
| `[4] Bridge settings` | 用记事本打开 `config.json` |
| `[5] Restart bridge` | 杀掉监听端口的进程再重新起桥 |
| `[6] Open app` | 需要时手动打开 `http://localhost:5173` |
| `[0] Exit` | 退出 |

直接回车等于 `[1]`。服务已在运行时菜单不会重复开浏览器标签页，需要时用 `[6]`。

> 早期拆开的 `WB-Login.bat` / `WB-Settings.bat` / `WB-Status.bat` 已并入上述菜单，
> 旧文件归档在 `scratch/legacy-bats/`。

## 授权（只在需要时做）

```bat
node .workbuddy\wbcli\login.mjs            :: 微信扫码
node .workbuddy\wbcli\login.mjs external   :: Google / GitHub
```

等价于 `POST /login`（返回 `authUrl`）+ `GET /login/status`（查进度）。

> **重要：发起授权会作废当前令牌。** 在扫码完成之前，桥会一直返回
> `Authentication required`，模型目录也会变成空。所以只在真的需要登录时才发起；
> 链接有效期约 4 分钟，过期就回到控制面板再选一次 `[3]`。

凭据存在 CLI 自己的全局凭据里，桥重启不影响；但**项目 runtime 与外部 runtime 共用这份凭据**，
换哪一份都得重新登录。

## 在本应用里已注册的厂商

| 项 | 值 |
| --- | --- |
| 供应商 | WorkBuddy CLI（provider id `custom_workbuddy_cli`） |
| API 地址 | `http://127.0.0.1:8787/v1` |
| API Key | 随便填，桥不校验 |
| 默认模型 | `hy4std`；也可选 `deepseek-v4-pro` / `kimi-k3.1-pro` / `glm-5.4` 等目录内模型 |

11 条任务路由（planner / writer / review / repair / summary / fact_extraction …）当前全部指向
`custom_workbuddy_cli` + `hy4std`。想改回本地 Strata，改路由即可，数据库备份见 `server/dev.db.bak-routes-*`。

## 模型别名

| 别名 | CLI 真实模型 |
| --- | --- |
| `wb-fast` | `fast-model` |
| `wb-balanced` | `balanced-model` |
| `wb-deep` | `deep-model` |
| `wb-hy4` | `hy4std` |
| `wb-hy4-flash` | `hy4flash-free` |

传其它 id（例如 `gpt-5`）时，桥会回落到 `defaultModel`——所以老配置不改也能跑。

## 已知边界

- **不支持 embeddings**：`/v1/embeddings` 返回 501，所以 `server/.env` 里必须 `RAG_ENABLED=false`（知识库/RAG 用不了）。
- **单进程串行**：一个 CLI 进程同时只跑一轮会话，请求会排队；整本生产链会慢，别指望它并发生成。
- **结构化输出靠提示词**：`response_format` 会被翻译成「只输出 JSON」的指令塞进 prompt，不是原生 JSON Schema 约束，偶发跑偏由 App 自己的解析/修复兜底。
- **底层是编码 Agent**：它自带系统提示词，写小说时偶尔会冒出「我来帮你」的口气；桥里已加了输出纪律指令压制。
- **CLI 进程死后要重启请求**：桥收到「进程已退出」后，下一次请求会重新拉起 CLI；如果连续报错，重启桥最省事。
- CLI 探测刻意**不用** `D:\Programs\WorkBuddy\resources\app.asar.unpacked\cli`：那是 lite-wb 精简包，脱离桌面壳会 `initialize` 挂死。
