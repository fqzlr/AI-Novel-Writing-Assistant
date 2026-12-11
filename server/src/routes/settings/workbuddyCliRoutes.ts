/**
 * WorkBuddy CLI 桥的设置接口。
 *
 * 客户端不直接访问 127.0.0.1:8787：那是另一个进程、且没有 CORS 头。
 * 这里做一层薄代理，把桥的 /health、/login、/login/status 转成应用自己的 API。
 *
 * 桥的端口以 .workbuddy/wbcli/config.json 为准（与 Start-Novel-Studio.bat 一致）。
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Router } from "express";
import type { ApiResponse } from "@ai-novel/shared/types/api";

// src/routes/settings → 上游 4 层即仓库根；build 后 dist/routes/settings 同样成立。
const WB_CLI_DIR = resolve(__dirname, "../../../..", ".workbuddy", "wbcli");
const DEFAULT_PORT = 8787;
const PROBE_TIMEOUT_MS = 6000;
const LOGIN_TIMEOUT_MS = 20000;

export interface WorkBuddyCliBridgeInfo {
  online: boolean;
  endpoint: string;
  port: number;
  cliVersion: string;
  cliSource: string;
  cliSourceLabel: string;
  runtimeMode: string;
  defaultModel: string;
  models: string[];
  aliases: Record<string, string>;
  note: string;
  configPath: string;
  error: string | null;
}

export interface WorkBuddyCliLoginInfo {
  running: boolean;
  authenticated: boolean | null;
  nickname: string;
  authUrl: string;
  methodId: string;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface WorkBuddyCliStatus {
  bridge: WorkBuddyCliBridgeInfo;
  login: WorkBuddyCliLoginInfo;
}

function bridgePort(): number {
  try {
    const raw = readFileSync(join(WB_CLI_DIR, "config.json"), "utf8");
    const port = Number((JSON.parse(raw) as { port?: unknown }).port);
    if (Number.isFinite(port) && port > 0) return port;
  } catch {
    // 配置缺失或损坏时退回默认端口
  }
  const fromEnv = Number(process.env.WB_CLI_BRIDGE_PORT);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : DEFAULT_PORT;
}

async function bridgeJson<T>(path: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const port = bridgePort();
  const timeoutMs = init?.timeoutMs ?? PROBE_TIMEOUT_MS;
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`桥返回 ${response.status}`);
  return (await response.json()) as T;
}

/** 桥离线时不抛错，返回 online=false，让界面自己解释状态。 */
async function readBridgeStatus(): Promise<WorkBuddyCliBridgeInfo> {
  const port = bridgePort();
  const empty: WorkBuddyCliBridgeInfo = {
    online: false,
    endpoint: `http://127.0.0.1:${port}/v1`,
    port,
    cliVersion: "",
    cliSource: "",
    cliSourceLabel: "",
    runtimeMode: "",
    defaultModel: "",
    models: [],
    aliases: {},
    note: "",
    configPath: join(WB_CLI_DIR, "config.json"),
    error: null,
  };
  try {
    const health = await bridgeJson<{
      ok?: boolean;
      cli?: { version?: string; source?: string; sourceLabel?: string } | null;
      models?: string[];
      aliases?: Record<string, string>;
      defaultModel?: string;
      note?: string;
      config?: { error?: string | null; runtimeMode?: string } | null;
    }>("/health");
    return {
      ...empty,
      online: Boolean(health.ok),
      cliVersion: health.cli?.version ?? "",
      cliSource: health.cli?.source ?? "",
      cliSourceLabel: health.cli?.sourceLabel ?? "",
      runtimeMode: health.config?.runtimeMode ?? "",
      defaultModel: health.defaultModel ?? "",
      models: health.models ?? [],
      aliases: health.aliases ?? {},
      note: health.note ?? "",
      error: health.config?.error ?? null,
    };
  } catch (error) {
    return { ...empty, error: error instanceof Error ? error.message : String(error) };
  }
}

