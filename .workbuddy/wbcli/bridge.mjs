/**
 * WorkBuddy CLI ⇄ OpenAI 兼容桥。
 *
 * 作用：把本机 WorkBuddy / CodeBuddy 官方 CLI 的 ACP 会话包装成 /v1/chat/completions，
 * 让任何「填 baseURL + API Key」的 OpenAI 兼容客户端（这里是 AI 小说创作工作台）
 * 直接借用 WorkBuddy 的会员额度，不需要任何第三方 API Key。
 *
 * 用法：
 *   node .workbuddy/wbcli/bridge.mjs            # 默认 127.0.0.1:8787
 *   node .workbuddy/wbcli/bridge.mjs --port 8787 --login   # 先走一次官方授权
 *
 * 端点：
 *   GET  /health              桥与 CLI 状态
 *   GET  /v1/models           模型目录（映射成 OpenAI 格式）
 *   POST /v1/chat/completions 对话（支持 stream）
 *   POST /v1/embeddings       知识库嵌入，本桥不支持（RAG 已关）
 *   POST /login               发起官方授权，返回授权链接
 */
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AcpClient, refusalMessage, textOfUpdate } from "./acp.mjs";
import { cliNode, cliNodeVersion, cliVersion, resolveCli } from "./cliResolve.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const SCRATCH = join(HERE, "scratch");
mkdirSync(SCRATCH, { recursive: true });

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

/** 配置文件：同目录 config.json，读不到就用内置默认值。 */
const CONFIG_PATH = join(HERE, "config.json");
const DEFAULTS = {
  port: 8787,
  host: "127.0.0.1",
  defaultModel: "deep-model",
  aliases: {
    "wb-fast": "fast-model",
    "wb-balanced": "balanced-model",
    "wb-deep": "deep-model",
    "wb-hy4": "hy4std",
    "wb-hy4-flash": "hy4flash-free",
  },
  loginMethod: "internal",
  loginTimeoutMs: 240000,
  runtimeMode: "any",
  /** 排队等待上限：超时直接 503「桥忙」。必须小于客户端 undici 的 300s 头超时。 */
  queueWaitMs: 75000,
  /** 单轮生成上限：到点主动掐断，别让一轮卡死占住车道十分钟。 */
  promptTimeoutMs: 420000,
};
let fileConfig = {};
let configError = "";
try {
  fileConfig = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
} catch (err) {
  if (err.code !== "ENOENT") configError = `config.json 解析失败，已用默认值：${err.message}`;
}
const CONFIG = {
  ...DEFAULTS,
  ...fileConfig,
  aliases: { ...DEFAULTS.aliases, ...(fileConfig.aliases ?? {}) },
};
if (CONFIG.runtimeMode && !process.env.WB_CLI_RUNTIME_MODE) {
  process.env.WB_CLI_RUNTIME_MODE = String(CONFIG.runtimeMode);
}

const PORT = Number(argValue("--port", process.env.WB_BRIDGE_PORT ?? CONFIG.port));
const HOST = argValue("--host", CONFIG.host);

/** 别名 → CLI 真实模型 id。小说工作台里选 wb-* 即可，改 config.json 能换底下的型号。 */
const MODEL_ALIASES = CONFIG.aliases;
const DEFAULT_MODEL = CONFIG.defaultModel;

let client = null;
let clientReady = false;
/** 串行队列：一个 CLI 进程同时只跑一轮会话，避免增量事件互相污染。 */
let queue = Promise.resolve();
/** 车道开始跑的时间戳（0 表示空闲）。 */
let laneBusySince = 0;

/**
 * 自己写日志文件，而不是让启动器把 stdout 重定向到文件。
 * 实测：父进程 stdout 被重定向成文件时，子 CLI 会直接 exit code 5（起不来），
 * 所以"隐藏启动 + 落盘日志"必须由桥自己完成。
 */
const LOG_DIR = join(ROOT, ".logs");
const LOG_FILE = join(LOG_DIR, `bridge.log`);
let logFileReady = false;
function fileLog(line) {
  try {
    if (!logFileReady) { mkdirSync(LOG_DIR, { recursive: true }); logFileReady = true; }
    appendFileSync(LOG_FILE, `${line}\n`, "utf8");
  } catch { /* 日志失败不影响主流程 */ }
}

