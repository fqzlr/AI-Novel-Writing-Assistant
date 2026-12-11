/**
 * WorkBuddy / CodeBuddy 官方 CLI 的 ACP（JSON-RPC over stdio）客户端。
 * 协议来源：CLI 内置 OpenAPI 文档（initialize / session/new / session/prompt / session/update）。
 * 只做本桥需要的最小集合：初始化、建会话、切模型、发一轮消息、收增量文本。
 */
import { spawn } from "node:child_process";
import { resolveCli } from "./cliResolve.mjs";

/** 宿主（WorkBuddy 桌面壳）会注入 CODEBUDDY_* / NODE_OPTIONS / LSBOX_* / WORKBUDDY_*，
 * 泄漏给子 CLI 会把进程劫持成宿主附属模式（initialize 无响应），必须整体剥离。 */
function childEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue;
    if (/^CODEBUDDY_/i.test(key)) continue;
    if (/^(NODE_OPTIONS|NODE_EXTRA_CA_CERTS|LSBOX_|WORKBUDDY_)/i.test(key)) continue;
    env[key] = value;
  }
  env.CODEBUDDY_CODE_DISABLE_BACKGROUND_TASKS = "1";
  // 守护进程端口隔离：本机常驻的 WorkBuddy 会占用稳定端口，共用会 EADDRINUSE。
  delete env.CODEBUDDY_DESKTOP_DAEMON_STABLE_PORT;
  env.CODEBUDDY_DAEMON_CONFIGURED_PORT = String(42000 + (process.pid % 20000));
  return { ...env, ...extra };
}

/** 空 MCP + 禁用工具 + 不落会话：让 CLI 只当纯文本模型用，别去动磁盘。 */
const BASE_ARGS = [
  "--acp",
  "--tools", "",
  "--strict-mcp-config",
  "--mcp-config", JSON.stringify({ mcpServers: {} }),
  "--no-session-persistence",
];

