/**
 * 一次性授权：驱动官方 CLI 走 OAuth，把授权链接打印出来。
 *
 *   node .workbuddy/wbcli/login.mjs           # 默认微信扫码（internal）
 *   node .workbuddy/wbcli/login.mjs external  # Google / GitHub（external）
 *
 * 链接只在本次有效，扫码/登录完成后脚本自己退出；成功后桥即可直接生成。
 */
import { AcpClient } from "./acp.mjs";
import { resolveCli } from "./cliResolve.mjs";

const methodId = process.argv[2] === "external" ? "external" : "internal";
const cwd = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

if (!resolveCli()) {
  console.error("未找到官方 CLI。先安装：npm i -g @tencent-ai/codebuddy-code");
  process.exit(1);
}

const client = new AcpClient({ cwd });
let printed = false;

function printUrl(url) {
  if (printed || typeof url !== "string" || !url.startsWith("https://")) return;
  printed = true;
  console.log("\n请打开下面的链接完成授权（4 分钟内有效）：\n");
  console.log(`  ${url}\n`);
}

client.onAuthUrl = printUrl;
client.onUpdate = (params) => {
  const update = params?.update ?? params;
  printUrl(update?.authUrl ?? update?.url);
};

(async () => {
  try {
    await client.initialize();
    console.log(`已连接官方 CLI，正在申请授权方式：${methodId === "internal" ? "微信扫码" : "Google / GitHub"}…`);
    const result = await client.authenticate(methodId, 300000);
    const authUrl = result?._meta?.authUrl ?? result?.authUrl ?? "";
    if (authUrl) printUrl(authUrl);
    const nickname = result?._meta?.["codebuddy.ai/userinfo"]?.userNickname ?? "";
    console.log(`授权结果：${result?._meta?.authenticated === true ? "已登录" : "已返回"}${nickname ? `（${nickname}）` : ""}`);
    process.exit(0);
  } catch (err) {
    if (/cancel/i.test(err.message)) {
      console.error("授权被取消或被新请求打断，请重新执行本脚本。");
    } else {
      console.error(`授权失败：${err.message}`);
    }
    process.exit(1);
  } finally {
    client.close();
  }
})();
