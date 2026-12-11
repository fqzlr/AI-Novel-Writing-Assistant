/**
 * 独立登录守卫：在独立进程里完成 ACP 授权握手，把链接写到 login-result.json。
 * 桥的 /login 有时会因自身进程状态异常（CLI 秒退 code 5）拿不到链接，这个脚本用于兜底。
 *
 * 用法：node .workbuddy/wbcli/login-keeper.mjs [methodId] [timeoutMs]
 * 产出：.workbuddy/wbcli/login-result.json
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { AcpClient } from "./acp.mjs";

const HERE = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const OUT = join(HERE, "login-result.json");
const SCRATCH = join(HERE, "scratch");

const methodId = process.argv[2] || "internal";
const timeoutMs = Number(process.argv[3] || 300000);

const state = { running: true, methodId, url: "", authenticated: null, nickname: "", error: null, startedAt: Date.now() };
const flush = () => writeFileSync(OUT, JSON.stringify(state, null, 2), "utf8");
flush();

let client;
try {
  client = new AcpClient({ cwd: SCRATCH });
  client.onAuthUrl = (url) => {
    if (typeof url === "string" && url.startsWith("https://") && !state.url) {
      state.url = url;
      flush();
    }
  };
  client.onUpdate = (params) => {
    const update = params?.update ?? params;
    const hit = update?.authUrl ?? update?.url;
    if (typeof hit === "string" && hit.startsWith("https://") && !state.url) {
      state.url = hit;
      flush();
    }
  };

  await client.initialize();
  const result = await client.authenticate(methodId, timeoutMs);
  state.authenticated = result?._meta?.authenticated === true;
  state.nickname = result?._meta?.["codebuddy.ai/userinfo"]?.userNickname ?? "";
  if (!state.url) state.url = result?._meta?.authUrl ?? "";
} catch (err) {
  state.error = err.message;
} finally {
  state.running = false;
  state.finishedAt = Date.now();
  flush();
  try { client?.close(); } catch { /* 已退出 */ }
  process.exit(0);
}
