/**
 * 官方 CLI 探测。
 *
 * 优先级（从稳到不稳）：
 *   1. 环境变量 WB_CLI_PATH 显式指定
 *   2. 项目自带 runtime：<本目录>/runtime/node_modules/@tencent-ai/codebuddy-code  ← 默认命脉
 *   3. PATH 里的 codebuddy 可执行文件（通常是全局 npm 安装）
 *   4. 用户目录常见位置（~/.local/bin、~/.agy/bin）
 *   5. npm 全局安装的 bin 脚本
 *   6. 外部软件自带的 runtime（如桌面端 / 参考软件），仅作兜底
 *
 * 只有带完整 dist（dist/codebuddy.js 或 codebuddy-headless.js）的包才可用；
 * WorkBuddy 安装目录里那份 lite-wb 精简包脱离宿主会挂死，刻意不采用。
 *
 * 环境变量：
 *   WB_CLI_PATH         直接指定 CLI 入口（.js 或可执行文件），优先级最高
 *   WB_CLI_RUNTIME_MODE local | external | any（默认 any，即 local 缺失才外借）
 *   WB_CLI_RUNTIME_DIR  额外指定的外部 runtime 根目录
 *   WB_CLI_NODE         指定跑 .js 入口的 node 可执行文件
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const isWindows = process.platform === "win32";
const BIN = isWindows ? "codebuddy.exe" : "codebuddy";

/** 项目自带的独立 runtime —— 桥的命脉，跟着仓库走，不受其他软件卸载影响。 */
export const LOCAL_PKG_ROOT = join(HERE, "runtime", "node_modules", "@tencent-ai", "codebuddy-code");

/** 外部 runtime（兜底用，优先级最低）。 */
const EXTERNAL_RUNTIME_ROOTS = [
  process.env.WB_CLI_RUNTIME_DIR,
  "D:/Program Files/yangzhi/stable/app/Resources/app/runtime",
  "C:/Program Files/yangzhi/stable/app/Resources/app/runtime",
].filter(Boolean);

const runtimeMode = () => String(process.env.WB_CLI_RUNTIME_MODE ?? "any").toLowerCase();

let cache;

function hasFullDist(pkgRoot) {
  return existsSync(join(pkgRoot, "dist", "codebuddy.js")) || existsSync(join(pkgRoot, "dist", "codebuddy-headless.js"));
}

/** 取一个 node 可执行文件的主版本号；探测失败返回 0。 */
function nodeMajor(path) {
  try {
    const out = execFileSync(path, ["-v"], { encoding: "utf8", timeout: 8000, windowsHide: true }).trim();
    const major = Number(String(out).replace(/^v/i, "").split(".")[0]);
    return Number.isFinite(major) ? major : 0;
  } catch {
    return 0;
  }
}

/** CLI 2.19x 要求 Node ≥ 24：用 v22 去跑它，子进程会直接退出（表现为 code 5）。 */
const MIN_NODE_MAJOR = 24;

let nodeCache;
export function cliNode() {
  if (nodeCache) return nodeCache;
  const candidates = [
    process.env.WB_CLI_NODE,
    join(HERE, "runtime", "node", isWindows ? "node.exe" : "bin/node"),
    isWindows ? "C:/Program Files/nodejs/node.exe" : "/usr/local/bin/node",
    isWindows ? undefined : "/usr/bin/node",
    // 最后才用跑桥自己的 node：PATH 上的 Node 常常是旧版本
    process.execPath,
    ...EXTERNAL_RUNTIME_ROOTS.map((root) => join(normalize(root), "node", isWindows ? "node.exe" : "node")),
  ].filter(Boolean);

  const unique = [...new Set(candidates)];
  const usable = unique.find((path) => existsSync(path) && nodeMajor(path) >= MIN_NODE_MAJOR);
  nodeCache = usable ?? unique.find((path) => existsSync(path)) ?? process.execPath;
  return nodeCache;
}

function bundledNode() {
  return cliNode();
}

/** 选中解释器的版本号（形如 v24.14.0），给 /health 展示用。 */
let nodeVersionCache;
export function cliNodeVersion() {
  if (nodeVersionCache === undefined) {
    try {
      nodeVersionCache = execFileSync(cliNode(), ["-v"], { encoding: "utf8", timeout: 8000, windowsHide: true }).trim();
    } catch {
      nodeVersionCache = "";
    }
  }
  return nodeVersionCache;
}

/** 把一个「包目录」转成可执行的调用方式。 */
function fromPkgRoot(pkgRoot, source) {
  if (!pkgRoot || !existsSync(pkgRoot) || !hasFullDist(pkgRoot)) return null;
  const entry = join(pkgRoot, "bin", "codebuddy");
  if (!existsSync(entry)) return null;
  return { command: bundledNode(), args: [entry], source, pkgRoot };
}

export function resolveCli({ refresh = false } = {}) {
  if (!refresh && cache !== undefined) return cache;

  // 1) 显式指定
  const explicit = process.env.WB_CLI_PATH;
  if (explicit && existsSync(explicit)) {
    cache = explicit.endsWith(".js")
      ? { command: bundledNode(), args: [explicit], source: "env", pkgRoot: dirname(explicit) }
      : { command: explicit, args: [], source: "env", pkgRoot: null };
    return cache;
  }

  // 2) 项目自带 runtime（默认命脉）
  if (runtimeMode() !== "external") {
    const local = fromPkgRoot(LOCAL_PKG_ROOT, "local");
    if (local) { cache = local; return cache; }
  }

  // 3) PATH 里的标准可执行文件
  for (const entry of (process.env.PATH ?? "").split(isWindows ? ";" : ":").filter(Boolean)) {
    const candidate = join(entry.trim(), BIN);
    if (existsSync(candidate)) { cache = { command: candidate, args: [], source: "path", pkgRoot: null }; return cache; }
  }

  // 4) 用户目录常见位置
  const fixed = isWindows
    ? [join(homedir(), ".local", "bin", "codebuddy.exe"), join(homedir(), ".agy", "bin", "codebuddy.exe")]
    : [join(homedir(), ".local", "bin", "codebuddy"), join(homedir(), ".agy", "bin", "codebuddy"), "/opt/homebrew/bin/codebuddy", "/usr/local/bin/codebuddy"];
  for (const candidate of fixed) {
    if (existsSync(candidate)) { cache = { command: candidate, args: [], source: "userdir", pkgRoot: null }; return cache; }
  }

  // 5) npm 全局安装的 bin 脚本（用 node 跑）
  const npmScript = isWindows
    ? join(homedir(), "AppData", "Roaming", "npm", "node_modules", "@tencent-ai", "codebuddy-code", "bin", "codebuddy")
    : "/usr/local/lib/node_modules/@tencent-ai/codebuddy-code/bin/codebuddy";
  if (existsSync(npmScript)) {
    cache = { command: bundledNode(), args: [npmScript], source: "npm-global", pkgRoot: dirname(dirname(npmScript)) };
    return cache;
  }

  // 6) 外部软件 runtime（兜底）
  if (runtimeMode() !== "local") {
    for (const root of EXTERNAL_RUNTIME_ROOTS) {
      const external = fromPkgRoot(join(normalize(root), "codebuddy", "node_modules", "@tencent-ai", "codebuddy-code"), "external");
      if (external) { cache = external; return cache; }
    }
  }

  cache = null;
  return cache;
}

/** 读 CLI 包版本，用于健康检查展示。 */
export function cliVersion(cli) {
  const root = cli?.pkgRoot;
  if (!root) return "";
  try {
    return JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version ?? "";
  } catch {
    return "";
  }
}