export class AcpClient {
  constructor({ cwd, cli, env } = {}) {
    const resolved = cli ?? resolveCli();
    if (!resolved) {
      throw Object.assign(new Error("未找到 WorkBuddy / CodeBuddy 官方 CLI（可用 WB_CLI_PATH 指定）"), { status: 503 });
    }
    this.cliPath = resolved.command;
    this.pending = new Map();
    this.nextId = 1;
    this.buffer = "";
    this.stderrTail = "";
    this.closed = false;
    this.onUpdate = null;
    this.onAuthUrl = null;

    this.proc = spawn(resolved.command, [...resolved.args, ...BASE_ARGS], {
      cwd,
      env: childEnv(env),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (chunk) => this.#feed(chunk));
    this.proc.stderr.setEncoding("utf8");
    this.proc.stderr.on("data", (chunk) => {
      this.stderrTail = (this.stderrTail + chunk).slice(-2000);
    });
    const failAll = (err) => {
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(err);
      }
      this.pending.clear();
    };
    this.proc.on("error", (err) => failAll(err));
    this.proc.on("close", (code) => {
      this.closed = true;
      failAll(new Error(`官方 CLI 进程已退出（code ${code}）${this.stderrTail ? `：${this.stderrTail.trim().split("\n").pop()}` : ""}`));
    });
  }

  #feed(chunk) {
    this.buffer += chunk;
    let index;
    while ((index = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (line) this.#handleLine(line);
    }
  }

  #handleLine(line) {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (message.id !== undefined && (message.result !== undefined || message.error !== undefined)) {
      const entry = this.pending.get(message.id);
      if (!entry) return;
      this.pending.delete(message.id);
      clearTimeout(entry.timer);
      message.error ? entry.reject(new Error(message.error.message || "官方 CLI 返回错误")) : entry.resolve(message.result ?? {});
      return;
    }
    if (message.method === "session/update") {
      this.onUpdate?.(message.params ?? {});
      return;
    }
    // 授权链接：部分版本当独立通知推过来（params 就是 { authUrl }）
    if (message.method === "_codebuddy.ai/authUrl") {
      const url = String(message.params?.authUrl ?? message.params?.url ?? "");
      if (url) this.onAuthUrl?.(url);
      return;
    }
    // 权限请求一律拒绝：本桥只跑纯文本，不该出现工具调用。
    if (message.method === "session/request_permission" && typeof message.id === "number") {
      this.#write({ jsonrpc: "2.0", id: message.id, result: { outcome: { outcome: "cancelled" } } });
    }
  }

  #write(payload) {
    try { this.proc.stdin.write(`${JSON.stringify(payload)}\n`); } catch { /* 进程已退出 */ }
  }

  request(method, params, timeoutMs = 60000, timeoutMessage = "官方 CLI 响应超时") {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(timeoutMessage));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.#write({ jsonrpc: "2.0", id, method, params });
    });
  }

  initialize(clientInfo = { name: "novelWorkbuddyBridge", version: "1.0.0" }) {
    return this.request("initialize", { protocolVersion: 1, clientInfo, clientCapabilities: {} }, 75000, "官方 CLI 初始化超时");
  }

  /** 建会话。不同 CLI 版本对目录字段名不一致（cwd / workingDirectory），逐个试。 */
  async newSession(workingDirectory, timeoutMs = 90000) {
    for (const params of [{ cwd: workingDirectory, mcpServers: [] }, { workingDirectory, mcpServers: [] }]) {
      try {
        return await this.request("session/new", params, timeoutMs, "官方 CLI 建会话超时");
      } catch (err) {
        if (!/invalid params|参数/i.test(err.message)) throw err;
      }
    }
    throw new Error("官方 CLI 拒绝 session/new（cwd 与 workingDirectory 两种字段都不认）");
  }

  setModel(sessionId, modelId) {
    return this.request("session/set_model", { sessionId, modelId }, 30000, "官方 CLI 切模型超时");
  }

  prompt(sessionId, text, timeoutMs = 600000) {
    return this.request("session/prompt", { sessionId, prompt: [{ type: "text", text }] }, timeoutMs, "官方 CLI 推理超时");
  }

  /**
   * 中止某一轮生成（ACP 通知，无回包）。
   * 用在工作台主动断开时：不掐掉的话，这一轮会继续占着串行车道，
   * 后面的重试全排在它后面，最后一起超时。
   */
  cancel(sessionId) {
    try {
      this.#write({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId } });
      return true;
    } catch {
      return false;
    }
  }

  authenticate(methodId = "internal", timeoutMs = 240000) {
    return this.request("authenticate", { methodId }, timeoutMs, "官方授权等待超时，请重新发起");
  }

  close() {
    try { this.proc.stdin.end(); } catch { /* 已退出 */ }
    try { this.proc.kill(); } catch { /* 已退出 */ }
  }
}

/** 读模型目录：initialize + session/new 后取 availableModels（未登录也可能拿到目录）。 */
export async function readCatalog(cwd) {
  const client = new AcpClient({ cwd });
  try {
    await client.initialize();
    const session = await client.newSession(cwd);
    const list = session?.models?.availableModels ?? [];
    return {
      sessionId: session?.sessionId,
      currentModelId: session?.models?.currentModelId,
      models: list
        .map((m) => ({ id: String(m.modelId ?? ""), label: String(m.name ?? m.modelId ?? "") }))
        .filter((m) => m.id && !m.id.startsWith("custom-local:")),
    };
  } finally {
    client.close();
  }
}

/** ACP 增量事件 → 纯文本。兼容 content.text 与 content.delta.text 两种写法。 */
export function textOfUpdate(update) {
  if (!update || typeof update !== "object") return "";
  const kind = update.sessionUpdate ?? update.type;
  if (kind !== "agent_message_chunk") return "";
  const content = update.content ?? {};
  if (typeof content.text === "string") return content.text;
  if (typeof content.delta?.text === "string") return content.delta.text;
  return "";
}

/** 从 session/prompt 的 result 里抠出 CLI 的真实错误（refusal 时只在这里有信息）。 */
export function refusalMessage(result) {
  const meta = result?._meta ?? {};
  const raw = meta["codebuddy.ai/errorMessage"] ?? result?.errorMessage;
  if (typeof raw !== "string" || !raw.trim()) return "";
  try {
    const parsed = JSON.parse(raw);
    return String(parsed?.data?.details || parsed?.message || raw).slice(0, 400);
  } catch {
    return raw.slice(0, 400);
  }
}
