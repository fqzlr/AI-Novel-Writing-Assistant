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
let renderGraph;
before(async () => {
  const { build } = createRequire(import.meta.resolve("vite"))("esbuild");
  await build({ stdin: { resolveDir: clientDir, loader: "tsx", contents: `
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MobileAppShell} from './src/mobile/workbench';
import {WorldGraphView} from './src/mobile/workbench/screens/world/WorldGraphView';
const book={id:'book',title:'测试小说',directorVersion:'v2',estimatedChapterCount:10,_count:{chapters:1},bookProgress:{writtenChapters:1,targetChapters:10},chapters:[{id:'chapter',order:1,title:'第一章',content:'已保存的正文。'}]};
const task={id:'run',kind:'novel_workflow',title:'章节任务',status:'failed',pendingManualRecovery:true,progress:0.5,sourceRoute:'/lab/director/book',lastError:'需要重试'};
const world={id:'w1',name:'测试世界观',worldType:'修真',version:2,description:'一个星核枯竭的修真王朝',status:'ready',layerStates:'{}',consistencyReport:null};
const binding={recommendedEntryPoints:[],highPressureForces:[],suggestedLocationClusters:[],compatibleConflicts:[],forbiddenCombinations:[]};
const structure={profile:{summary:'王朝崩塌前的世界',identity:'星核枯竭的修真王朝',tone:'暗黑史诗',themes:['复仇'],coreConflict:'星核枯竭引发的争夺'},rules:{summary:'力量来自星核',axioms:[{id:'r1',name:'星核债务',summary:'借力必还',cost:'寿命',boundary:'不可逆',enforcement:''}],taboo:[],sharedConsequences:[]},factions:[],forces:[],locations:[],relations:{forceRelations:[],locationControls:[]},metadata:{schemaVersion:1}};
export function renderGraph() {
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 const payload={worldId:'w1',factionGraph:{nodes:[{id:'f1',label:'天枢宗',type:'faction',summary:'守旧派把持星核'},{id:'f2',label:'星核司',type:'state'}],edges:[{source:'f1',target:'f2',relation:'敌对',tension:'争夺星核'}]},powerTree:[{level:'炼气',description:'最低一阶，借星核余烬'}],geographyMap:{nodes:[{id:'l1',label:'枯星城',directionHint:'center',terrain:'荒漠',risk:'高'}],edges:[]},timeline:[{year:'元年初',event:'星核熄灭'}]};
 return renderToStaticMarkup(<QueryClientProvider client={client}><MemoryRouter><WorldGraphView payload={payload} loading={false}/></MemoryRouter></QueryClientProvider>);
}
export function render(path) {
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
 client.setQueryData(['mobileShelf',1,''],{data:{items:[book],total:1,totalPages:1}});
 client.setQueryData(['mobileNovel','book'],{data:book});
 client.setQueryData(['mobileRecords',undefined],{data:{items:[task]}});
 client.setQueryData(['mobileNotifications'],{data:{items:[{itemType:'task',directorTaskId:'run',novelId:'book',novelTitle:'测试小说',reasonLabel:'暂停提醒',followUpSummary:'请查看本书任务'}]}});
 client.setQueryData(['worlds'],{data:[world]});
 client.setQueryData(['worlds','detail','w1'],{data:{...world,deepeningQA:[],consistencyIssues:[]}});
 client.setQueryData(['worlds','structure','w1'],{data:{worldId:'w1',hasStructuredData:true,structure,bindingSupport:binding}});
 client.setQueryData(['worlds','overview','w1'],{data:{worldId:'w1',summary:'王朝崩塌前的世界',sections:[]}});
 client.setQueryData(['worlds','snapshots','w1'],{data:[]});
 try{return renderToStaticMarkup(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><MobileAppShell/></MemoryRouter></QueryClientProvider>);}
 finally{client.clear();}
}
` }, bundle: true, platform: "node", format: "esm", packages: "external", jsx: "automatic", alias: { "@": path.join(clientDir, "src") }, define: { "import.meta.env": "{}" }, outfile: output });
  ({ render, renderGraph } = await import(pathToFileURL(output).href));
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
  assert.deepEqual(resolveMobileRoute("/worlds"), { kind: "world", worldId: null });
  assert.deepEqual(resolveMobileRoute("/worlds/w1/workspace"), { kind: "world", worldId: "w1" });
  assert.deepEqual(resolveMobileRoute("/worlds/generator"), { kind: "worldCreate" });
  assert.deepEqual(resolveMobileRoute("/outlines"), { kind: "embedded", tab: "shelf" });
});

test("mobile world library opens the handbook without a desktop hand-off", () => {
  const html = render("/worlds");
  assert.match(html, /世界观库/);
  assert.match(html, /测试世界观/);
  assert.match(html, /打开手册/);
  assert.match(html, /href="\/worlds\/w1\/workspace"/);
  assert.doesNotMatch(html, /请在电脑端/);
});

test("mobile world workspace edits the handbook in place", () => {
  const html = render("/worlds/w1/workspace");
  assert.match(html, /世界观手册/);
  assert.match(html, /手册/);
  assert.match(html, /分层/);
  assert.match(html, /一致性/);
  assert.match(html, /图谱/);
  assert.match(html, /世界观印象/);
  assert.match(html, /星核枯竭的修真王朝/);
  assert.match(html, /核心规则/);
  assert.match(html, /主要势力/);
  assert.doesNotMatch(html, /请在电脑端|Advanced fields/);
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

test("mobile world wizard runs the three creation steps without a desktop hand-off", () => {
  const html = render("/worlds/generator");
  assert.match(html, /新建世界观/);
  assert.match(html, /生成步骤/);
  assert.match(html, /题材基础/);
  assert.match(html, /创作方式/);
  assert.match(html, /生成概念卡/);
  assert.doesNotMatch(html, /请在电脑端|Advanced fields/);
});

test("mobile world graph draws the faction web and explains a tapped node", () => {
  const html = renderGraph();
  assert.match(html, /势力关系/);
  assert.match(html, /<svg/);
  assert.match(html, /天枢宗/);
  assert.match(html, /敌对/);
  assert.match(html, /点一个节点/);
});