function log(...parts) {
  const line = `[${new Date().toLocaleTimeString("zh-CN", { hour12: false })}] ${parts.join(" ")}`;
  console.log(line);
  fileLog(line);
}

let clientPromise = null;

async function getClient(attempt = 1) {
  if (client && !client.closed && clientReady) return client;
  // 同一时刻只允许一个握手：并发 spawn 两个 CLI 会触发单实例限制（code 5）。
  if (clientPromise) return clientPromise;
  clientPromise = connectClient(attempt).finally(() => { clientPromise = null; });
  return clientPromise;
}

async function connectClient(attempt = 1) {
  if (client && !client.closed && clientReady) return client;
  if (client) { try { client.close(); } catch { /* ignore */ } }
  clientReady = false;
  client = new AcpClient({ cwd: SCRATCH });
  try {
    await client.initialize();
  } catch (err) {
    // 初始化失败必须彻底收尸：残留的 CLI 进程会让后续 spawn 撞上单实例限制（code 5）。
    try { client?.close(); } catch { /* ignore */ }
    client = null;
    clientReady = false;
    // CLI 首次拉起偶尔会立刻退出（与已退出实例的守护进程竞争），隔一秒重试一次即可。
    if (attempt < 2) {
      log("CLI 初始化失败，重试一次：", err.message);
      await new Promise((resolve) => setTimeout(resolve, 900));
      return connectClient(attempt + 1);
    }
    throw err;
  }
  clientReady = true;
  log("CLI 就绪：", client.cliPath);
  return client;
}

/**
 * 模型目录：复用同一个 CLI 实例并缓存。
 * 绝对不要每个请求都新起一个 CLI —— CLI 的 refresh token 是轮换的，
 * 多个实例并存会互相把对方的令牌刷废，表现为 "Authentication required" / code 5。
 */
let catalogCache = { at: 0, models: [] };
async function getCatalog(maxAgeMs = 60_000) {
  if (catalogCache.models.length && Date.now() - catalogCache.at < maxAgeMs) return catalogCache.models;
  try {
    const { run } = enqueue(async () => {
      const acp = await getClient();
      const session = await acp.newSession(SCRATCH);
      return (session?.models?.availableModels ?? [])
        .map((m) => ({ id: String(m.modelId ?? ""), label: String(m.name ?? m.modelId ?? "") }))
        .filter((m) => m.id && !m.id.startsWith("custom-local:"));
    }, CONFIG.queueWaitMs);
    const models = await run;
    catalogCache = { at: Date.now(), models };
    return models;
  } catch (err) {
    // 车道被生成占着时，宁可给过期目录，也不能让 /health 一起卡死。
    if (err?.busy && catalogCache.models.length) return catalogCache.models;
    throw err;
  }
}

/** /health 专用：绝不在车道里排队，有缓存立刻返回，没有就后台补。 */
let catalogRefresh = null;
function getCatalogCached() {
  if (catalogCache.models.length) return catalogCache.models;
  if (!catalogRefresh) {
    catalogRefresh = getCatalog(0)
      .then((models) => {
        catalogCache = { at: Date.now(), models };
        if (models.length) log("模型目录就绪：", models.length, "个");
      })
      .catch((err) => log("模型目录失败：", err.message))
      .finally(() => { catalogRefresh = null; });
  }
  return catalogCache.models;
}

/**
 * 串行车道。返回 { run, job }：
 * - maxWaitMs > 0 时，排队超过这个时间就直接 503「桥忙」，不再让客户端干等到 undici 的 300s 头超时；
 * - 超时放弃的 job 会被标记 abandoned，等它排到队首时直接跳过，不会白跑一轮占着车道。
 */
