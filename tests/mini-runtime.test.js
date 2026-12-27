import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { Store } from "../src/store.js";
import path from "node:path";
function page(name, api, wx = {}) {
  let p;
  const file = path.resolve("miniprogram/pages/" + name + "/index.js"),
    req = createRequire(file);
  vm.runInNewContext(readFileSync(file, "utf8"), {
    Page: (x) => (p = x),
    require: (s) => (s === "../../utils/api" ? api : req(s)),
    wx,
    console,
    setInterval: () => 1,
    clearInterval: () => {},
  });
  p.data = JSON.parse(JSON.stringify(p.data));
  p.setData = function (values) {
    for (const [key, v] of Object.entries(values)) {
      const parts = key.replace(/\[(\d+)\]/g, ".$1").split(".");
      let target = this.data;
      for (const part of parts.slice(0, -1)) target = target[part];
      target[parts.at(-1)] = v;
    }
  };
  return p;
}
test("小程序共享算点内核与算符回填", async () => {
  const { points } = await import("../src/scoring.js");
  const require = createRequire(import.meta.url),
    mini = require("../miniprogram/utils/scoring.js");
  for (const players of [3, 4])
    for (const dealer of [false, true])
      for (const method of ["ron", "tsumo"])
        for (const han of [1, 3, 5, 6, 8, 11, 13]) {
          const q = { fu: 30, han, players, dealer, method };
          assert.deepEqual(mini.points(q), points(q));
        }
  const storage = new Map(),
    wx = {
      setStorageSync: (k, v) => storage.set(k, v),
      getStorageSync: (k) => storage.get(k),
      removeStorageSync: (k) => storage.delete(k),
      switchTab: () => {},
    };
  const fu = page("fu", {}, wx);
  fu.onLoad();
  fu.choose({
    currentTarget: { dataset: { key: "special", value: "chiitoitsu" } },
  });
  assert.equal(fu.data.result.fu, 25);
  fu.use();
  const quick = page("quick", {}, wx);
  quick.onLoad();
  quick.onShow();
  assert.equal(quick.data.quick.fu, 25);
  assert.equal(quick.data.result.ron, 1600);
});
test("小程序记分失败重试同nonce、双响独立符番与实际去重", async () => {
  mkdirSync(".local/test-data", { recursive: true });
  const dir = mkdtempSync(".local/test-data/mini-runtime-"),
    s = new Store(path.join(dir, "db"));
  try {
    const a = s.wechatSession("app", "a");
    let r = s.create(a, { players: 3 });
    r = s.join(s.wechatSession("app", "b"), r.code, 1);
    r = s.join(s.wechatSession("app", "c"), r.code, 2);
    let posted = 0,
      nonces = [],
      failAfterCommit = true;
    const api = {
      nonce: () => "mini-runtime-nonce",
      error: () => {},
      api: async (p, m, input) => {
        if (m !== "POST") return s.get(r.id, a);
        posted++;
        nonces.push(input.nonce);
        const out = s.command(a, r.id, input);
        if (failAfterCommit) {
          failAfterCommit = false;
          throw Error("network lost");
        }
        return out;
      },
    };
    let returned = false;
    const p = page("record", api, { navigateBack: () => (returned = true) });
    p.id = r.id;
    await p.load();
    p.choose({ currentTarget: { dataset: { key: "method", value: "ron" } } });
    p.choose({ currentTarget: { dataset: { key: "loser", value: 0 } } });
    p.selectWinner({ currentTarget: { dataset: { seat: 1 } } });
    p.selectWinner({ currentTarget: { dataset: { seat: 2 } } });
    assert.deepEqual(Array.from(p.data.winners), [1, 2]);
    p.selectWinner({ currentTarget: { dataset: { seat: 0 } } });
    assert.deepEqual(Array.from(p.data.winners), [1, 2]);
    p.stepHan({ currentTarget: { dataset: { seat: 1, step: -1 } } });
    p.stepHan({ currentTarget: { dataset: { seat: 1, step: -1 } } });
    p.stepHan({ currentTarget: { dataset: { seat: 2, step: -1 } } });
    await p.save();
    assert.equal(s.raw(r.id).history.length, 1);
    assert.equal(returned, false);
    await p.save();
    assert.equal(returned, true);
    assert.equal(s.raw(r.id).history.length, 1);
    assert.deepEqual(nonces, ["mini-runtime-nonce", "mini-runtime-nonce"]);
    assert.deepEqual(s.raw(r.id).scores, [32000, 36000, 37000]);
    assert.equal(posted, 2);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("扫码scene解析与每个原生页面可加载", () => {
  const require = createRequire(import.meta.url),
    { parseInvite } = require("../miniprogram/utils/invite.js"),
    code = "a".repeat(32);
  for (const input of [
    code,
    "pages/room/index?scene=" + code,
    "https://score.test/riichi/?join=" + code,
    encodeURIComponent(code),
  ])
    assert.equal(parseInvite(input), code);
  assert.equal(parseInvite("garbage"), "");
  for (const name of ["quick", "fu", "room", "record", "me", "profile", "yaku"])
    assert.ok(page(name, {}).data);
  const config = JSON.parse(readFileSync("miniprogram/app.json"));
  assert.equal(config.pages.length, 7);
});

test("小程序交叉格点击、禁用组合、限界档位与算符回填清除役满", () => {
  const wx = {
    getStorageSync: () => ({ fu: 40, method: "ron" }),
    removeStorageSync: () => {},
  };
  const p = page("quick", {}, wx);
  p.onLoad();
  const tap = (fu, han, yakuman = 0) =>
    p.selectCell({ currentTarget: { dataset: { fu, han, yakuman } } });
  tap(40, 3);
  assert.equal(p.data.result.ron, 5200);
  assert.equal(p.data.rows.find((r) => r.fu === 40).cells[2].selected, true);
  tap(20, 1);
  assert.equal(p.data.quick.fu, 40);
  tap(30, 6);
  assert.equal(p.data.result.ron, 12000);
  assert.equal(p.data.limits[1].selected, true);
  tap(30, 13, 2);
  assert.equal(p.data.result.ron, 64000);
  p.onShow();
  assert.equal(p.data.quick.yakuman, 0);
  assert.equal(p.data.quick.fu, 40);
  p.choose({ currentTarget: { dataset: { key: "dealer", value: true } } });
  p.choose({ currentTarget: { dataset: { key: "method", value: "tsumo" } } });
  tap(40, 3);
  assert.equal(p.data.result.child, 2600);
  assert.equal(p.data.result.payment, "每家支付 2,600 点");
});

test("小程序从20符自摸切到荣和时回到合法30符", () => {
  const p = page("quick", {});
  p.onLoad();
  p.choose({ currentTarget: { dataset: { key: "method", value: "tsumo" } } });
  p.selectCell({ currentTarget: { dataset: { fu: 20, han: 2, yakuman: 0 } } });
  assert.equal(p.data.quick.fu, 20);
  p.choose({ currentTarget: { dataset: { key: "method", value: "ron" } } });
  assert.equal(p.data.quick.fu, 30);
  assert.equal(p.data.result.ron, 2000);
});

test("小程序本场加减边界和记分支付明细", async () => {
  const quick = page("quick", {});
  quick.onLoad();
  const step = (n) => quick.honba({ currentTarget: { dataset: { step: n } } });
  step(-1);
  assert.equal(quick.data.quick.honba, 0);
  step(1);
  assert.equal(quick.data.result.ron, 1300);
  quick.data.quick.honba = 100;
  step(1);
  assert.equal(quick.data.quick.honba, 100);
  const r = {
    id: "test",
    isOwner: true,
    version: 0,
    rules: { players: 4, start: 25000, kiriage: false, kazoe: true },
    scores: [25000, 25000, 25000, 25000],
    members: [0, 1, 2, 3].map((i) => ({ name: "玩家" + i })),
    dealer: 0,
    hand: 0,
    honba: 2,
    pot: 0,
    history: [],
  };
  const record = page("record", { api: async () => r });
  record.id = "test";
  await record.load();
  record.selectWinner({currentTarget:{dataset:{seat:0}}});
  record.choose({currentTarget:{dataset:{key:"method",value:"tsumo"}}});
  assert.equal(record.data.status.honba, 2);
  assert.equal(record.data.status.repeats, 0);
  assert.equal(record.data.details.rows[1].base, 2000);
  assert.equal(record.data.details.rows[1].bonus, 200);
  assert.equal(record.data.details.rows[1].total, 2200);
  assert.equal(record.data.details.next.honba, 3);
});

test("小程序记分番数加减、符数点选、下限与弱网nonce更新", async () => {
  const r = {
    id: "test",
    isOwner: true,
    version: 0,
    rules: { players: 4, start: 25000, kiriage: false, kazoe: true },
    scores: [25000, 25000, 25000, 25000],
    members: [0, 1, 2, 3].map((i) => ({ name: "玩家" + i })),
    dealer: 0,
    hand: 0,
    honba: 1,
    pot: 0,
    history: [],
  };
  const p = page("record", { api: async () => r });
  p.id = "test";
  await p.load();
  assert.equal(p.data.preview,null);
  p.selectWinner({currentTarget:{dataset:{seat:0}}});
  p.choose({currentTarget:{dataset:{key:"method",value:"tsumo"}}});
  const step = (n) =>
    p.stepHan({ currentTarget: { dataset: { seat: 0, step: n } } });
  const fu = (index) =>
    p.chooseFu({ currentTarget: { dataset: { seat: 0, index } } });
  step(1);
  fu(3);
  assert.equal(p.data.winForms[0].han, 4);
  assert.equal(p.event().winners[0].fu, 40);
  assert.equal(p.data.details.rows[1].total, 4100);
  step(-1);
  step(-1);
  fu(0);
  assert.equal(p.event().winners[0].fu, 20);
  p.nonce = "old";
  step(-1);
  assert.equal(p.data.winForms[0].han, 1);
  assert.equal(p.event().winners[0].fu, 30);
  assert.equal(p.nonce, null);
  step(-1);
  assert.equal(p.data.winForms[0].han, 1);
  fu(0);
  assert.equal(p.event().winners[0].fu, 30);
  p.data.winForms[0].han = 100;
  step(1);
  assert.equal(p.data.winForms[0].han, 100);
});

test("荣和点选、切换放铳者与单人自摸保留独立符番", async () => {
  const r = {
    id: "test",
    version: 1,
    isOwner: true,
    rules: { players: 4, start: 25000, kiriage: false, kazoe: true },
    scores: [25000, 25000, 25000, 25000],
    members: [0, 1, 2, 3].map((i) => ({ id: "p" + i, name: "玩家" + i })),
    dealer: 0,
    hand: 0,
    honba: 0,
    pot: 0,
    history: [],
  };
  const p = page("record", { api: async () => r });
  p.id = r.id;
  await p.load();
  p.choose({ currentTarget: { dataset: { key: "method", value: "ron" } } });
  p.choose({ currentTarget: { dataset: { key: "loser", value: 0 } } });
  p.selectWinner({ currentTarget: { dataset: { seat: 1 } } });
  p.stepHan({ currentTarget: { dataset: { seat: 1, step: 1 } } });
  p.selectWinner({ currentTarget: { dataset: { seat: 2 } } });
  p.selectWinner({ currentTarget: { dataset: { seat: 3 } } });
  assert.equal(p.data.winners.length, 2);
  p.selectWinner({ currentTarget: { dataset: { seat: 1 } } });
  p.selectWinner({ currentTarget: { dataset: { seat: 1 } } });
  assert.equal(p.data.winForms[1].han, 4);
  p.selectLoser({currentTarget:{dataset:{seat:1}}});
  assert.deepEqual(Array.from(p.data.winners), [2,1]);
  assert.equal(p.data.loser,0);
  p.choose({currentTarget:{dataset:{key:"method",value:"tsumo"}}});
  assert.equal(p.data.method,"ron");
  p.selectWinner({currentTarget:{dataset:{seat:1}}});
  p.selectWinner({currentTarget:{dataset:{seat:2}}});
  p.selectWinner({currentTarget:{dataset:{seat:3}}});
  p.choose({currentTarget:{dataset:{key:"method",value:"tsumo"}}});
  assert.deepEqual(Array.from(p.data.winners), [3]);
  assert.ok(p.data.preview);
});

test("小程序我的历史列表能进入已结束牌桌", async()=>{
 const storage=new Map();let switched='';
 const p=page('me',{avatar:x=>x,error:e=>{throw e},api:async url=>url==='/api/profile'?{name:'历史用户',avatar:''}:url==='/api/rooms?review=1'?[{id:'history-room',players:3,finished:true,names:['甲','乙','丙'],net:1200,hands:4}]:{peers:[]}},
 {setStorageSync:(k,v)=>storage.set(k,v),switchTab:o=>{switched=o.url}});
 p.onLoad();await p.load();assert.equal(p.data.games[0].namesText,'甲 / 乙 / 丙');
 p.openHistory({currentTarget:{dataset:{id:'history-room'}}});
 assert.equal(storage.get('roomId'),'history-room');assert.equal(switched,'/pages/room/index');
});

test('小程序座位排序保留版本并重设起庄；立直整块点选',async()=>{
 const p=page('room',{});p.data.room={version:9,members:[{name:'甲'},{name:'乙'},{name:'丙'}]};
 p.sortSeats();p.sortUp({currentTarget:{dataset:{index:2}}});
 let sent;p.command=async(action,fields)=>{sent={action,...fields};};p.saveOrder();await Promise.resolve();
 assert.equal(sent.action,'reorder');assert.equal(sent.version,9);assert.deepEqual(Array.from(sent.order),[0,2,1]);
 const q=page('record',{});q.data.names=['甲','乙','丙'];q.refresh=()=>{};
 q.toggleRiichi({currentTarget:{dataset:{seat:1}}});assert.deepEqual(Array.from(q.data.riichi),[1]);assert.equal(q.data.riichiFlags[1],true);
 q.toggleRiichi({currentTarget:{dataset:{seat:1}}});assert.equal(q.data.riichi.length,0);assert.equal(q.data.riichiFlags[1],false);
});

test('小程序把手拖动实时让位、取消恢复、续桌清除旧二维码',async()=>{
 let scroll=false;const p=page('room',{}, {createSelectorQuery:()=>({in(){return this},selectAll(){return this},boundingClientRect(cb){cb([0,1,2].map(i=>({top:100+i*80,bottom:170+i*80})));return this},exec(){}}),pageScrollTo:()=>{scroll=true}});
 p.data.room={version:2,members:[{name:'甲'},{name:'乙'},{name:'丙'}]};p.sortSeats();
 const start=()=>p.dragStart({currentTarget:{dataset:{index:0}},touches:[{identifier:4,clientY:125}]});
 const move=()=>p.dragMove({touches:[{identifier:4,clientY:208}]});start();move();
 assert.equal(p.data.dragging,0);assert.equal(p.data.seatOrder[0].offset,83);assert.equal(p.data.seatOrder[1].offset,-80);
 p.dragCancel();assert.deepEqual(Array.from(p.data.seatOrder,m=>m.name),['甲','乙','丙']);assert.equal(p.data.seatOrder[0].offset,0);
 start();move();p.dragEnd();assert.deepEqual(Array.from(p.data.seatOrder,m=>m.name),['乙','甲','丙']);assert.equal(p.data.dragging,-1);
 let action;p.command=async x=>{action=x};p.data.qr='old';await p.rematch();assert.equal(action,'rematch');assert.equal(p.data.qr,'');assert.equal(scroll,true);
});

test('小程序自动追踪续桌，历史留在旧桌，回主页后旧请求不覆盖',async()=>{
 const store=new Store(':memory:');try{
 const a=store.session('小程序跟桌甲'),b=store.session('小程序跟桌乙');let old=store.create(a,{players:3});old=store.join(b,old.code);
 old=store.command(a,old.id,{action:'finish',version:old.version,nonce:crypto.randomUUID()});const next=store.command(a,old.id,{action:'rematch',version:old.version,nonce:crypto.randomUUID()});
 const storage=new Map([['roomId',old.id]]);let requested,resolve;
 const p=page('room',{avatar:x=>x,error:e=>{throw e},api:async url=>{requested=url;return url.includes('follow=1')?store.current(old.id,b):store.get(old.id,b)}},{getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k)});
 p.data.room=store.get(old.id,b);await p.refresh();assert.equal(p.data.room.id,next.id);assert.equal(storage.get('roomId'),next.id);
 await p.openRoom(old.id,false);assert.equal(storage.get('roomMode'),'history');await p.refresh();assert.equal(p.data.room.id,old.id);assert.ok(!requested.includes('follow'));
 p.data.room=store.get(old.id,b);storage.set('roomMode','live');
 const q=page('room',{api:()=>new Promise(r=>{resolve=r}),avatar:x=>x},{getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k)});
 q.data.room=store.get(old.id,b);const pending=q.refresh();q.load=()=>{};q.another();resolve(store.get(next.id,b));await pending;assert.equal(q.data.room,null);assert.equal(storage.has('roomId'),false);
 }finally{store.close();}
});

test('小程序听牌与刻杠全部点选，多选取消及跨年月按钮',()=>{
 const r=page('record',{});r.data.names=['甲','乙','丙'];r.refresh=()=>{};
 for(const seat of [0,2,0])r.toggleTenpai({currentTarget:{dataset:{seat}}});
 assert.deepEqual(Array.from(r.data.tenpai),[2]);assert.equal(r.data.tenpaiFlags[0],false);
 const f=page('fu',{});f.onLoad();f.add();f.type({currentTarget:{dataset:{index:0,type:3}}});f.terminal({currentTarget:{dataset:{index:0,value:true}}});
 assert.equal(f.data.form.melds[0].type,'closedKan');assert.equal(f.data.form.melds[0].terminal,true);assert.equal(f.data.result.fu,60);
 const m=page('me',{});m.load=()=>{};m.data.month='2026-01';m.month({currentTarget:{dataset:{step:-1}}});assert.equal(m.data.month,'2025-12');m.month({currentTarget:{dataset:{step:1}}});assert.equal(m.data.month,'2026-01');
});

test("战绩页单源加载丢弃旧响应，筛选、多维切换与加载更多不重复请求", async () => {
  let release, calls = 0;
  const earlier = new Promise((r) => {
    release = r;
  });
  const games = Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    updatedAt: "2026-11-02T12:00:00Z",
    players: 3,
    rounds: 2,
    mySeat: 0,
    net: i * 100,
    hands: 1,
    names: ["甲", "乙", "丙"],
  }));
  const p = page("me", {
    error: (e) => {
      throw e;
    },
    api: async () => {
      calls++;
      return calls === 1 ? earlier : games;
    },
  });
  p.data.month = "2026-11";
  const old = p.load();
  await p.load();
  release([{ id: "stale", updatedAt: "2026-10-01T00:00:00Z", players: 4, net: -300, hands: 1, names: ["旧"] }]);
  await old;
  assert.equal(p.data.games.length, 16);
  assert.equal(p.data.sortedPeers.length, 2);
  p.more();
  assert.equal(p.data.games.length, 21);
  p.switchAnalysisTab({ currentTarget: { dataset: { tab: "peers" } } });
  assert.equal(p.data.analysisTab, "peers");
  p.filterPeer({ currentTarget: { dataset: { name: "乙" } } });
  assert.equal(p.data.query, "乙");
  assert.equal(p.data.analysisTab, "trend");
  p.search({ detail: { value: "不匹配" } });
  assert.equal(p.data.count, 0);
  p.filter({ currentTarget: { dataset: { key: "clear" } } });
  assert.equal(p.data.count, 21);
  assert.equal(calls, 2);
});