async function readLoginStatus(): Promise<WorkBuddyCliLoginInfo> {
  const empty: WorkBuddyCliLoginInfo = {
    running: false,
    authenticated: null,
    nickname: "",
    authUrl: "",
    methodId: "internal",
    error: null,
    startedAt: null,
    finishedAt: null,
  };
  try {
    const data = await bridgeJson<Partial<WorkBuddyCliLoginInfo>>("/login/status");
    return {
      ...empty,
      running: Boolean(data.running),
      authenticated: typeof data.authenticated === "boolean" ? data.authenticated : null,
      nickname: data.nickname ?? "",
      authUrl: data.authUrl ?? "",
      methodId: data.methodId || "internal",
      error: data.error ?? null,
      startedAt: data.startedAt ?? null,
      finishedAt: data.finishedAt ?? null,
    };
  } catch {
    return empty;
  }
}

export function registerWorkBuddyCliRoutes(router: Router): void {
  router.get("/workbuddy-cli/status", async (_req, res, next) => {
    try {
      const [bridge, login] = await Promise.all([readBridgeStatus(), readLoginStatus()]);
      // 桥的 /login/status 只记录"最近一次登录动作"的结果，进程重启后就是空的。
      // 真正的登录态以"能否读到模型目录"为准：未认证时 CLI 会立刻退出，models 为 0。
      const signedIn = login.authenticated === true || bridge.models.length > 0;
      const normalizedLogin: WorkBuddyCliLoginInfo = signedIn
        ? { ...login, authenticated: true, error: null }
        : login;
      const status: WorkBuddyCliStatus = { bridge, login: normalizedLogin };
      res.status(200).json({
        success: true,
        data: status,
        message: bridge.online ? "已读取 WorkBuddy CLI 桥状态。" : "CLI 桥未在运行。",
      } satisfies ApiResponse<WorkBuddyCliStatus>);
    } catch (error) {
      next(error);
    }
  });

  router.post("/workbuddy-cli/login", async (req, res, next) => {
    try {
      const bridge = await readBridgeStatus();
      if (!bridge.online) {
        res.status(503).json({
          success: false,
          data: null,
          message: `CLI 桥没有在 ${bridge.port} 端口运行。先双击 Start-Novel-Studio.bat，或用 WB-Status.bat 看状态。`,
        } satisfies ApiResponse<null>);
        return;
      }
      // 已登录就别再发起授权：CLI 一旦开始新授权就会作废当前令牌，能把正在用的环境搞断。
      // 用户主动「切换账号」时会带 force=true，这时才允许覆盖。
      const force = (req.body as { force?: unknown } | undefined)?.force === true;
      if (bridge.models.length > 0 && !force) {
        res.status(200).json({
          success: true,
          data: { authUrl: "", running: false, authenticated: true, error: null, alreadySignedIn: true },
          message: "当前已经登录，无需重新授权。要换账号请点「切换账号」。",
        });
        return;
      }
      const methodId = (req.body as { methodId?: string } | undefined)?.methodId === "external" ? "external" : "internal";
      const data = await bridgeJson<{ authUrl?: string; running?: boolean; error?: string | null }>("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ methodId }),
        timeoutMs: LOGIN_TIMEOUT_MS,
      });
      res.status(200).json({
        success: true,
        data: { authUrl: data.authUrl ?? "", running: Boolean(data.running), methodId, error: data.error ?? null },
        message: data.authUrl
          ? "已生成登录链接，打开后扫码即可。"
          : "CLI 未返回登录链接，稍后用状态刷新重试。",
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/workbuddy-cli/login/status", async (_req, res, next) => {
    // 桥没有取消端点：等它的超时自然结束，这里只回报当前状态，避免界面卡在「登录中」。
    try {
      const login = await readLoginStatus();
      res.status(200).json({
        success: true,
        data: login,
        message: login.running ? "登录仍在等待扫码，过期后会自动结束。" : "当前没有进行中的登录。",
      });
    } catch (error) {
      next(error);
    }
  });
}