function enqueue(task, maxWaitMs = 0) {
  const job = { abandoned: false, started: false };
  const wrapped = () => {
    if (job.abandoned) {
      throw Object.assign(new Error("客户端已放弃该请求，跳过排队任务"), { status: 499, skipped: true });
    }
    job.started = true;
    laneBusySince = Date.now();
    const release = () => { laneBusySince = 0; };
    let p;
    try {
      p = task();
    } catch (err) {
      release();
      throw err;
    }
    if (p && typeof p.then === "function") p.then(release, release);
    else release();
    return p;
  };
  const run = queue.then(wrapped, wrapped);
  queue = run.catch(() => {});
  if (!maxWaitMs) return { run, job };
  const guarded = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (job.started) return;
      job.abandoned = true;
      reject(Object.assign(
        new Error(`桥正忙：上一轮生成还没跑完（已排队 ${Math.round(maxWaitMs / 1000)} 秒），请稍后重试`),
        { status: 503, busy: true },
      ));
    }, maxWaitMs);
    run.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
  return { run: guarded, job };
}

/** 车道当前是否被占用 + 已占用多久，给 /health 用（绝不能在 /health 里排队）。 */
function laneState() {
  const busy = Boolean(laneBusySince);
  return { busy, busyMs: busy ? Date.now() - laneBusySince : 0 };
}

/** 授权状态：/login 触发后异步跑，链接一出来就能拿到，扫码完成后状态自动更新。 */
let authState = { running: false, url: "", authenticated: null, error: null, nickname: "", methodId: "", startedAt: null, finishedAt: null };

function pickAuthUrl(...sources) {
  for (const value of sources) {
    if (typeof value === "string" && value.startsWith("https://")) return value;
  }
  return "";
}

async function startLogin(methodId) {
  authState = { running: true, url: "", authenticated: null, error: null, nickname: "", methodId, startedAt: Date.now(), finishedAt: null };
  // 关键：不要为登录新起一个 CLI 进程。
  // CLI 只允许单实例，第二个进程会立刻退出（code 5），桥里那个已占位的实例反而被牵连。
  // 复用缓存实例，把 authenticate 排进同一个串行队列即可。
  let acp = null;
  try {
    // 先试缓存实例（未登录时 initialize 会拒绝，属于正常情况，不视为致命错误）。
    try {
      acp = await getClient();
    } catch {
      // 缓存实例不可用：它已经被 getClient 收尸，这里重新拉起一个专门用于授权的进程。
      acp = new AcpClient({ cwd: SCRATCH });
      await acp.initialize();
    }
    acp.onAuthUrl = (url) => { const hit = pickAuthUrl(url); if (hit && !authState.url) authState.url = hit; };
    acp.onUpdate = (params) => {
      const update = params?.update ?? params;
      const hit = pickAuthUrl(update?.authUrl, update?.url);
      if (hit && !authState.url) authState.url = hit;
    };
    const result = await enqueue(() => acp.authenticate(methodId, CONFIG.loginTimeoutMs), CONFIG.queueWaitMs).run;
    authState.authenticated = result?._meta?.authenticated === true;
    authState.nickname = result?._meta?.["codebuddy.ai/userinfo"]?.userNickname ?? "";
    if (authState.authenticated) {
      // 授权换了新凭据，丢掉旧会话让下一次调用重新握手。
      try { client?.close(); } catch { /* ignore */ }
      client = null;
      clientReady = false;
      catalogCache = { at: 0, models: [] };
      log("授权完成：", authState.nickname || "已登录");
    }
  } catch (err) {
    authState.error = /cancel/i.test(err.message) ? "授权被取消或被新请求打断" : err.message;
  } finally {
    authState.running = false;
    authState.finishedAt = Date.now();
    if (acp) {
      acp.onAuthUrl = null;
      acp.onUpdate = null;
      // 只有确定换了凭据才关掉；否则留着这个实例给后续调用复用。
      if (authState.authenticated) { try { acp.close(); } catch { /* ignore */ } }
    }
  }
}

/** 把 OpenAI messages 拍平成一段带角色标记的文本——ACP 没有独立 system 通道。 */
function flattenMessages(messages, extraInstruction) {
  const systemParts = [];
  const dialogue = [];
  for (const message of messages ?? []) {
    const content = typeof message?.content === "string"
      ? message.content
      : Array.isArray(message?.content)
        ? message.content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).join("")
        : "";
    if (!content.trim()) continue;
    if (message.role === "system") systemParts.push(content.trim());
    else if (message.role === "assistant") dialogue.push(`【助手】\n${content.trim()}`);
    else dialogue.push(`【用户】\n${content.trim()}`);
  }
  const blocks = [];
  if (systemParts.length) blocks.push(`【以下系统指令必须逐条遵守】\n${systemParts.join("\n\n")}`);
  if (dialogue.length) blocks.push(`【对话】\n${dialogue.join("\n\n")}`);
  blocks.push("【输出纪律】\n直接给出最终结果，不要复述任务，不要解释你的做法，不要调用任何工具或读写文件，不要输出「我这就帮你」这类开场白。");
  if (extraInstruction) blocks.push(extraInstruction);
  return blocks.join("\n\n");
}