test("原生记分切换诈胡清除其他结算影响，预览与提交一致", async () => {
  const r={id:"table",version:3,hand:2,honba:1,dealer:2,pot:1,
    members:["甲","乙","丙"].map(name=>({name})),scores:[34000,35000,35000],rules:{players:3,start:35000,rounds:1}};
  let sent;
  const p=page("record",{api:async(url,method,body)=>{if(body)sent=body;return r},nonce:()=> "check-chombo"}, {navigateBack(){}});
  p.id=r.id;await p.load();
  const choose=(key,value)=>p.choose({currentTarget:{dataset:{key,value}}});
  p.toggleRiichi({currentTarget:{dataset:{seat:0}}});
  choose("kind","draw");
  assert.match(p.data.error,/立直者/);assert.equal(p.data.preview,null);
  choose("kind","chombo");assert.equal(p.data.preview,null);
  choose("offender",0);
  assert.deepEqual(Array.from(p.data.preview,x=>x.value),[-6000,2000,4000]);
  assert.equal(p.data.details.next.label,"原局重打");
  await p.save();
  assert.deepEqual({...sent.event},{kind:"chombo",offender:0});
});
test("小程序我的资料页直接切换五套主题、同步导航栏配色与其他页面，战绩页不含主题控件", () => {
  const storage = new Map();
  let navBar = null;
  const wx = {
    setStorageSync: (key, value) => storage.set(key, value),
    getStorageSync: (key) => storage.get(key),
    setNavigationBarColor: (opts) => (navBar = opts),
  };
  const profile = page("profile", {}, wx);
  const me = page("me", {}, wx);
  me.load = () => {};
  const cached = page("fu", {}, wx);
  const choose = (theme) =>
    profile.chooseTheme({ currentTarget: { dataset: { theme } } });
  assert.equal(cached.data.theme, "ink");
  assert.equal(profile.data.themes.length, 5);
  assert.equal(me.data.themes, undefined);
  me.search({ detail: { value: "保留筛选" } });
  for (const [id, frontColor] of [
    ["gemini", "#000000"],
    ["claude", "#000000"],
    ["linear", "#ffffff"],
    ["supabase", "#ffffff"],
  ]) {
    choose(id);
    assert.equal(profile.data.theme, id);
    me.onShow();
    assert.equal(me.data.theme, id);
    assert.equal(me.data.query, "保留筛选");
    assert.equal(navBar.frontColor, frontColor);
    cached.onShow();
    assert.equal(cached.data.theme, id);
    assert.equal(page("quick", {}, wx).data.theme, id);
  }
  choose("other");
  assert.equal(profile.data.theme, "supabase");
  choose("ink");
  cached.onShow();
  assert.equal(cached.data.theme, "ink");
  assert.equal(navBar.frontColor, "#000000");
  assert.equal(page("profile", {}, wx).data.theme, "ink");
});

