import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveMobileRoute } from "../src/mobile/workbench/mobileRoutes.ts";

const clientDir = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(clientDir, "tests", `.mobile-workbench-${process.pid}.mjs`);
let render;
before(async () => {
  const { build } = createRequire(import.meta.resolve("vite"))("esbuild");
  await build({ stdin: { resolveDir: clientDir, loader: "tsx", contents: `
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MobileAppShell} from './src/mobile/workbench';
const book={id:'book',title:'测试小说',directorVersion:'v2',estimatedChapterCount:10,_count:{chapters:1},bookProgress:{writtenChapters:1,targetChapters:10},chapters:[{id:'chapter',order:1,title:'第一章',content:'已保存的正文。'}]};
const task={id:'run',kind:'novel_workflow',title:'章节任务',status:'failed',pendingManualRecovery:true,progress:0.5,sourceRoute:'/lab/director/book',lastError:'需要重试'};
export function render(path) {
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 client.setQueryData(['mobileShelf',1,''],{data:{items:[book],total:1,totalPages:1}});
 client.setQueryData(['mobileNovel','book'],{data:book});
 client.setQueryData(['mobileRecords',undefined],{data:{items:[task]}});
 client.setQueryData(['mobileNotifications'],{data:{items:[{itemType:'task',directorTaskId:'run',novelId:'book',novelTitle:'测试小说',reasonLabel:'暂停提醒',followUpSummary:'请查看本书任务'}]}});
 try{return renderToStaticMarkup(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><MobileAppShell/></MemoryRouter></QueryClientProvider>);}
 finally{client.clear();}
}
` }, bundle: true, platform: "node", format: "esm", packages: "external", jsx: "automatic", alias: { "@": path.join(clientDir, "src") }, define: { "import.meta.env": "{}" }, outfile: output });
  ({ render } = await import(pathToFileURL(output).href));
});
after(() => { if (fs.existsSync(output)) fs.unlinkSync(output); });

test("mobile route policy routes every workstation entry instead of hiding it behind a desktop notice", () => {
  assert.deepEqual(resolveMobileRoute("/"), { kind: "shell", screen: "shelf" });
  assert.deepEqual(resolveMobileRoute("/novels"), { kind: "shell", screen: "shelf" });
  assert.deepEqual(resolveMobileRoute("/tasks"), { kind: "shell", screen: "records" });
  assert.deepEqual(resolveMobileRoute("/auto-director/follow-ups"), { kind: "shell", screen: "records" });
  assert.deepEqual(resolveMobileRoute("/mobile/tools"), { kind: "shell", screen: "tools" });
  assert.deepEqual(resolveMobileRoute("/mobile/account"), { kind: "shell", screen: "account" });

  assert.deepEqual(resolveMobileRoute("/novels/create"), { kind: "create" });
  assert.deepEqual(resolveMobileRoute("/novels/auto-director"), { kind: "create" });

  assert.deepEqual(resolveMobileRoute("/novels/book/chapters/chapter"), { kind: "chapter", novelId: "book", chapterId: "chapter" });
  assert.equal(resolveMobileRoute("/novels/book/edit").kind, "novel");
  assert.equal(resolveMobileRoute("/novels/book/revision").kind, "novel");

  assert.deepEqual(resolveMobileRoute("/settings/models"), { kind: "embedded", tab: "account" });
  assert.deepEqual(resolveMobileRoute("/prompt-workbench"), { kind: "embedded", tab: "account" });
  assert.deepEqual(resolveMobileRoute("/worlds"), { kind: "embedded", tab: "tools" });
  assert.deepEqual(resolveMobileRoute("/outlines"), { kind: "embedded", tab: "shelf" });
});

test("mobile shelf shows progress and the quick create entry without hiding the book workspace", () => {
  const html = render("/novels");
  assert.match(html, /我的小说/);
  assert.match(html, /已写 1 \/ 10 章/);
  assert.match(html, /开始创作/);
  assert.match(html, /href="\/novels\/book\/edit"/);
  assert.match(html, /href="\/novels\/create"/);
});

test("mobile records stay read only and link back to the source page", () => {
  const records = render("/tasks");
  assert.match(records, /打开来源页面/);
  assert.match(records, /href="\/lab\/director\/book"/);
  assert.doesNotMatch(records, />重试<|>取消<|>继续<|>暂停</);

  const notifications = render("/auto-director/follow-ups");
  assert.match(notifications, /暂停提醒/);
  assert.match(notifications, /href="\/novels\/book\/edit"/);
});

test("mobile chapter opens a full screen reader with an edit entry", () => {
  const html = render("/novels/book/chapters/chapter");
  assert.match(html, /已保存的正文/);
  assert.match(html, /编辑正文/);
  assert.match(html, /返回本书/);
  assert.doesNotMatch(html, /导出|批量拆章|API Key|角色表单/);
});

test("mobile shell keeps the tool and account entries reachable", () => {
  const tools = render("/mobile/tools");
  assert.match(tools, /创作工具/);
  assert.match(tools, /创作与拆解/);
  assert.match(tools, /素材与规则/);

  const account = render("/mobile/account");
  assert.match(account, /界面语言/);
  assert.match(account, /href="\/settings"/);
});