function structuredInstruction(body) {
  const format = body?.response_format;
  if (!format) return "";
  if (format.type === "json_object") return "【格式要求】只输出一个合法 JSON 对象，不要用 ``` 代码块包裹，不要有任何 JSON 之外的字符。";
  if (format.type === "json_schema") {
    const schema = format.json_schema?.schema;
    return `【格式要求】严格按下面的 JSON Schema 输出，只输出 JSON 本体，不要代码块，不要解释：\n${JSON.stringify(schema)}`;
  }
  return "";
}

function estimateTokens(text) {
  return Math.max(1, Math.round(String(text ?? "").length / 2));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 40 * 1024 * 1024) { reject(new Error("请求体过大")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch (err) { reject(new Error("请求体不是合法 JSON")); }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function sendOpenAiError(res, status, message) {
  sendJson(res, status, { error: { message, type: status === 401 ? "authentication_error" : "invalid_request_error", code: null } });
}

/** 把 CLI 的退出码翻译成人话，免得界面上只看到 code 5。 */
function describeFailure(err) {
  const raw = String(err?.message ?? err ?? "未知错误");
  if (/code 5\b/.test(raw)) {
    return "CLI 未登录或凭据已失效（code 5）：到「模型与厂商」里点 WorkBuddy CLI 的「扫码登录」重新授权";
  }
  return raw;
}

/** 建会话 + 切模型。这一步失败基本等于未登录，必须在写 SSE 200 之前暴露成 HTTP 错误。 */
async function prepareTurn(modelId) {
  const acp = await getClient();
  const session = await acp.newSession(SCRATCH);
  const sessionId = session?.sessionId;
  if (!sessionId) throw new Error("官方 CLI 未返回会话 ID");

  const available = (session?.models?.availableModels ?? []).map((m) => String(m.modelId));
  const target = available.includes(modelId) ? modelId : DEFAULT_MODEL;
  if (available.includes(target)) {
    try { await acp.setModel(sessionId, target); } catch (err) { log("切模型失败（继续用默认）：", err.message); }
  }
  return { acp, sessionId, target };
}

/** 非流式：握手 + 发消息一次跑完。 */
async function runCompletion({ prompt, modelId, onDelta }) {
  const { acp, sessionId, target } = await prepareTurn(modelId);

  let text = "";
  acp.onUpdate = (params) => {
    if (params?.sessionId && params.sessionId !== sessionId) return;
    const delta = textOfUpdate(params?.update ?? params);
    if (!delta) return;
    text += delta;
    onDelta?.(delta);
  };

  try {
    const result = await acp.prompt(sessionId, prompt);
    const reason = result?.stopReason ?? "end_turn";
    if (reason === "refusal") {
      const detail = refusalMessage(result) || "官方 CLI 拒绝了本次请求";
      throw Object.assign(new Error(detail), { status: /authenticat|登录|未登录/i.test(detail) ? 401 : 502, refusal: true });
    }
    return { text, stopReason: reason, modelId: target };
  } finally {
    acp.onUpdate = null;
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "GET" && (path === "/health" || path === "/")) {
    const cli = resolveCli();
    let models = [];
    let authenticated = null;
    let note = "";
    if (cli) {
      // 绝不能在这里 await 车道：生成占着车道时 /health 会被一起卡死（表现为页面全红、端口探测超时）。
      models = getCatalogCached(); // 内部单飞：并发 /health 只会触发一次目录刷新
      if (!models.length) note = "模型目录还在准备（首次启动要起一次 CLI）";
    }
    return sendJson(res, 200, {
      ok: Boolean(cli),
      cli: cli
        ? {
            command: cli.command,
            args: cli.args,
            version: cliVersion(cli),
            nodePath: cliNode(),
            nodeVersion: cliNodeVersion(),
            bridgeNodeVersion: process.version,
            source: cli.source,
            sourceLabel: {
              local: "项目自带 runtime（推荐）",
              env: "WB_CLI_PATH 环境变量",
              path: "PATH 中的 codebuddy",
              userdir: "用户目录安装",
              "npm-global": "npm 全局安装",
              external: "外部软件 runtime（兜底）",
            }[cli.source] ?? cli.source,
          }
        : null,
      models: models.map((m) => m.id),
      lane: laneState(),
      aliases: MODEL_ALIASES,
      defaultModel: DEFAULT_MODEL,
      authenticated,
      note,
      endpoint: `http://${HOST}:${PORT}/v1`,
      config: { path: CONFIG_PATH, port: PORT, host: HOST, runtimeMode: CONFIG.runtimeMode, error: configError || null },
    });
  }

  if (req.method === "GET" && path === "/config") {
    return sendJson(res, 200, { ...CONFIG, configPath: CONFIG_PATH, effectivePort: PORT, effectiveHost: HOST, error: configError || null });
  }

  if (req.method === "GET" && path === "/v1/models") {
    const cli = resolveCli();
    let catalog = [];
    try { catalog = cli ? await getCatalog(15_000) : []; } catch { /* 目录读不到就只回别名 */ }
    const data = [
      ...Object.keys(MODEL_ALIASES).map((alias) => ({ id: alias, object: "model", owned_by: "workbuddy-cli" })),
      ...catalog.filter((m) => !Object.values(MODEL_ALIASES).includes(m.id)).map((m) => ({ id: m.id, object: "model", owned_by: "workbuddy-cli" })),
    ];
    return sendJson(res, 200, { object: "list", data });
  }

  if (req.method === "POST" && path.endsWith("/chat/completions")) {
    let body;
    try { body = await parseBody(req); } catch (err) { return sendOpenAiError(res, 400, err.message); }

    const messages = body.messages ?? [];
    const prompt = flattenMessages(messages, structuredInstruction(body));
    const requested = String(body.model ?? "").trim();
    const modelId = MODEL_ALIASES[requested] ?? (requested || DEFAULT_MODEL);
    const stream = body.stream === true;
    const completionId = `chatcmpl-${randomUUID()}`;
    const created = Math.floor(Date.now() / 1000);
    const promptTokens = estimateTokens(prompt);
    const reqTag = `model=${modelId} stream=${stream} in~${promptTokens}tok max=${body.max_tokens ?? body.maxTokens ?? "-"}`;
    log(`[req] ${reqTag}`);

    if (stream) {
      // 关键：先握手（建会话 + 切模型），成功后再发 200。
      // 否则未登录时错误会被当成正文塞进 SSE，客户端会把它读成"成功"，结构化输出再报 JSON 解析失败。
      let signalReady;
      const ready = new Promise((resolve) => { signalReady = resolve; });
      let openHeaders;
      const headersGate = new Promise((resolve) => { openHeaders = resolve; });

      // ★ 立刻把 200 头刷出去，并每 10s 发一条 SSE 注释当心跳。
      //   实测：CLI 的 ACP 只在整轮结束时吐一次文本（hdr 时间 ≈ total 时间），
      //   若等生成完再发头，客户端 undici 的 headersTimeout(300s) 一定先到，
      //   工作台就报"等待响应头超时"，而桥这边其实还在正常生成。
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      try { res.flushHeaders(); } catch { /* 老版本 Node 无此方法 */ }
      openHeaders();
      const heartbeat = setInterval(() => {
        if (res.writableEnded) return;
        try { res.write(": keepalive\n\n"); } catch { /* 已断开 */ }
      }, 10000);
      const stopHeartbeat = () => { try { clearInterval(heartbeat); } catch { /* ignore */ } };

      let activeSession = null;

      const { run: completion, job: queuedJob } = enqueue(async () => {
        let prepared;
        try {
          prepared = await prepareTurn(modelId);
        } catch (err) {
          signalReady(err);
          return null;
        }
        signalReady(null);
        await headersGate;

        const { acp, sessionId, target } = prepared;
        activeSession = { acp, sessionId };
        let text = "";
        // max_tokens 必须真正生效：官方 CLI 不看这个字段，会一直往下写，
        // 实测一个 planner 请求被写到 1.3MB 还没停（10 分钟都收不了尾）。
        const maxTok = Number(body.max_tokens ?? body.maxTokens ?? 0) || 0;
        let capped = false;
        acp.onUpdate = (params) => {
          if (params?.sessionId && params.sessionId !== sessionId) return;
          const delta = textOfUpdate(params?.update ?? params);
          if (!delta) return;
          text += delta;
          if (maxTok && !capped && estimateTokens(text) > maxTok) {
            capped = true;
            log(`[req] 已到 max_tokens=${maxTok}，主动收尾（避免无限生成）`);
            acp.cancel(sessionId);
          }
          writeChunk({ ...base, choices: [{ index: 0, delta: { content: delta }, finish_reason: null }] });
        };
        try {
          const result = await acp.prompt(sessionId, prompt, CONFIG.promptTimeoutMs);
          const reason = result?.stopReason ?? "end_turn";
          if (reason === "refusal") {
            const detail = refusalMessage(result) || "官方 CLI 拒绝了本次请求";
            throw Object.assign(new Error(detail), { status: /authenticat|登录|未登录/i.test(detail) ? 401 : 502, refusal: true });
          }
          if (capped) return { text, stopReason: "length", modelId: target };
          return { text, stopReason: reason, modelId: target };
        } catch (err) {
          // 被主动掐断（达到 max_tokens / 客户端走了 / 单轮超时）：把已有内容按 length 交回去，
          // 让客户端拿到"被截断的正常响应"，而不是一条 5 分钟后的超时错误。
          const softStop = capped || queuedJob.abandoned || /超时|timeout/i.test(err?.message ?? "");
          if (softStop) {
            log(`[req] 本轮提前收尾：已生成 ~${estimateTokens(text)} tok`);
            return { text, stopReason: "length", modelId: target };
          }
          throw err;
        } finally {
          acp.onUpdate = null;
        }
      }, CONFIG.queueWaitMs);

      // 排队超时（车道忙）也要立刻把错误交回 ready，否则这里永远等不到 resolve，
      // 客户端只能干到断连，桥还会因为未处理的 rejection 直接崩掉。
      completion.catch((err) => { signalReady(err); });

      // 客户端等不及先断开（undici 300s / 用户取消）：把排队任务标记废弃，别让它白占车道。
      let cancelled = false;
      const onClientGone = (where) => {
        if (cancelled) return;
        cancelled = true;
        if (!res.headersSent) queuedJob.abandoned = true;
        // 已经开始生成但客户端先走了（工作台 240s 超时、用户点取消）：掐掉这一轮，
        // 立刻把车道让给后面的重试，否则队列会一直堵着直到 promptTimeoutMs。
        if (activeSession) {
          log(`[req] 客户端断开(${where})，取消本轮 session=${activeSession.sessionId.slice(0, 8)}`);
          activeSession.acp.cancel(activeSession.sessionId);
        } else {
          log(`[req] 客户端断开(${where})，本轮还没开始，已标记跳过`);
        }
      };
      req.on("close", () => onClientGone("req.close"));
      req.on("aborted", () => onClientGone("req.aborted"));
      res.on("close", () => { if (!res.writableEnded) onClientGone("res.close"); });

      const writeChunk = (payload) => {
        if (!res.headersSent) return;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };
      const base = { id: completionId, object: "chat.completion.chunk", created, model: requested || modelId };

      const failure = await ready;
      if (failure) {
        stopHeartbeat();
        try { await completion; } catch { /* 已经回报过错误 */ }
        if (!res.headersSent) {
          return sendOpenAiError(res, failure.status ?? 503, describeFailure(failure));
        }
        // 头已经发出去了，只能在流里报错。这里同时把 choices 留空、error 写满，
        // 客户端会当成"这一轮没内容 + 有错误"，不会误判成成功。
        try {
          const msg = describeFailure(failure);
          res.write(`data: ${JSON.stringify({ id: completionId, object: "chat.completion.chunk", created, model: requested || modelId, error: { message: msg, type: "bridge_error" } })}\n\n`);
          res.write("data: [DONE]\n\n");
        } catch { /* 已断开 */ }
        res.end();
        return;
      }

      try {
        const done = await completion;
        const text = done?.text ?? "";
        const finishReason = done?.stopReason === "length" ? "length" : "stop";
        writeChunk({ ...base, choices: [{ index: 0, delta: {}, finish_reason: finishReason }] });
        writeChunk({
          ...base,
          choices: [],
          usage: { prompt_tokens: promptTokens, completion_tokens: estimateTokens(text), total_tokens: promptTokens + estimateTokens(text) },
        });
      } catch (err) {
        // 头已经发了，没法再改状态码：显式带上 error 字段，别让客户端把它当正常正文。
        writeChunk({ ...base, choices: [], error: { message: describeFailure(err), type: "bridge_error" } });
      }
      stopHeartbeat();
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    try {
      const { text, modelId: used } = await enqueue(() => runCompletion({ prompt, modelId }), CONFIG.queueWaitMs).run;
      return sendJson(res, 200, {
        id: completionId,
        object: "chat.completion",
        created,
        model: requested || used,
        choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
        usage: { prompt_tokens: promptTokens, completion_tokens: estimateTokens(text), total_tokens: promptTokens + estimateTokens(text) },
      });
    } catch (err) {
      return sendOpenAiError(res, err.status ?? 502, describeFailure(err));
    }
  }

  if (req.method === "POST" && path.endsWith("/embeddings")) {
    return sendJson(res, 501, {
      error: {
        message: "本桥不提供向量嵌入。知识库 / RAG 请在 server/.env 里保持 RAG_ENABLED=false；需要的话再接 Qdrant 或云端 embedding。",
        type: "not_implemented",
      },
    });
  }

  if (req.method === "POST" && path === "/login") {
    const body = await parseBody(req).catch(() => ({}));
    const methodId = body.methodId === "external" ? "external" : CONFIG.loginMethod === "external" ? "external" : "internal";
    if (authState.running) {
      return sendJson(res, 200, { ok: true, alreadyRunning: true, ...authState });
    }
    void startLogin(methodId);
    // 授权链接通常 1~3 秒内推过来；等不到也不阻塞，直接回状态让调用方轮询 /login/status。
    const deadline = Date.now() + 12000;
    while (!authState.url && Date.now() < deadline && authState.running) {
      await new Promise((r) => setTimeout(r, 250));
    }
    return sendJson(res, 200, {
      ok: true,
      methodId,
      authUrl: authState.url || "",
      running: authState.running,
      authenticated: authState.authenticated,
      error: authState.error,
      message: authState.url
        ? "打开 authUrl 扫码/登录完成授权；桥会在授权成功后自动可用，进度见 GET /login/status。"
        : "CLI 暂未返回授权链接，可用 GET /login/status 查看进度。",
    });
  }

  if (req.method === "GET" && path === "/login/status") {
    return sendJson(res, 200, { ok: true, ...authState, loginMethod: CONFIG.loginMethod });
  }

  sendOpenAiError(res, 404, `没有这个端点：${path}`);
});

// 兜底：任何漏网的 rejection 都只记日志，不让整个桥退出（桥一退，工作台整页报错）。
process.on("unhandledRejection", (err) => log("[warn] 未处理的 rejection：", err?.message ?? err));
process.on("uncaughtException", (err) => log("[warn] 未捕获异常：", err?.message ?? err));

server.listen(PORT, HOST, () => {
  const cli = resolveCli();
  log(`WorkBuddy CLI 桥已启动：http://${HOST}:${PORT}/v1`);
  log(cli ? `CLI（${cli.source}）：${cli.command} ${cli.args.join(" ")}` : "⚠ 未找到官方 CLI：先在 wbcli/runtime 里 npm install @tencent-ai/codebuddy-code");
  if (configError) log(`⚠ ${configError}`);
  log(`配置：${CONFIG_PATH}`);
  log(`在小说工作台里把 baseURL 填 http://${HOST}:${PORT}/v1，API Key 随便填，模型选 ${Object.keys(MODEL_ALIASES).join(" / ")}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    log("收到退出信号，关闭 CLI");
    try { client?.close(); } catch { /* ignore */ }
    process.exit(0);
  });
}
