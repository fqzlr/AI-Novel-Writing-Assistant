import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  RefreshCw,
  ScanLine,
  ServerOff,
  TerminalSquare,
  Trash2,
} from "lucide-react";
import type { APIKeyStatus, WorkBuddyCliStatus } from "@/api/settings";
import {
  getWorkBuddyCliStatus,
  saveAPIKeySetting,
  startWorkBuddyCliLogin,
} from "@/api/settings";
import { queryKeys } from "@/api/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppDialogContent, Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** 桥给的登录链接大约 4 分钟有效，这里按 240s 倒计时。 */
const LOGIN_WINDOW_MS = 240_000;

const STATUS_QUERY_KEY = ["settings", "workbuddy-cli", "status"] as const;

function formatRemaining(startedAt: number | null | undefined) {
  if (!startedAt) return "";
  const left = Math.max(0, Math.round((startedAt + LOGIN_WINDOW_MS - Date.now()) / 1000));
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function StatusPill({ tone, children }: { tone: "ok" | "warn" | "idle" | "busy"; children: React.ReactNode }) {
  const styles = {
    ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    warn: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    idle: "border-border bg-muted text-muted-foreground",
    busy: "border-primary/30 bg-primary/10 text-primary",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", styles[tone])}>
      {children}
    </span>
  );
}

function Metric({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border/60 bg-background/70 px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-medium text-foreground" title={title ?? value}>{value || "—"}</div>
    </div>
  );
}

export default function WorkBuddyCliCard(props: {
  provider: APIKeyStatus;
  onTest: (provider: APIKeyStatus) => void;
  isTesting: boolean;
  testResult?: string;
  onRemove: () => void;
  isRemoving: boolean;
}) {
  const { provider, onTest, isTesting, testResult, onRemove, isRemoving } = props;
  const queryClient = useQueryClient();
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedModel, setSelectedModel] = useState(provider.currentModel || "");
  /** 点击时同步打开的占位窗口：异步 fetch 之后 window.open 会被弹窗拦截器静默丢掉。 */
  const loginWindowRef = useRef<Window | null>(null);
  /** 不弹新窗口也要有可见反馈，否则按钮看起来像"点了没反应"。 */
  const [loginMessage, setLoginMessage] = useState("");
  /** true = 切账号（会作废旧令牌）；false = 首次登录 / 重新登录。 */
  const [isSwitching, setIsSwitching] = useState(false);

  const statusQuery = useQuery({
    queryKey: STATUS_QUERY_KEY,
    queryFn: getWorkBuddyCliStatus,
    // 桥没起、或者在等扫码时要盯得紧一点；一切正常就慢慢来。
    refetchInterval: (query) => {
      const data = query.state.data?.data;
      if (!data) return 5000;
      if (!data.bridge?.online) return 5000;
      if (data.login?.running) return 3000;
      return 20000;
    },
    refetchOnWindowFocus: true,
  });

  const status: WorkBuddyCliStatus | undefined = statusQuery.data?.data;
  const bridge = status?.bridge;
  const login = status?.login;

  const loginMutation = useMutation({
    mutationFn: (opts?: { force?: boolean }) => startWorkBuddyCliLogin("internal", opts?.force === true),
    onSuccess: (payload) => {
      const url = payload.data?.authUrl ?? "";
      const win = loginWindowRef.current;
      if (url) {
        // 占位窗口是在点击时同步打开的，这里只负责换地址；浏览器不会拦它。
        if (win && !win.closed) {
          try {
            win.location.href = url;
          } catch {
            window.open(url, "_blank", "noopener,noreferrer");
          }
        } else {
          window.open(url, "_blank", "noopener,noreferrer");
        }
        setLoginMessage(payload.message ?? "");
      } else {
        if (win && !win.closed) win.close();
        setLoginMessage(
          payload.message ??
            "CLI 未返回登录链接。请稍点「刷新状态」后重试；仍未解决就把桥窗口的日志发我。",
        );
      }
      loginWindowRef.current = null;
      void queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
    },
    onError: (error) => {
      const win = loginWindowRef.current;
      if (win && !win.closed) win.close();
      loginWindowRef.current = null;
      setLoginMessage(error instanceof Error ? error.message : "发起登录失败，请重试。");
    },
  });

  const modelMutation = useMutation({
    mutationFn: (model: string) => saveAPIKeySetting(provider.provider, { model }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.apiKeys });
      void queryClient.invalidateQueries({ queryKey: queryKeys.llm.providers });
    },
  });

  useEffect(() => {
    setSelectedModel(provider.currentModel || "");
  }, [provider.currentModel]);

  const modelOptions = useMemo(() => {
    const merged = new Set<string>([...(bridge?.models ?? []), ...(provider.models ?? []), provider.currentModel].filter(Boolean));
    return Array.from(merged);
  }, [bridge?.models, provider.models, provider.currentModel]);

  const isAuthenticated = login?.authenticated === true;
  const isWaitingScan = Boolean(login?.running);
  const bridgeOnline = Boolean(bridge?.online);

  const copyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(bridge?.endpoint ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const authTone: "ok" | "warn" | "idle" | "busy" = isWaitingScan
    ? "busy"
    : isAuthenticated
      ? "ok"
      : bridgeOnline
        ? "warn"
        : "idle";
  const authLabel = isWaitingScan ? "等待扫码" : isAuthenticated ? "已登录" : bridgeOnline ? "未登录" : "未知";

  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-primary/15 bg-gradient-to-b from-primary/[0.06] to-background shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="flex min-w-0 gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <TerminalSquare className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-medium text-foreground">{provider.displayName || provider.name}</span>
              <Badge variant="outline" className="border-primary/30 text-primary">本地桥</Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">扫码登录即可使用，不需要 API Key</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill tone={bridgeOnline ? "ok" : "warn"}>
            <span className={cn("h-1.5 w-1.5 rounded-full", bridgeOnline ? "bg-emerald-500" : "bg-amber-500")} />
            {bridgeOnline ? "桥在线" : "桥未启动"}
          </StatusPill>
          <StatusPill tone={authTone}>{authLabel}</StatusPill>
        </div>
      </div>

      <div className="space-y-3 px-4 py-3">
        {!bridgeOnline ? (
          <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <ServerOff className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 space-y-1">
              <p className="font-medium">本地 CLI 桥没有在运行</p>
              <p className="text-amber-700/90 dark:text-amber-200/80">
                双击 <span className="font-mono">AI Novel Studio.bat</span>，按{" "}
                <span className="font-mono">[1]</span> 启动服务会连带拉起桥，按{" "}
                <span className="font-mono">[5]</span> 可单独重启桥，按{" "}
                <span className="font-mono">[2]</span> 看它到底卡在哪。
              </p>
            </div>
          </div>
        ) : isAuthenticated ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="min-w-0 truncate">
              已登录{login?.nickname ? `：${login.nickname}` : ""}，模型额度直连 WorkBuddy 账号。
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-primary/30 bg-background/60 px-3 py-3">
            <p className="text-xs font-medium text-foreground">还差一步：扫码登录</p>
            <p className="mt-1 text-xs text-muted-foreground">
              点下面的按钮生成官方登录链接，微信扫码后这张卡片会自动变成「已登录」。
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Metric label="CLI 版本" value={bridge?.cliVersion ?? ""} />
          <Metric label="可用模型" value={bridge ? `${bridge.models.length}` : ""} />
          <Metric
            label="运行时"
            value={bridge?.cliSource === "local" ? "项目自带" : bridge?.cliSourceLabel ?? ""}
            title={bridge?.cliSourceLabel}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              setIsSwitching(false);
              setLoginMessage("");
              setIsLoginOpen(true);
            }}
            disabled={!bridgeOnline || loginMutation.isPending}
            title={bridgeOnline ? undefined : "先启动 CLI 桥"}
          >
            <ScanLine className="h-4 w-4" />
            {isAuthenticated ? "重新登录" : isWaitingScan ? "继续登录" : "扫码登录"}
          </Button>
          {isAuthenticated ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIsSwitching(true);
                setLoginMessage("");
                setIsLoginOpen(true);
              }}
              disabled={!bridgeOnline || loginMutation.isPending}
              title="换用另一个 WorkBuddy 账号；旧账号的登录态会失效"
            >
              <LogOut className="h-4 w-4" />
              切换账号
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => void statusQuery.refetch()} disabled={statusQuery.isFetching}>
            <RefreshCw className={cn("h-4 w-4", statusQuery.isFetching && "animate-spin")} />
            刷新状态
          </Button>
          <Button size="sm" variant="ghost" onClick={copyEndpoint} disabled={!bridge?.endpoint}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "已复制" : "复制地址"}
          </Button>
        </div>

        <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">默认模型</div>
              <div className="text-xs text-muted-foreground">
                取桥的模型目录，改完立即生效，任务路由未单独指定时都用它。
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                className="h-8 max-w-[190px] rounded-md border border-input bg-background px-2 text-sm"
                value={selectedModel}
                onChange={(event) => setSelectedModel(event.target.value)}
                disabled={!modelOptions.length}
              >
                {!modelOptions.length ? <option value="">（桥未就绪）</option> : null}
                {modelOptions.map((model) => <option key={model} value={model}>{model}</option>)}
              </select>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedModel || selectedModel === provider.currentModel || modelMutation.isPending}
                onClick={() => modelMutation.mutate(selectedModel)}
              >
                {modelMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                保存
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => onTest(provider)} disabled={isTesting || !bridgeOnline}>
              {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              测试连接
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={onRemove} disabled={isRemoving}>
              <Trash2 className="h-4 w-4" />
              移除
            </Button>
          </div>
          <span className="max-w-[220px] truncate text-[11px] text-muted-foreground" title={bridge?.endpoint}>
            {bridge?.endpoint ?? "http://127.0.0.1:8787/v1"}
          </span>
        </div>

        {testResult ? <p className="text-xs text-muted-foreground">{testResult}</p> : null}
        {login?.error ? (
          <p className="flex items-start gap-1.5 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {login.error}
          </p>
        ) : null}
        {bridge?.note && isAuthenticated ? <p className="text-xs text-muted-foreground">桥提示：{bridge.note}</p> : null}
      </div>

      <Dialog open={isLoginOpen} onOpenChange={setIsLoginOpen}>
        <AppDialogContent
          title={isSwitching ? "切换 WorkBuddy 账号" : "扫码登录 WorkBuddy CLI"}
          description={
            isSwitching
              ? "登录页里选「登录其它帐号」即可换成另一个微信 / Google / GitHub 账号。"
              : "登录会在官方页面完成，小说应用不接触你的凭据。"
          }
          className="max-w-lg"
        >
          <div className="space-y-4">
            <div className="flex gap-2 rounded-lg border border-amber-500/35 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">{isSwitching ? "切换会让当前账号的令牌失效" : "发起登录会让当前令牌立即失效"}</p>
                <p className="text-amber-700/90 dark:text-amber-200/80">
                  {isSwitching
                    ? "授权完成前，卡片会显示「未登录」，生成正文会失败。旧账号的登录态也会随之失效，等于退出登录。"
                    : "在你扫码完成之前，这张卡片会一直显示「未登录」，此时生成正文会失败。请确保你能在 4 分钟内完成扫码。"}
                </p>
              </div>
            </div>

            {isWaitingScan ? (
              <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/[0.05] px-3 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  正在等待扫码
                  <span className="font-mono text-xs text-muted-foreground">{formatRemaining(login?.startedAt)}</span>
                </div>
                <p className="text-xs text-muted-foreground">二维码页面已经打开？没打开就点下面的按钮。</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => login?.authUrl && window.open(login.authUrl, "_blank", "noopener,noreferrer")}
                  disabled={!login?.authUrl}
                >
                  <ExternalLink className="h-4 w-4" />
                  打开登录页
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Button
                  className="w-full"
                  disabled={loginMutation.isPending}
                  onClick={() => {
                    setLoginMessage("");
                    // 必须在点击的同步阶段开窗：await 之后调用会被浏览器判定为非用户手势而拦掉。
                    loginWindowRef.current = window.open("about:blank", "workbuddy-cli-login");
                    loginMutation.mutate({ force: isSwitching });
                  }}
                >
                  {loginMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
                  {loginMutation.isPending
                    ? "正在生成链接…"
                    : isSwitching
                      ? "生成切换链接并打开"
                      : "生成登录链接并打开"}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  用微信扫码，或改用 Google / GitHub 登录（命令行：<span className="font-mono">login.mjs external</span>）
                </p>
                {loginMessage ? (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-200">
                    {loginMessage}
                  </p>
                ) : null}
              </div>
            )}

            <div className="space-y-1 rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <div className="flex justify-between gap-2">
                <span>桥地址</span>
                <span className="truncate font-mono">{bridge?.endpoint}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>CLI 版本</span>
                <span className="font-mono">{bridge?.cliVersion || "—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>运行时来源</span>
                <span className="truncate">{bridge?.cliSourceLabel || "—"}</span>
              </div>
            </div>

            {loginMutation.data?.message ? (
              <p className="text-xs text-muted-foreground">{loginMutation.data.message}</p>
            ) : null}
            {login?.error ? <p className="text-xs text-destructive">{login.error}</p> : null}
          </div>
        </AppDialogContent>
      </Dialog>
    </div>
  );
}