test("小程序换座支持两点互换、下移、重置，空操作保留庄家，失败保留草稿", async () => {
  const p = page("room", {});
  p.data.room = {
    id: "draft",
    version: 9,
    dealerSelected: true,
    members: ["甲", "乙", "丙", "丁"].map((name) => ({ name })),
  };
  const tap = (index) => ({ currentTarget: { dataset: { index } } });
  const names = () => Array.from(p.data.seatOrder, (s) => s.name).join("");
  const sent = [];
  p.command = async (action, fields) => {
    sent.push({ action, ...fields });
  };
  p.sortSeats();
  p.swapSeat(tap(0));
  await p.saveOrder();
  assert.equal(p.data.sorting, true);
  p.swapSeat(tap(3));
  assert.equal(names(), "丁乙丙甲");
  p.resetSeats();
  p.sortDown(tap(1));
  assert.equal(names(), "甲丙乙丁");
  p.sortUp(tap(2));
  await p.saveOrder();
  assert.equal(sent.length, 0);
  assert.equal(p.data.sorting, false);
  assert.equal(p.data.room.dealerSelected, true);
  p.sortSeats();
  p.swapSeat(tap(2));
  p.swapSeat(tap(1));
  await p.saveOrder();
  assert.deepEqual(Array.from(sent[0].order), [0, 2, 1, 3]);
  assert.equal(sent[0].version, 9);
  assert.equal(p.data.sorting, true);
  p.command = async () => ({
    ...p.data.room,
    version: 10,
    dealerSelected: false,
  });
  await p.saveOrder();
  assert.equal(p.data.sorting, false);
  assert.equal(p.data.choosingDealer, true);
});
test("小程序迟到的尺寸回调不影响下一次拖动，手势中断不改座次", () => {
  const callbacks = [];
  const p = page(
    "room",
    {},
    {
      createSelectorQuery: () => ({
        in() {
          return this;
        },
        selectAll() {
          return this;
        },
        boundingClientRect(cb) {
          callbacks.push(cb);
          return this;
        },
        exec() {},
      }),
    },
  );
  p.data.room = { version: 1, members: [{ name: "甲" }, null, { name: "丙" }] };
  p.sortSeats();
  const start = (index) =>
    p.dragStart({
      currentTarget: { dataset: { index } },
      touches: [{ identifier: 6, clientY: 120 }],
    });
  start(0);
  p.dragCancel();
  start(2);
  p.dragMove({ touches: [{ identifier: 6, clientY: -50 }] });
  callbacks[0]([]);
  assert.equal(p.data.dragging, 2);
  callbacks[1]([0, 1, 2].map((i) => ({ top: 80 * i, bottom: 80 * i + 70 })));
  assert.equal(p.data.seatOrder[2].offset, -160);
  p.dragMove({ touches: [{ identifier: 7, clientY: 90 }] });
  assert.equal(p.data.dragging, -1);
  assert.deepEqual(
    Array.from(p.data.seatOrder, (m) => m.seat),
    [0, 1, 2],
  );
  start(0);
  p.dragEnd({ changedTouches: [{ identifier: 6, clientY: 295 }] });
  callbacks[2]([0, 1, 2].map((i) => ({ top: 80 * i, bottom: 80 * i + 70 })));
  assert.deepEqual(
    Array.from(p.data.seatOrder, (m) => m.seat),
    [1, 2, 0],
  );
});
test("小程序操作确认后若牌桌版本变化，不撤回或删除新记录", () => {
  let dialog;
  const messages = [],
    actions = [];
  const p = page(
    "room",
    { error: (e) => messages.push(e.message) },
    { showModal: (o) => (dialog = o) },
  );
  p.command = (action) => actions.push(action);
  p.data.room = { id: "table", version: 3, history: [{ kind: "finish" }] };
  for (const ask of ["deleteRoom", "undo", "finish"]) {
    p[ask]();
    p.data.room.version++;
    dialog.success({ confirm: true });
  }
  assert.equal(actions.length, 0);
  assert.equal(messages.length, 3);
  p.undo();
  dialog.success({ confirm: true });
  assert.deepEqual(actions, ["undo"]);
});
test("小程序记分冲突不能把旧表单提交到下一局，算符支持重置", async () => {
  let posts = 0;
  const p = page("record", {
    nonce: () => "sample",
    api: async () => {
      posts++;
      throw Object.assign(Error("牌桌已更新"), { status: 409 });
    },
  });
  p.data.room = { version: 7 };
  p.data.preview = [];
  p.data.kind = "abort";
  await p.save();
  assert.match(p.data.blocked, /核对/);
  await p.save();
  assert.equal(posts, 1);
  const fu = page("fu", {});
  fu.add();
  fu.resetFu();
  assert.equal(fu.data.result.fu, 30);
  assert.equal(fu.data.form.melds.length, 0);
  assert.equal(fu.data.form.closed, true);
});

test("小程序离开原桌后不展示迟到的入桌码", () => {
  let pending;
  const p = page(
    "room",
    {},
    {
      request: (o) => (pending = o),
      getStorageSync: () => undefined,
    },
  );
  p.data.room = { id: "one" };
  p.share();
  p.data.room = { id: "two" };
  pending.success({ statusCode: 200 });
  assert.equal(p.data.qrLoading, false);
  assert.equal(p.data.qr, "");
});

test("小程序逐局走势定位本人放铳，筛选和收起均保留净点", async()=>{
  const storage = new Map();
  const p=page("me", {api:async url=>url.startsWith("/api/rooms")?[{
    id:"g",players:3,hands:2,net:1000,mySeat:1,names:["甲","乙","丙"],
    updatedAt:"2026-12-02T01:00:00Z",events:[
      {hand:0,role:"ron",delta:3000,from:0,winners:[1],at:"2026-12-02T00:55:00Z"},
      {hand:1,role:"loss",delta:-2000,from:1,winners:[2],at:"2026-12-02T01:00:00Z"}]
  }]:{peers:[]},error:e=>{throw e}}, {setStorageSync:(k,v)=>storage.set(k,v),switchTab:()=>{}});
  p.data.month="2026-12";
  await p.load();
  const filter=(key,value)=>p.filter({currentTarget:{dataset:{key,value}}});
  filter("view","hand");filter("focus","loss");
  assert.equal(p.data.plays.length,1);
  assert.equal(p.data.plays[0].title,"放铳");
  assert.equal(p.data.point.total,"+1,000");
  p.toggleChart();
  assert.equal(p.data.report.total,"+1,000");
  p.openHistory({currentTarget:{dataset:p.data.plays[0]}});
  assert.equal(storage.get("reviewHand").index,1);
});
