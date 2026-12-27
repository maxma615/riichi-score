import { seatDraft, editSeat, seatDrag } from "./seat-order.js";
import {
  scorePath,
  reviewModel,
  gameRows,
  groupResult,
  handRows,
  localStamp,
  signed,
} from "./score-history.js";
import { mountAccountName } from "./account-name.js";
import { matchInfo, roundStatus, settlementView } from "./settlement-view.js";
import { searchYaku } from "./yaku.js";
import { lookup } from "./lookup.js";
import { calculateFu } from "./fu.js";
import { abortOptions, targetPoints, points, FU } from "./scoring.js";
import {
  heroTableSvg,
  tableModeSvg,
  roundModeSvg,
  riichiStickSvg,
  honbaStickSvg,
  outcomeIconSvg,
  metricIconSvg,
  meldDiagramSvg,
  waitDiagramSvg,
  pairDiagramSvg,
  rankDonutSvg,
  themePreviewSvg,
} from "./visuals.js";
const base = document.querySelector("meta[name=app-base]").content;
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let followRoom = localStorage.getItem("riichi-room-mode") !== "history";
let entryOptions = { players: 4, rounds: 2, kiriage: false, kazoe: true };
let ronWinners = new Set();
let recordLoser = -1;
let offender = -1;
let recordKind = "win",
  recordDraft;
let quick = {
    fu: 30,
    han: 1,
    method: "ron",
    dealer: false,
    players: 4,
    honba: 0,
    yakuman: 0,
  },
  room = null,
  user = null,
  busy = false,
  past = [];
const notice = (s) => {
  $("#notice").textContent = s;
};
async function api(url, body) {
  const r = await fetch(base + url, {
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
    credentials: "same-origin",
  });
  const data = await r.json();
  if (!r.ok) {
    const error = new Error(data.error ?? "请求失败");
    error.status = r.status;
    throw error;
  }
  return data;
}
async function task(fn) {
  if (busy) return;
  busy = true;
  document
    .querySelectorAll("[data-submit]")
    .forEach((b) => (b.disabled = true));
  try {
    notice("");
    await fn();
  } catch (e) {
    notice(e.message);
    const error = $("#modal-error");
    if (error) {
      error.textContent = e.message;
      if ($("#modal").open) error.scrollIntoView({ block: "nearest" });
      if (e.status === 409) {
        $("#modal").dataset.stale = "true";
        const button = document.createElement("button");
        button.textContent = "关闭并刷新牌桌";
        button.onclick = () =>
          task(async () => {
            $("#modal").close();
            if (room) remember(await api("/api/rooms/" + room.id));
          });
        error.append(document.createElement("br"), button);
        button.focus();
      }
    }
  } finally {
    busy = false;
    document
      .querySelectorAll("[data-submit]")
      .forEach(
        (b) => (b.disabled = b.closest("dialog")?.dataset.stale === "true"),
      );
  }
}
const railToggle = $("#rail-toggle");
railToggle.onclick = () => {
  const expanded = document.body.classList.toggle("rail-open");
  railToggle.setAttribute("aria-expanded", String(expanded));
  railToggle.setAttribute("aria-label", expanded ? "收起导航" : "展开导航");
};

let activeTab = "room";
let previousTab = "room";
function tab(name) {
  if (name !== "profile") previousTab = name;
  activeTab = name;
  for (const key of ["quick", "room", "fu", "me", "profile"]) {
    const sec = $("#" + key);
    if (sec) sec.hidden = key !== name;
    const button = $("#" + key + "-tab");
    if (button) {
      button.classList.toggle("active", key === name);
      if (key === name) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }
  const acct = $("#account");
  if (acct) {
    acct.classList.toggle("active", name === "profile");
    if (name === "profile") acct.setAttribute("aria-current", "page");
    else acct.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}
$("#quick-tab").onclick = () => tab("quick");
$("#room-tab").onclick = () => {
  tab("room");
  renderRoom();
};
function chips(key, items) {
  return `<div class="choice-row">${items.map(([value, label]) => `<button data-key="${key}" data-value="${value}" class="${quick[key] === value ? "selected" : ""}" aria-pressed="${quick[key] === value}">${label}</button>`).join("")}</div>`;
}
function result(p, options) {
  return `${p.label ? `<p>${p.label}</p>` : ""}<strong>${p.total.toLocaleString()}<small> 点</small></strong><p>${options.method === "ron" ? `放铳者支付 ${p.ron.toLocaleString()} 点` : options.dealer ? `每家支付 ${p.child.toLocaleString()} 点` : `庄家 ${p.parent.toLocaleString()} 点 · 闲家 ${p.child.toLocaleString()} 点`}</p>`;
}
// Preserve keyboard position when rebuilding a choice group.
function redrawChoice(button, render) {
  const focused = document.activeElement === button;
  const selector = button.id
    ? "#" + button.id
    : [...button.attributes]
        .filter(
          (a) => a.name.startsWith("data-") && a.name !== "data-entry-value",
        )
        .map((a) => "[" + a.name + '="' + CSS.escape(a.value) + '"]')
        .join("");
  const parent = button.closest("section");
  render();
  if (focused && selector && parent) {
    const options = [...parent.querySelectorAll(selector)];
    (options.length === 1
      ? options[0]
      : options.find((b) => b.getAttribute("aria-pressed") === "true")
    )?.focus({ preventScroll: true });
  }
}
function renderQuick() {
  const view = lookup(quick);
  const amount = (c) =>
    `<span class="cell-main">${c.main}</span>${c.sub ? `<span class="cell-sub">${c.sub}</span>` : ""}`;
  const cellButton = (c) =>
    `<button class="point-cell ${c.selected ? "chosen" : ""}" data-fu="${c.fu}" data-han="${c.han}" data-yakuman="${c.yakuman}" ${c.valid ? "" : "disabled"} aria-pressed="${c.selected}" aria-label="${c.yakuman ? c.title : `${c.han}番${c.fu}符`} ${c.main}${c.sub ? " / " + c.sub : ""}">${amount(c)}</button>`;
  $("#quick").innerHTML =
    `<div class="card lookup-card"><div class="lookup-heading"><h2>符番速查</h2><button id="open-yaku" type="button">查役种</button></div>
    <div class="quick-context"><div><span class="context-label">桌型</span>${chips(
      "players",
      [
        [4, `${tableModeSvg(4)}<span>四人</span>`],
        [3, `${tableModeSvg(3)}<span>三人</span>`],
      ],
    )}</div><div><span class="context-label">本场 ${honbaStickSvg()}</span><div class="counter" aria-label="调整本场"><button id="honba-minus" aria-label="减少一本场" ${quick.honba === 0 ? "disabled" : ""}>−</button><strong>${quick.honba} 本场</strong><button id="honba-plus" aria-label="增加一本场" ${quick.honba === 100 ? "disabled" : ""}>＋</button></div></div></div>
    <div class="lookup-switches">${chips("dealer", [
      [false, "闲家"],
      [true, "庄家"],
    ])}${chips("method", [
      ["ron", `${outcomeIconSvg("ron")}<span>荣和</span>`],
      ["tsumo", `${outcomeIconSvg("tsumo")}<span>自摸</span>`],
    ])}</div>
    <div class="result lookup-result" aria-live="polite">${view.result ? `<div class="selection-label">${quick.dealer ? "庄家" : "闲家"} · ${view.result.selection}</div><strong>${view.result.totalText}<small> 点</small></strong><p>${view.result.payment}</p>` : `<p>${esc(view.error)}</p>`}</div>
    <div class="table-caption"><span>${view.legend}</span><span>${quick.players}人 · ${quick.honba}本场</span></div>
    <table class="point-matrix"><thead><tr><th>符 / 番</th>${view.columns.map((c) => `<th class="${c.selected ? "axis-selected" : ""}">${c.han}番</th>`).join("")}</tr></thead><tbody>${view.rows.map((row) => `<tr><th class="${row.selected ? "axis-selected" : ""}">${row.fu}符</th>${row.cells.map((c) => `<td class="${!quick.yakuman && quick.han <= 4 && (quick.fu === c.fu || quick.han === c.han) ? "axis-tint" : ""}">${cellButton(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <h3 class="limit-heading">5番及以上 · 满贯与役满</h3><table class="limit-matrix"><tbody>${view.limits.map((c) => `<tr class="${c.selected ? "limit-selected" : ""}"><th>${c.title}</th><td>${c.label}</td><td>${cellButton(c)}</td></tr>`).join("")}</tbody></table>
    <details class="lookup-more" ${quick.yakuman ? "open" : ""}><summary>多倍役满</summary><table class="limit-matrix"><tbody>${view.yakumans.map((c) => `<tr class="${c.selected ? "limit-selected" : ""}"><th>${c.title}</th><td>${cellButton(c)}</td></tr>`).join("")}</tbody></table></details>
</div>`;
  $("#quick")
    .querySelectorAll("[data-key]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          const { key, value } = b.dataset;
          quick[key] =
            key === "players"
              ? Number(value)
              : key === "dealer"
                ? value === "true"
                : value;
          if (key === "method" && !lookup(quick).result) quick.fu = 30;
          redrawChoice(b, renderQuick);
        }),
    );
  $("#quick")
    .querySelectorAll("[data-han]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          quick.fu = Number(b.dataset.fu);
          quick.han = Number(b.dataset.han);
          quick.yakuman = Number(b.dataset.yakuman);
          redrawChoice(b, renderQuick);
        }),
    );
  $("#open-yaku").onclick = renderYaku;
  for (const [id, step] of [
    ["honba-minus", -1],
    ["honba-plus", 1],
  ])
    $("#" + id).onclick = () => {
      quick.honba = Math.max(0, Math.min(100, quick.honba + step));
      redrawChoice($("#" + id), renderQuick);
    };
}
function renderYaku() {
  $("#quick").innerHTML =
    `<div class="card"><div class="lookup-heading"><h2>役种查番</h2><button id="back-points">查点数</button></div><label>搜索役名或条件<input id="yaku-query" type="search" placeholder="例如：门清、三色、字牌"></label><div class="choice-row" id="yaku-groups">${["全部", "1番", "2番", "3番", "6番", "役满"].map((g) => `<button data-group="${g}" aria-pressed="${g === "全部"}" class="${g === "全部" ? "selected" : ""}">${g}</button>`).join("")}</div><div id="yaku-list"></div><p class="muted">宝牌、赤宝牌、里宝牌、拔北宝牌各加1番，和牌须另有役。</p></div>`;
  let group = "全部";
  const refresh = () => {
    const items = searchYaku($("#yaku-query").value, group);
    $("#yaku-list").innerHTML =
      items
        .map(
          (y) =>
            `<article class="yaku-item"><div><h3>${esc(y.name)}</h3><span>门清 ${esc(y.closedLabel)} · ${y.open === null ? esc(y.openLabel) : `副露 ${esc(y.openLabel)}`}</span></div><p>${esc(y.description)}</p></article>`,
        )
        .join("") || "<p>没有找到，换个关键词试试。</p>";
    document.querySelectorAll("[data-group]").forEach((b) => {
      b.classList.toggle("selected", b.dataset.group === group);
      b.setAttribute("aria-pressed", String(b.dataset.group === group));
    });
  };
  $("#yaku-query").oninput = refresh;
  document.querySelectorAll("[data-group]").forEach(
    (b) =>
      (b.onclick = () => {
        group = b.dataset.group;
        refresh();
      }),
  );
  $("#back-points").onclick = renderQuick;
  refresh();
  window.scrollTo(0, 0);
}
const roundLabel = (hand, n) =>
  `${["东", "南", "西", "北"][Math.floor(hand / n) % 4]}${(hand % n) + 1}局${hand >= n * 4 ? `（第${Math.floor(hand / (n * 4)) + 1}场）` : ""}`;
function windTile(wind) {
  return `<span class="wind-tile${wind === "東" ? " east" : ""}">${wind}</span>`;
}
const seatName = (s) => room?.members[s]?.name ?? `座位 ${s + 1}`;
function modal(html) {
  delete $("#modal").dataset.stale;
  $("#modal-content").innerHTML =
    `<div class="modal-head"><h2 id="modal-title">${html.title}</h2><button id="close-modal" aria-label="关闭">×</button></div>${html.body}<p id="modal-error" role="alert"></p>`;
  $("#close-modal").onclick = () => $("#modal").close();
  if (!$("#modal").open) $("#modal").showModal();
  else $("#close-modal").focus();
  $("#modal").scrollTop = 0;
}
function remember(r, follow = followRoom) {
  followRoom = follow;
  localStorage.setItem("riichi-room-mode", follow ? "live" : "history");
  room = r;
  localStorage.setItem("riichi-room", r.id);
  renderRoom();
}
function renderRoom() {
  $("#account .nickname").textContent = user?.name || "";
  $("#room").classList.toggle("home", !room);
  if (!room) {
    const join = new URLSearchParams(location.search).get("join");
    const nameDraft = $("#entry #name")?.value ?? user?.name ?? "";
    const choices = (key, values) =>
      `<div class="choice-row entry-choices">${values.map(([value, label]) => `<button type="button" data-entry-key="${key}" data-entry-value="${value}" class="${entryOptions[key] === value ? "selected" : ""}" aria-pressed="${entryOptions[key] === value}">${label}</button>`).join("")}</div>`;
    $("#room").innerHTML = `<div class="welcome">
        <div class="welcome-copy">
          <h1>${join ? "加入牌桌" : "日麻记分"}<span class="seal" aria-hidden="true">立直</span></h1>
          ${join ? "" : `<div class="winds" aria-label="${entryOptions.players}人桌座风">${Array.from("東南西北").slice(0, entryOptions.players).map(windTile).join("")}</div>`}
        </div>
        ${join ? "" : heroTableSvg(entryOptions.players, entryOptions.rounds)}
      </div>
      <div class="card setup"><form id="entry"><label ${user && !join ? "hidden" : ""}>我的昵称<input id="name" placeholder="输入你的昵称" autocomplete="username" maxlength="24" required value="${esc(user?.name ?? nameDraft)}" ${user ? "readonly" : ""}></label>${
        join
          ? ""
          : `<div class="settings"><div><h3>桌型</h3>${choices("players", [
              [4, `${tableModeSvg(4)}<span class="choice-text">四人日麻<small>25,000</small></span>`],
              [3, `${tableModeSvg(3)}<span class="choice-text">三人日麻<small>35,000</small></span>`],
            ])}</div><div><h3>场长</h3>${choices("rounds", [
              [1, `${roundModeSvg(1)}<span class="choice-text">东风场</span>`],
              [2, `${roundModeSvg(2)}<span class="choice-text">半庄 · 东南场</span>`],
            ])}</div></div><div class="rule-options">${[
              ["kiriage", "切上满贯", "4番30符 / 3番60符"],
              ["kazoe", "累计役满", "13番起"],
            ]
              .map(
                ([key, name, note]) =>
                  `<button type="button" class="rule-option ${entryOptions[key] ? "is-on" : ""}" data-entry-key="${key}" data-entry-value="${!entryOptions[key]}" aria-pressed="${entryOptions[key]}"><span class="rule-copy"><span class="rule-name">${name}</span><span class="rule-note">${note}</span></span><span class="rule-switch">${entryOptions[key] ? "开启" : "关闭"}<span class="switch-track"></span></span></button>`,
              )
              .join("")}</div>`
      }<div class="launch">${join ? "" : `<small>一位未满 ${entryOptions.players === 4 ? "30,000" : "40,000"} 点则${entryOptions.rounds === 1 ? "南" : "西"}入 · 负分击飞</small>`}<button class="primary" data-submit>${join ? "加入牌桌" : "创建牌桌"}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div></form>${!user && !join ? '<button id="existing" class="text-button">已有昵称？登录查看战绩 ›</button>' : ""}</div>`;
    $("#entry")
      .querySelectorAll("[data-entry-key]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            entryOptions[b.dataset.entryKey] = JSON.parse(b.dataset.entryValue);
            redrawChoice(b, renderRoom);
          }),
      );
    $("#entry").onsubmit = (e) => {
      e.preventDefault();
      task(async () => {
        if (!user) {
          const data = await api("/api/session", { name: $("#name").value });
          user = data.user;
        }
        remember(
          join
            ? await api("/api/join", {
                code: join,
              })
            : await api("/api/rooms", {
                players: entryOptions.players,
                rounds: entryOptions.rounds,
                chooseDealer: true,
                kiriage: entryOptions.kiriage,
                kazoe: entryOptions.kazoe,
              }),
          true,
        );
        history.replaceState(null, "", base + "/");
        window.scrollTo(0, 0);
      });
    };
    if ($("#existing")) $("#existing").onclick = () => showHistory();
    if (user && !join) {
      const latest = gameRows(past).slice(0, 5);
      const list = document.createElement("section");
      list.className = "card recent";
      list.innerHTML =
        '<div class="between"><h2>最近牌桌</h2><button class="text-button" id="all-games">全部战绩 ›</button></div>' +
        (latest.map((g) => gameButton(g, true)).join("") ||
          '<p class="empty">还没有牌桌。开桌后可以在这里继续记分。</p>');
      $("#room").append(list);
      $("#all-games").onclick = () => {
        Object.assign(filters, {
          all: true,
          query: "",
          players: 0,
          status: "",
          limit: 16,
        });
        filters.point = null;
        showHistory();
      };
      list.querySelectorAll("[data-open]").forEach(
        (b) =>
          (b.onclick = () =>
            task(async () => {
              const live = b.dataset.live === "true";
              remember(
                await api(
                  "/api/rooms/" + b.dataset.open + (live ? "?follow=1" : ""),
                ),
                live,
              );
              window.scrollTo(0, 0);
            })),
      );
    }
    return;
  }
  const hands = handRows(room);
  const path = scorePath(hands);
  const flagged = hands.filter((h) => h.warning);
  const n = room.rules.players;
  const status = roundStatus(room),
    match = matchInfo(room);
  const settingUp = !room.finished && !room.history.length;
  const missing = room.members.filter((m) => !m).length;
  const preparing = settingUp && (missing || room.dealerSelected === false);
  const ranking = room.members
    .map((m, seat) => ({
      name: m?.name || "空位",
      score: room.scores[seat],
      net: room.scores[seat] - room.rules.start,
      seat,
    }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);
  $("#room").innerHTML = `
    ${!followRoom ? `<button class="text-button" id="back-history"><span>‹ 返回战绩</span><small>${esc(localStamp(room.history.at(-1)?.createdAt??room.createdAt??null).slice(0,10))}　我的净点 ${signed(room.scores[room.mySeat]-room.rules.start)}</small></button>` : ""}
    <div class="card scoreboard ${room.finished ? "finished-summary" : ""}">
      <div class="row"><div><p class="eyebrow">${esc(localStamp(room.history.at(-1)?.createdAt ?? room.createdAt ?? null))}　${n === 4 ? "四人日麻" : "三人日麻 · 自摸损"} · ${room.rules.rounds === 1 ? "东风场" : room.rules.rounds === 2 ? "半庄" : "自由场"}</p><h2>${room.finished ? "牌局已结束 · 本场结算" : roundLabel(room.hand, n)}</h2></div><div class="actions"><button id="back-home">回到主页</button>${room.finished ? "" : `<button id="share">${metricIconSvg("qr")}<span>扫码入桌</span></button>`}</div></div>
      ${
        room.finished
          ? `${match.result ? `<div class="next-round match-end">${esc(match.result)}</div>` : ""}<div class="final-ranking">${ranking.map((r, i) => `<div class="ranking-row"><span class="rank-number">${i + 1}</span><b>${esc(r.name)}${r.seat === room.mySeat ? '<span class="badge">你</span>' : ""}</b><span>${r.score.toLocaleString()}<small>总点数</small></span><strong class="${r.net >= 0 ? "positive" : "negative"}">${r.net > 0 ? "+" : ""}${r.net.toLocaleString()}<small>净点数</small></strong></div>`).join("")}</div><button id="rematch" class="primary rematch-button" data-submit>${room.nextRoomId ? "进入下一场牌桌" : "原班人马再开一场"}</button>${room.pot ? `<p>未领取供托 ${room.pot} 根</p>` : ""}`
          : `
      ${preparing ? `<div class="round-status setup-progress" role="status"><strong>${n - missing}<small> / ${n} 人</small></strong><div><b>${missing ? "还差 " + missing + " 人" : "请选择起庄玩家"}</b><span>${missing ? "扫码入桌，或点空位填写玩家" : "按出牌顺序排好座位，庄家坐东"}</span></div></div>` : `<div class="round-status"><strong>${room.honba}<small> 本场</small></strong><div><b>${esc(status.label)}</b><span>${room.dealerSelected === false ? "待选择起庄玩家" : "庄家 · " + esc(status.dealerName)}</span></div></div>`}
      <p class="muted stick-row">${riichiStickSvg()}<span>供托 ${room.pot} 根 · ${room.rules.kiriage ? "切上满贯" : "不切上满贯"} · ${room.rules.kazoe ? "累计役满" : "13番起三倍满"}</span></p>
      ${match.rule ? `<p class="match-rule${match.inExtra ? " extra" : ""}">${match.rule}</p>` : ""}
      <div class="score-grid">${(() => {
        const maxS = Math.max(1, ...room.scores.map((x) => Math.max(0, x)));
        return room.scores
          .map((score, seat) => {
            const pct = Math.max(4, Math.min(100, Math.round((Math.max(0, score) / maxS) * 100)));
            const isLead = !settingUp && score === maxS && room.scores.some((x) => x !== score);
            return `<div class="seat ${room.dealerSelected !== false && room.dealer === seat ? "dealer" : ""}${isLead ? " leading" : ""}"><p>${room.dealerSelected === false ? "" : windTile("東南西北"[(seat - room.dealer + n) % n])}${esc(seatName(seat))}${room.dealerSelected !== false && room.dealer === seat ? '<span class="badge">庄</span>' : ""}${seat === room.mySeat ? '<span class="self-sign">你</span>' : ""}</p><strong>${score.toLocaleString()}</strong><span ${settingUp ? "hidden" : ""} class="seat-delta ${score >= room.rules.start ? "positive" : "negative"}">${score >= room.rules.start ? "+" : ""}${(score - room.rules.start).toLocaleString()}</span>${settingUp ? (!room.members[seat] ? `<button data-add="${seat}">填写玩家</button>` : seat !== room.mySeat ? `<button class="quiet-button" data-remove="${seat}">更换玩家</button>` : "") : `<span class="seat-bar" aria-hidden="true"><i class="${score >= room.rules.start ? "is-pos" : "is-neg"}" data-pct="${pct}"></i></span>`}</div>`;
          })
          .join("");
      })()}</div>
      ${settingUp ? `<div class="pre-game"><div class="choice-row"><button data-length="1" aria-pressed="${room.rules.rounds === 1}" class="${room.rules.rounds === 1 ? "selected" : ""}">东风场</button><button data-length="2" aria-pressed="${room.rules.rounds === 2}" class="${room.rules.rounds === 2 ? "selected" : ""}">半庄 · 东南场</button></div><div class="actions"><button id="sort-seats">调整座位</button><button id="pick-dealer" ${missing ? "disabled" : ""} class="${!missing && preparing ? "primary" : ""}">${room.dealerSelected === false ? "选择起庄玩家" : "更改起庄玩家"}</button></div></div>` : ""}
      <div class="actions"><button id="record" class="${preparing ? "" : "primary"}">${metricIconSvg("plus")}<span>记一局</span></button><button id="finish">${metricIconSvg("flag")}<span>结束牌局</span></button></div>`
      }
    </div>
    <div class="card circles">
    ${
      hands.length > 1
        ? `<div class="between"><h2>我的净点走势</h2><small>滑动或点击查看该局</small></div>
    <div class="room-plot-wrap" id="room-plot"></div>
    <div class="between range"><small>累计最低 ${path.low}</small><small>累计最高 ${path.peak}</small></div>`
        : ""
    }<details class="round-sums" ${followRoom ? "open" : ""}><summary>每圈收支</summary><div class="scroll"><table><thead><tr><th>圈</th>${room.members.map((m, seat) => `<th>${esc(seatName(seat))}</th>`).join("")}</tr></thead><tbody>${circleRows()}</tbody></table></div></details></div>
    <div class="card ledger">${flagged.map((h) => `<button class="warning review-jump" data-review-hand="${h.index}">待核对 · ${h.label} ${h.honba} 本场 · 立直与听牌不一致 ›</button>`).join("")}<div class="between"><h2>逐局记录</h2><small>${hands.filter((h) => !h.penalty).length} 局${hands.some((h) => h.penalty) ? " · 含罚付" : ""} · 我的净点</small></div>
      ${
        hands
          .map(
            (
              h,
            ) => `<details class="hand" id="hand-${h.index}"><summary><span>${h.label}<small> ${h.honba} 本场</small></span><span>${esc(h.outcome)}${h.warning ? ' <b class="negative">!</b>' : ""}<small>${esc(h.note)}</small></span><strong class="${tone(h.mine.value)}">${h.mine.text}<small>累计 ${h.running}</small></strong></summary>
        <div class="hand-detail"><small>${esc(h.time)}　庄家 · ${esc(h.dealerName)}</small>
        ${h.lines.map((line) => `<p>${esc(line)}</p>`).join("")}${h.warning ? `<p class="negative">${h.warning}</p>` : ""}
        ${h.changes.map((c) => `<div class="line"><span>${esc(c.name)}</span><b class="${tone(c.value)}">${c.text}</b></div>`).join("")}</div></details>`,
          )
          .join("") ||
        '<p class="muted">记下第一局后，这里会显示每家的收支。</p>'
      }</div>
    <div class="card room-management"><h2>牌局管理</h2><div class="actions">${room.history.length ? '<button id="undo">撤回最近记录</button>' : ""}<button id="delete-room" class="delete-button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>删除牌局</button></div></div>`;
  $("#room")
    .querySelectorAll("[data-pct]")
    .forEach((el) => {
      el.style.width = el.dataset.pct + "%";
    });
  const revealHand = (index) => {
    const details = $("#hand-" + index);
    details.open = true;
    details.querySelector("summary").focus({ preventScroll: true });
    details.scrollIntoView({ block: "center" });
  };
  $("#room")
    .querySelectorAll("[data-review-hand]")
    .forEach((b) => (b.onclick = () => revealHand(b.dataset.reviewHand)));
  if ($("#room-plot") && path.values.length > 1) {
    const vals = path.values;
    const coords =
      "M0 " + path.zero + vals.map((v) => " L" + v.x + " " + v.y).join("");
    $("#room-plot").innerHTML = `<div class="plot-area" role="slider" aria-label="本桌净点走势" aria-valuemin="1" aria-valuemax="${vals.length}" tabindex="0">
      <svg stroke="none" class="trend-ink" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true">
        <defs><linearGradient id="room-wash" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
        <path d="M0 25H100 M0 50H100 M0 75H100" class="plot-grid"/>
        <path d="${coords} L100 100 L0 100Z" fill="url(#room-wash)"/>
        <path d="M0 ${path.zero}H100" class="trend-zero"/>
        <path d="${coords}" class="trend-line"/>
      </svg>
      <div class="plot-hits" role="group" aria-label="选择一局查看明细">${vals.map((v) => `<button type="button" class="plot-hit" data-hand="${v.index}" aria-label="第${v.index + 1}局 ${v.label} 累计${v.text}点"></button>`).join("")}</div>
      <span class="plot-axis top">${path.peak}</span>
      <span class="plot-axis bottom">${path.peak === path.low ? "" : path.low}</span>
      <i class="plot-cursor"></i><i class="plot-dot"></i>
    </div>
    <button id="room-inspect" type="button"><span></span><b></b><span class="chevron">›</span></button>`;
    const area = $("#room-plot .plot-area"),
      inspect = $("#room-inspect");
    let current = vals.length - 1;
    const pick = (i) => {
      current = Math.min(vals.length - 1, Math.max(0, i));
      const v = vals[current];
      area.style.setProperty("--x", v.x + "%");
      area.style.setProperty("--y", v.y + "%");
      area.setAttribute("aria-valuenow", current + 1);
      inspect.firstElementChild.textContent =
        v.label + (v.outcome ? " · " + v.outcome : "");
      inspect.querySelector("b").textContent = `${v.change}（累计 ${v.text}）`;
      inspect.querySelector("b").className = tone(v.delta);
    };
    const locate = (e) => {
      const rect = area.getBoundingClientRect();
      pick(Math.round(((e.clientX - rect.left) / rect.width) * vals.length) - 1);
    };
    area.onpointermove = (e) => {
      if (e.buttons || e.pointerType === "mouse") locate(e);
    };
    area.onkeydown = (e) => {
      const next = {
        ArrowLeft: current - 1,
        ArrowRight: current + 1,
        Home: 0,
        End: vals.length - 1,
      }[e.key];
      if (next != null) {
        e.preventDefault();
        pick(next);
      }
      if (e.key === "Enter") revealHand(vals[current].index);
    };
    inspect.onclick = () => revealHand(vals[current].index);
    $("#room-plot")
      .querySelectorAll("[data-hand]")
      .forEach((b, idx) => {
        b.onclick = () => {
          pick(idx);
          revealHand(Number(b.dataset.hand));
        };
      });
    pick(vals.length - 1);
  }
  if ($("#back-history")) $("#back-history").onclick = () => showHistory(true);
  $("#back-home").onclick = () => task(goHome);
  $("#delete-room").onclick = () => deleteGame(room);
  if ($("#rematch"))
    $("#rematch").onclick = () =>
      task(async () => {
        await command({ action: "rematch" });
        window.scrollTo(0, 0);
      });
  if ($("#sort-seats")) $("#sort-seats").onclick = openSeatOrder;
  $("#room")
    .querySelectorAll("[data-length]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          Number(b.dataset.length) !== room.rules.rounds &&
          task(() =>
            command({ action: "set-length", rounds: Number(b.dataset.length) }),
          )),
    );
  $("#room")
    .querySelectorAll("[data-remove]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          confirmAction(
            "更换这位玩家？",
            `移出 ${esc(room.members[Number(b.dataset.remove)].name)} 后，可以扫码加入或填写新玩家。`,
            { action: "remove-player", seat: Number(b.dataset.remove) },
          )),
    );
  if ($("#share"))
    $("#share").onclick = () => {
      modal({
        title: "邀请朋友入桌",
        body: `<img class="qr" src="${base}/api/rooms/${room.id}/qr" alt="牌桌加入二维码"><p class="muted">朋友扫码自动入座，开局前可调整顺序。也可以直接填写线下玩家。</p><p class="share-url">${esc(location.origin + base + "/?join=" + room.code)}</p><button id="copy-link">复制邀请链接</button>`,
      });
      $("#copy-link").onclick = () =>
        task(async () => {
          await navigator.clipboard.writeText(
            location.origin + base + "/?join=" + room.code,
          );
          $("#copy-link").textContent = "已复制";
        });
    };
  $("#room")
    .querySelectorAll("[data-add]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          modal({
            title: "填写线下玩家",
            body: '<form id="add-player"><label>玩家昵称<input id="player-name" maxlength="24" required></label><div class="actions"><button class="primary" data-submit>保存</button></div></form>',
          });
          $("#player-name").focus();
          $("#add-player").onsubmit = (e) => {
            e.preventDefault();
            task(async () => {
              await command({
                action: "add-player",
                seat: Number(b.dataset.add),
                name: $("#player-name").value,
              });
              $("#modal").close();
            });
          };
        }),
    );
  if ($("#pick-dealer")) $("#pick-dealer").onclick = openDealer;
  if ($("#record")) {
    $("#record").disabled = !!missing || room.dealerSelected === false;
    $("#record").onclick = () => openRecord();
  }
  if ($("#undo")) {
    const last = room.history.at(-1);
    $("#undo").onclick = () =>
      confirmAction(
        last.kind === "finish" ? "撤回结束操作？" : "撤回最近记录？",
        last.kind === "finish"
          ? "恢复到结束前的牌桌，保留已记的每一局。"
          : `${roundLabel(last.hand, n)} · ${last.honba} 本场 · ${esc(last.description)}。撤回后恢复此前的点数、庄家和供托。`,
        "undo",
      );
  }
  if ($("#finish"))
    $("#finish").onclick = () =>
      confirmAction(
        "结束这一场？",
        targetPoints(room.rules)
          ? "提前结束本场。剩余供托归当前一位，续桌前可撤回。"
          : "保留所有记录和点数。未领走的立直供托仍单独显示，续桌前可以撤回结束操作。",
        "finish",
      );
}
async function goHome() {
  room = null;
  followRoom = true;
  localStorage.removeItem("riichi-room");
  localStorage.removeItem("riichi-room-mode");
  history.replaceState(null, "", base + "/");
  past = user ? await api("/api/rooms") : [];
  tab("room");
  renderRoom();
}
function circleRows() {
  const grouped = new Map();
  for (const h of room.history) {
    if (h.kind === "finish") continue;
    const index = Math.floor(h.hand / room.rules.players);
    if (!grouped.has(index))
      grouped.set(index, Array(room.rules.players).fill(0));
    h.delta.forEach((d, s) => (grouped.get(index)[s] += d));
  }
  return (
    [...grouped]
      .map(
        ([i, d]) =>
          `<tr><th>${["东", "南", "西", "北"][i % 4]}圈${i >= 4 ? ` · 第${Math.floor(i / 4) + 1}场` : ""}</th>${d.map((x) => `<td class="${x >= 0 ? "positive" : "negative"}">${x > 0 ? "+" : ""}${x.toLocaleString()}</td>`).join("")}</tr>`,
      )
      .join("") || "<tr><td>尚无记录</td></tr>"
  );
}
async function command(body, version = room.version) {
  remember(
    await api(`/api/rooms/${room.id}/events`, {
      ...body,
      version,
      nonce: crypto.randomUUID(),
    }),
    body.action === "rematch" ? true : followRoom,
  );
}
function confirmAction(title, text, action) {
  const label =
    action === "undo"
      ? "确认撤回"
      : action === "finish"
        ? "确认结束"
        : "确认移出";
  modal({
    title,
    body: `<p class="muted">${text}</p><div class="actions"><button id="cancel-action">取消</button><button id="confirm-action" data-submit class="primary">${label}</button></div>`,
  });
  $("#cancel-action").onclick = () => $("#modal").close();
  $("#confirm-action").onclick = () =>
    task(async () => {
      await command(typeof action === "string" ? { action } : action);
      $("#modal").close();
    });
}
function deleteGame(target) {
  modal({
    title: "删除这张牌局？",
    body: `<p>${target.history.length ? "整桌逐局记录和相关统计将一并删除，所有成员都将看不到这张桌。" : "这张空桌将从所有成员的牌桌列表中移除。"}删除后不能恢复。</p><div class="actions"><button id="cancel-delete">取消</button><button id="confirm-delete" data-submit>删除牌局</button></div>`,
  });
  $("#cancel-delete").onclick = () => $("#modal").close();
  $("#confirm-delete").onclick = () =>
    task(async () => {
      await api("/api/rooms/" + target.id + "/events", {
        action: "delete",
        version: target.version,
        nonce: crypto.randomUUID(),
      });
      if (room?.id === target.id) {
        room = null;
        localStorage.removeItem("riichi-room");
      }
      past = await api("/api/rooms");
      renderRoom();
      await renderMe();
      $("#modal").close();
    });
}
function openDealer() {
  const { version, members, mySeat } = room;
  if (members.some((m) => !m)) return;
  modal({
    title: "选择起庄玩家",
    body: `<p class="muted">起庄玩家坐东，其他人按当前顺序轮转。</p>
      <div class="dealer-choices">${members
        .map(
          (m, i) =>
            `<button data-dealer="${i}" data-submit><span class="order-number">${i + 1}</span>${esc(m.name)}${i === mySeat ? " · 你" : ""}</button>`,
        )
        .join("")}</div>`,
  });
  $("#modal")
    .querySelectorAll("[data-dealer]")
    .forEach((el) => {
      el.onclick = () =>
        task(async () => {
          await command(
            { action: "set-dealer", seat: Number(el.dataset.dealer) },
            version,
          );
          $("#modal").close();
          $("#record")?.focus({ preventScroll: true });
          $("#record")?.scrollIntoView({ block: "nearest" });
        });
    });
}
function openSeatOrder() {
  const { version, members, mySeat } = room;
  const full = members.every(Boolean);
  let draft = seatDraft(members),
    drag = null;
  modal({
    title: "调整座位",
    body: `<div class="between order-help"><span>点两个名字换位，或拖动左侧把手</span>
      <button class="text-button" id="reset-seats">重置</button></div>
      <div id="seat-order"></div>
      <p id="seat-feedback" role="status"></p>
      <div class="actions order-actions"><button id="cancel-seats">取消</button><button id="save-seat-order" data-submit class="primary"></button></div>`,
  });
  const list = $("#seat-order"),
    save = $("#save-seat-order");
  const draw = (focus) => {
    const { picked, changed, order, hint } = draft;
    list.innerHTML = order
      .map((seat, i) => {
        const name = esc(members[seat]?.name || "空位");
        return `<div class="order-seat${picked === i ? " picked" : ""}" data-position="${i}" data-seat="${seat}">
        <span class="drag-seat" aria-hidden="true"><svg viewBox="0 0 16 24"><path d="M5 5h.1M11 5h.1M5 12h.1M11 12h.1M5 19h.1M11 19h.1"/></svg></span>
        <button class="swap-seat" data-swap="${i}" aria-pressed="${picked === i}" title="${name}">
          <span class="order-number">${i + 1}</span><span class="order-name">${name}</span>${seat === mySeat ? "<small>你</small>" : ""}
        </button>
        <button data-up="${i}" ${i ? "" : "disabled"} aria-label="上移${name}">↑</button>
        <button data-down="${i}" ${i === order.length - 1 ? "disabled" : ""} aria-label="下移${name}">↓</button>
      </div>`;
      })
      .join("");
    $("#reset-seats").disabled = !changed && picked < 0;
    $("#seat-feedback").textContent = hint || "从上到下按出牌顺序排列";
    save.textContent = !changed ? "完成" : full ? "保存并选庄" : "保存座次";
    save.disabled = picked >= 0 || $("#modal").dataset.stale === "true";
    if (focus) list.querySelector(focus)?.focus({ preventScroll: true });
  };
  list.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b || drag || busy) return;
    const i = Number(b.closest(".order-seat").dataset.position);
    const swap = b.hasAttribute("data-swap"),
      up = b.hasAttribute("data-up");
    const dest = swap ? i : i + (up ? -1 : 1);
    draft = editSeat(draft, members, swap ? "pick" : "move", i, dest);
    const key =
      swap || dest === 0 || dest === members.length - 1
        ? "swap"
        : up
          ? "up"
          : "down";
    draw(`[data-${key}="${dest}"]`);
  };
  list.onpointerdown = (e) => {
    if (
      !e.target.closest(".drag-seat") ||
      !e.isPrimary ||
      e.button !== 0 ||
      busy ||
      drag
    )
      return;
    e.preventDefault();
    const rows = [...list.children],
      row = e.target.closest(".order-seat"),
      from = rows.indexOf(row);
    drag = {
      from,
      to: from,
      y: e.clientY,
      pointer: e.pointerId,
      rows,
      rects: rows.map((r) => r.getBoundingClientRect()),
    };
    row.classList.add("dragging");
    list.setPointerCapture(e.pointerId);
  };
  list.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { to, offsets } = seatDrag(drag.rects, drag.from, e.clientY - drag.y);
    if (to !== drag.to)
      $("#seat-feedback").textContent = "松开移到第 " + (to + 1) + " 位";
    drag.to = to;
    drag.rows.forEach((row, i) => {
      row.style.transform = `translateY(${offsets[i]}px)`;
    });
  };
  const end = (e, cancel = false) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { from, to, pointer } = drag;
    drag = null;
    if (list.hasPointerCapture(pointer)) list.releasePointerCapture(pointer);
    if (!cancel) draft = editSeat(draft, members, "move", from, to);
    draw();
  };
  list.onpointerup = (e) => end(e);
  list.onpointercancel = (e) => end(e, true);
  list.onlostpointercapture = (e) => end(e, true);
  $("#reset-seats").onclick = () => {
    if (drag || busy) return;
    draft = editSeat(draft, members, "reset");
    draw('[data-swap="0"]');
  };
  $("#cancel-seats").onclick = () => $("#modal").close();
  draw();
  save.onclick = () => {
    if (drag || draft.picked >= 0 || busy) return;
    if (!draft.changed) return $("#modal").close();
    task(async () => {
      await command({ action: "reorder", order: draft.order }, version);
      if ($("#modal").open && save.isConnected) {
        if (full) openDealer();
        else $("#modal").close();
      }
    });
  };
}
function openRecord() {
  const recordVersion = room.version;
  recordDraft = {
    winners: new Map(),
    tenpai: [],
    nagashi: [],
    abortReason: "",
    method: "win",
  };
  ronWinners = new Set();
  recordLoser = -1;
  offender = -1;
  recordKind = "win";
  modal({
    title: `${roundLabel(room.hand, room.rules.players)} · 记一局`,
    body: `<div class="record-status"><b>${room.honba} 本场</b><span>${esc(roundStatus(room).label)} · 庄家 ${esc(roundStatus(room).dealerName)}</span></div><form id="record-form"><div class="choice-row result-types"><button type="button" data-result="win">${outcomeIconSvg("win")}<span>和牌</span></button><button type="button" data-result="draw">${outcomeIconSvg("draw")}<span>荒牌流局</span></button><button type="button" data-result="abort">${outcomeIconSvg("abort")}<span>途中流局</span></button><button type="button" data-result="chombo">${outcomeIconSvg("chombo")}<span>诈胡</span></button></div><div id="record-fields"></div><div id="riichi-field" class="divider"><p class="muted stick-row">${riichiStickSvg()}<span>本局立直 · 每人1000点</span></p><div class="player-checks">${room.members.map((m, s) => `<button type="button" class="player-toggle" data-riichi-seat="${s}" aria-pressed="false">${esc(seatName(s))}</button>`).join("")}</div></div><div id="preview"></div><div class="record-sticky"><div id="record-sticky-summary" class="record-sticky-summary"><strong>请选择本局结果</strong><span>实时预览将在下方同步</span></div><button class="primary" data-submit>确认记分</button></div></form>`,
  });
  document.querySelectorAll("[data-result]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.getAttribute("aria-pressed") === "true") return;
        if (["win", "tsumo", "ron"].includes(recordKind))
          recordDraft.method = recordKind;
        if (recordKind === "draw")
          recordDraft.tenpai = [
            ...document.querySelectorAll(
              '[data-tenpai-seat][aria-pressed="true"]',
            ),
          ].map((b) => Number(b.dataset.tenpaiSeat));
        if (recordKind === "draw")
          recordDraft.nagashi = [
            ...document.querySelectorAll(
              '[data-nagashi-seat][aria-pressed="true"]',
            ),
          ].map((b) => Number(b.dataset.nagashiSeat));
        recordKind =
          b.dataset.result === "win" ? recordDraft.method : b.dataset.result;
        recordFields();
      }),
  );
  document
    .querySelectorAll("[data-riichi-seat]")
    .forEach((b) => (b.onclick = () => togglePlayer(b)));
  $("#record-form").oninput = previewEvent;
  recordFields();
  $("#record-form").onsubmit = (e) => {
    e.preventDefault();
    task(async () => {
      await command({ action: "record", event: readEvent() }, recordVersion);
      $("#modal").close();
    });
  };
}
function winnerInputs(s, selectable = false) {
  return `<div class="winner divider" data-seat="${s}" data-han="3" data-fu="30" ${selectable ? "hidden" : ""}>${selectable ? `<h3>${esc(seatName(s))} · 荣和</h3>` : ""}<div class="record-label">番数</div><div class="counter record-counter"><button type="button" data-han-step="-1" aria-label="减少一番">−</button><output class="han">3 番</output><button type="button" data-han-step="1" aria-label="增加一番">＋</button></div><div class="record-label">符数</div><div class="fu-choices">${FU.map((f) => `<button type="button" data-fu-choice="${f}" aria-pressed="${f === 30}" class="${f === 30 ? "selected" : ""}">${f}符</button>`).join("")}</div><div class="record-label">役满</div><input class="yakuman" type="hidden" value="0"><div class="fu-choices">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button type="button" data-yakuman-choice="${n}" aria-pressed="${n === 0}" class="${n === 0 ? "selected" : ""}">${n === 0 ? "普通符番" : n === 1 ? "役满" : n + "倍役满"}</button>`).join("")}</div></div>`;
}
function refreshWinnerControls() {
  const method = recordKind;
  if (!["tsumo", "ron"].includes(method)) return;
  $("#record-fields")
    .querySelectorAll(".winner")
    .forEach((el) => {
      const han = Number(el.dataset.han),
        fu = Number(el.dataset.fu);
      const valid = (f) => {
        try {
          points({ han, fu: f, method });
          return true;
        } catch {
          return false;
        }
      };
      if (!valid(fu)) el.dataset.fu = "30";
      el.querySelector(".han").textContent = `${han} 番`;
      el.querySelectorAll("[data-yakuman-choice]").forEach((b) => {
        const selected =
          b.dataset.yakumanChoice === el.querySelector(".yakuman").value;
        b.classList.toggle("selected", selected);
        b.setAttribute("aria-pressed", String(selected));
        b.onclick = () => {
          el.querySelector(".yakuman").value = b.dataset.yakumanChoice;
          refreshWinnerControls();
          previewEvent();
        };
      });
      el.querySelectorAll("[data-han-step]").forEach(
        (b) =>
          (b.disabled = Number(b.dataset.hanStep) < 0 ? han <= 1 : han >= 100),
      );
      el.querySelectorAll("[data-fu-choice]").forEach((b) => {
        const selected = Number(b.dataset.fuChoice) === Number(el.dataset.fu);
        b.disabled = !valid(Number(b.dataset.fuChoice));
        b.classList.toggle("selected", selected);
        b.setAttribute("aria-pressed", String(selected));
        b.onclick = () => {
          el.dataset.fu = b.dataset.fuChoice;
          refreshWinnerControls();
          previewEvent();
        };
      });
      el.querySelectorAll("[data-han-step]").forEach(
        (b) =>
          (b.onclick = () => {
            el.dataset.han = String(
              Math.max(1, Math.min(100, han + Number(b.dataset.hanStep))),
            );
            refreshWinnerControls();
            previewEvent();
          }),
      );
    });
}
function recordFields() {
  const kind = recordKind;
  const forms = new Map(
    [...document.querySelectorAll(".winner")].map((el) => [
      Number(el.dataset.seat),
      {
        han: el.dataset.han,
        fu: el.dataset.fu,
        yakuman: el.querySelector(".yakuman").value,
      },
    ]),
  );
  if (forms.size) recordDraft.winners = forms;
  const win = ["win", "tsumo", "ron"].includes(kind);
  document.querySelectorAll("[data-result]").forEach((b) => {
    const selected = b.dataset.result === (win ? "win" : kind);
    b.classList.toggle("selected", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
  const ranked = !!targetPoints(room.rules);
  $("#riichi-field").hidden =
    kind === "chombo" ||
    (kind === "abort" && recordDraft.abortReason === "四家立直");
  if (kind === "chombo") {
    $("#record-fields").innerHTML =
      `<h2 class="record-question">谁被判诈胡？</h2>
      <p class="muted">仅在全桌确认本局作废时使用。反向满贯，庄家付每人 4,000 点，闲家付庄家 4,000 点、其他闲家各 2,000 点。</p>
      <div class="choice-row winner-picker">${room.members.map((m, seat) => `<button type="button" data-offender="${seat}" aria-pressed="${offender === seat}">${esc(seatName(seat))}${seat === room.dealer ? " · 庄" : ""}</button>`).join("")}</div>
      <p class="muted">未击飞则原局重打，不加本场。本局立直棒退回，保留此前供托 ${room.pot} 根。</p>`;
    document.querySelectorAll("[data-offender]").forEach(
      (b) =>
        (b.onclick = () => {
          offender = Number(b.dataset.offender);
          document
            .querySelectorAll("[data-offender]")
            .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
          previewEvent();
        }),
    );
    previewEvent();
    return;
  }
  $("#record-fields").innerHTML = win
    ? `<h2 class="record-question">谁和牌了？</h2><div class="choice-row winner-picker">${room.members.map((m, s) => `<button type="button" data-winner-seat="${s}" aria-pressed="false">${esc(seatName(s))}</button>`).join("")}</div><div id="method-choice"><h3>怎么和的？</h3><div class="choice-row"><button type="button" data-method="tsumo">${outcomeIconSvg("tsumo")}<span>自摸</span></button><button type="button" data-method="ron">${outcomeIconSvg("ron")}<span>荣和</span></button></div></div><div id="loser-choice"><h3>谁放铳了？</h3><div class="choice-row winner-picker">${room.members.map((m, s) => `<button type="button" data-loser-seat="${s}">${esc(seatName(s))}</button>`).join("")}</div></div><div id="winning-details">${room.members.map((m, s) => winnerInputs(s, true)).join("")}</div>`
    : kind === "draw"
      ? `<h2 class="record-question">谁听牌了？</h2><div class="player-checks">${room.members.map((m, s) => `<button type="button" class="player-toggle" data-tenpai-seat="${s}" aria-pressed="${recordDraft.tenpai.includes(s)}">${esc(seatName(s))}</button>`).join("")}</div>`
      : '<h2 class="record-question">途中流局</h2><p>庄家连庄，本场加一，供托保留。不结算听牌罚符。</p>';
  if (ranked && kind === "draw") {
    $("#record-fields").insertAdjacentHTML(
      "beforeend",
      `
      <p class="muted">不听罚符共 ${room.rules.players === 3 ? "2,000" : "3,000"} 点，庄家听牌连庄。</p>
      <details class="nagashi" ${recordDraft.nagashi.length ? "open" : ""}>
      <summary>流局满贯 · 可多选</summary><p class="muted">选成立者，按满贯自摸代替罚符。仍按听牌决定连庄。</p>
      <div class="player-checks">${room.members.map((m, s) => `<button type="button" class="player-toggle" data-nagashi-seat="${s}" aria-pressed="${recordDraft.nagashi.includes(s)}">${esc(m.name)}</button>`).join("")}</div></details>`,
    );
  }
  if (ranked && kind === "abort") {
    $("#record-fields").insertAdjacentHTML(
      "beforeend",
      `<details class="abort-reasons"><summary id="abort-summary">标注原因（选填）</summary><small>再点已选原因即可取消标注。</small><div class="player-checks">${abortOptions(
        room.rules.players,
      )
        .map(
          (reason) =>
            `<button type="button" data-abort="${reason}" aria-pressed="${recordDraft.abortReason === reason}">${reason}</button>`,
        )
        .join("")}</div></details><p class="muted" id="abort-note"></p>`,
    );
    const updateAbort = () => {
      const all = recordDraft.abortReason === "四家立直";
      $("#riichi-field").hidden = all;
      const reason = recordDraft.abortReason;
      $("#abort-summary").textContent = reason
        ? "原因 · " + reason
        : "标注原因（选填）";
      $("#abort-note").textContent = all
        ? "自动扣除四家各 1,000 点，供托增加 4 根。"
        : "";
      $("#abort-note").hidden = !all;
      document
        .querySelectorAll("[data-abort]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(b.dataset.abort === recordDraft.abortReason),
          ),
        );
      previewEvent();
    };
    document.querySelectorAll("[data-abort]").forEach(
      (b) =>
        (b.onclick = () => {
          recordDraft.abortReason =
            recordDraft.abortReason === b.dataset.abort ? "" : b.dataset.abort;
          updateAbort();
          $(".abort-reasons").open = false;
          $("#abort-summary").focus({ preventScroll: true });
        }),
    );
    updateAbort();
    return;
  }
  if (win) {
    recordDraft.winners.forEach((v, seat) => {
      const el = document.querySelector(`.winner[data-seat="${seat}"]`);
      el.dataset.han = v.han;
      el.dataset.fu = v.fu;
      el.querySelector(".yakuman").value = v.yakuman;
    });
    document.querySelectorAll("[data-winner-seat]").forEach(
      (b) =>
        (b.onclick = () => {
          const seat = Number(b.dataset.winnerSeat);
          if (ronWinners.has(seat)) ronWinners.delete(seat);
          else ronWinners.add(seat);
          if (ronWinners.has(recordLoser)) recordLoser = -1;
          if (ronWinners.size > 1 && recordKind === "tsumo") recordKind = "ron";
          syncRecordChoices();
        }),
    );
    document.querySelectorAll("[data-method]").forEach(
      (b) =>
        (b.onclick = () => {
          recordKind = b.dataset.method;
          syncRecordChoices();
        }),
    );
    document.querySelectorAll("[data-loser-seat]").forEach(
      (b) =>
        (b.onclick = () => {
          recordLoser = Number(b.dataset.loserSeat);
          syncRecordChoices();
        }),
    );
    syncRecordChoices();
  } else {
    document
      .querySelectorAll("[data-tenpai-seat],[data-nagashi-seat]")
      .forEach((b) => (b.onclick = () => togglePlayer(b)));
    previewEvent();
  }
}
function togglePlayer(button) {
  const selected = button.getAttribute("aria-pressed") !== "true";
  button.setAttribute("aria-pressed", String(selected));
  button.classList.toggle("selected", selected);
  previewEvent();
}
function syncRecordChoices() {
  const method = recordKind;
  document.querySelectorAll("[data-winner-seat]").forEach((b) => {
    const seat = Number(b.dataset.winnerSeat),
      selected = ronWinners.has(seat);
    b.disabled =
      !selected &&
      ronWinners.size >=
        (targetPoints(room.rules) ? room.rules.players - 1 : 2);
    b.classList.toggle("selected", selected);
    b.setAttribute("aria-pressed", String(selected));
    const form = document.querySelector(`.winner[data-seat="${seat}"]`);
    form.hidden = !selected;
    form.querySelector("h3").textContent =
      seatName(seat) + (method === "tsumo" ? " · 自摸" : " · 荣和");
  });
  $("#method-choice").hidden = !ronWinners.size;
  document.querySelectorAll("[data-method]").forEach((b) => {
    b.disabled = b.dataset.method === "tsumo" && ronWinners.size > 1;
    b.classList.toggle("selected", b.dataset.method === method);
    b.setAttribute("aria-pressed", String(b.dataset.method === method));
  });
  $("#loser-choice").hidden = method !== "ron" || !ronWinners.size;
  document.querySelectorAll("[data-loser-seat]").forEach((b) => {
    const seat = Number(b.dataset.loserSeat);
    b.disabled = ronWinners.has(seat);
    b.classList.toggle("selected", seat === recordLoser);
    b.setAttribute("aria-pressed", String(seat === recordLoser));
  });
  $("#winning-details").hidden =
    !ronWinners.size ||
    method === "win" ||
    (method === "ron" && recordLoser < 0);
  refreshWinnerControls();
  previewEvent();
}
function previewEvent() {
  const sticky = $("#record-sticky-summary");
  try {
    const event = readEvent(),
      view = settlementView(room, event);
    const num = (x) => x.toLocaleString();
    $("#preview").innerHTML =
      `${view.penalty || view.nagashi ? `<h3>${view.nagashi ? "流局满贯支付" : "诈胡赔付明细"}</h3>${view.transfers.map((t) => `<p class="payment-transfer">${esc(t.fromName)} → ${esc(t.toName)}　<b>${num(t.total)} 点</b></p>`).join("")}` : ""}${view.winning ? `<h3>每人最终支付</h3><table class="payment-table"><thead><tr><th>玩家</th><th>基础点数</th><th>本场加点</th><th>最终支付</th></tr></thead><tbody>${view.rows.map((r) => `<tr><th>${esc(r.name)}</th><td>${num(r.base)}</td><td>+${num(r.bonus)}</td><td><b>${num(r.total)}</b></td></tr>`).join("")}</tbody></table>${view.transfers.map((t) => `<p class="payment-transfer">${esc(t.fromName)} → ${esc(t.toName)}：${num(t.base)} + ${num(t.bonus)} = <b>${num(t.total)}</b></p>`).join("")}${view.potIncome ? `<p>供托收入：${esc(view.potName)} 领取 ${num(view.potIncome)} 点</p>` : ""}` : ""}<h3>本局收支</h3>${view.rows.map((r) => `<div class="line"><span>${esc(r.name)}${r.riichi ? ` · 立直支出 ${num(r.riichi)}` : ""}</span><b class="${r.positive ? "positive" : "negative"}">${r.value > 0 ? "+" : ""}${num(r.value)}</b></div>`).join("")}<div class="next-round">${view.next.finished ? "本场结束 · " + esc(view.next.result) : (view.next.extension ? view.next.extension + " · " : "记分后 · ") + roundLabel(view.next.hand, room.rules.players) + " · <b>" + view.next.honba + " 本场</b><br>" + esc(view.next.dealerName) + " · " + view.next.label}</div>`;
    if (sticky) {
      sticky.classList.remove("is-error");
      const top = [...view.rows].sort((a, b) => b.value - a.value)[0];
      const nextText = view.next.finished
        ? "本场结束"
        : roundLabel(view.next.hand, room.rules.players) +
          " " +
          view.next.honba +
          "本场";
      sticky.innerHTML = `<strong>${top && top.value ? `${esc(top.name)} ${signed(top.value)}` : "本局无点数变动"}</strong><span>${esc(nextText)} · 上滑可核对明细</span>`;
    }
    $("#record-form [data-submit]").disabled =
      busy || $("#modal").dataset.stale === "true";
  } catch (e) {
    $("#preview").textContent = e.message;
    if (sticky) {
      sticky.classList.add("is-error");
      sticky.innerHTML = `<strong>${esc(e.message)}</strong><span>完成后即可提交</span>`;
    }
    $("#record-form [data-submit]").disabled = true;
  }
}
function readEvent() {
  const kind = recordKind,
    riichi = [
      ...document.querySelectorAll('[data-riichi-seat][aria-pressed="true"]'),
    ].map((x) => Number(x.dataset.riichiSeat));
  if (kind === "chombo") {
    if (offender < 0) throw Error("请选择违规玩家");
    return { kind, offender };
  }
  if (kind === "draw")
    return {
      kind,
      riichi,
      ...(targetPoints(room.rules)
        ? {
            nagashi: [
              ...document.querySelectorAll(
                '[data-nagashi-seat][aria-pressed="true"]',
              ),
            ].map((b) => Number(b.dataset.nagashiSeat)),
          }
        : {}),
      tenpai: [
        ...document.querySelectorAll('[data-tenpai-seat][aria-pressed="true"]'),
      ].map((x) => Number(x.dataset.tenpaiSeat)),
    };
  if (kind === "abort")
    return {
      kind,
      riichi: recordDraft.abortReason === "四家立直" ? [0, 1, 2, 3] : riichi,
      ...(recordDraft.abortReason
        ? { abortReason: recordDraft.abortReason }
        : {}),
    };
  if (!ronWinners.size) throw Error("请选择和牌玩家");
  if (kind === "win") throw Error("请选择自摸或荣和");
  if (kind === "tsumo" && ronWinners.size !== 1)
    throw Error("自摸只能选择一人");
  if (kind === "ron" && recordLoser < 0) throw Error("请选择放铳玩家");
  const winners = [...document.querySelectorAll(".winner")]
    .filter((el) => ronWinners.has(Number(el.dataset.seat)))
    .map((el) => ({
      seat: Number(el.dataset.seat),
      han: Number(el.dataset.han),
      fu: Number(el.dataset.fu),
      yakuman: Number(el.querySelector(".yakuman").value),
    }));
  return {
    kind: "win",
    method: kind,
    winners,
    riichi,
    ...(kind === "ron" ? { loser: recordLoser } : {}),
  };
}
const currentMonth = () => localStamp().slice(0, 7);
const filters = {
  month: currentMonth(),
  range: "month",
  all: false,
  query: "",
  players: 0,
  rounds: 0,
  status: "",
  limit: 16,
  byHand: false,
  focus: "",
  refine: false,
  compact: false,
  point: null,
  analysisTab: "trend",
  peerSort: "net",
};
let historyScroll = 0;
renderQuick();
tab("room");
renderRoom();
await task(async () => {
  user = (await api("/api/session")).user;
  if (user) past = await api("/api/rooms");
  renderRoom();
  const code = new URLSearchParams(location.search).get("join");
  if (code) {
    tab("room");
    renderRoom();
    return;
  }
  const id = localStorage.getItem("riichi-room");
  if (id) {
    try {
      remember(await api(`/api/rooms/${id}${followRoom ? "?follow=1" : ""}`));
      tab("room");
    } catch {
      localStorage.removeItem("riichi-room");
      renderRoom();
    }
  }
});
let refreshingRoom = false;
async function refreshActiveRoom() {
  if (!room || busy || refreshingRoom || $("#modal").open || document.hidden)
    return;
  const id = room.id,
    follow = followRoom;
  refreshingRoom = true;
  try {
    const latest = await api(`/api/rooms/${id}${follow ? "?follow=1" : ""}`);
    if (room?.id !== id || followRoom !== follow || busy || $("#modal").open)
      return;
    if (latest.id !== id || latest.version > room.version)
      remember(latest, follow);
  } catch (e) {
    if (e.status === 404 && room?.id === id && !busy && !$("#modal").open) {
      room = null;
      localStorage.removeItem("riichi-room");
      past = await api("/api/rooms");
      renderRoom();
    }
  } finally {
    refreshingRoom = false;
  }
}
setInterval(refreshActiveRoom, 2000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshActiveRoom();
});
window.addEventListener("focus", refreshActiveRoom);

const defaultFu = () => ({
  closed: true,
  method: "ron",
  special: "normal",
  pair: 0,
  wait: 0,
  melds: [],
});
let fuForm = defaultFu();
$("#fu-tab").onclick = () => {
  tab("fu");
  renderFu();
};
function renderFu() {
  let r, error;
  try {
    r = calculateFu(fuForm);
  } catch (e) {
    error = e.message;
  }
  const choices = (key, values) =>
    `<div class="choice-row">${values.map(([v, label]) => `<button data-fu-key="${key}" data-fu-value='${JSON.stringify(v)}' class="${fuForm[key] === v ? "selected" : ""}" aria-pressed="${fuForm[key] === v}">${label}</button>`).join("")}</div>`;
  $("#fu").innerHTML =
    `<div class="fu-summary fu-result" aria-live="polite">${r ? `<div><strong>${r.fu}符</strong><p>${r.raw}符 · ${fuForm.special === "normal" ? "向上取整" : "固定符数"}</p></div><button id="use-fu" class="primary">用这个符数查点</button>` : esc(error)}</div><div class="grid"><div class="card"><div class="between"><h2>选择牌型</h2><button class="text-button" id="reset-fu">重置算符</button></div>${choices(
      "method",
      [
        ["ron", "荣和"],
        ["tsumo", "自摸 +2符"],
      ],
    )}${choices("closed", [
      [true, fuForm.method === "ron" ? "门前清荣和 +10符" : "门前清"],
      [false, "副露"],
    ])}${choices("special", [
      ["normal", "普通牌型"],
      ["chiitoitsu", "七对子 25符"],
      ["pinfu", fuForm.method === "tsumo" ? "平和自摸 20符" : "平和荣和 30符"],
    ])}${
      fuForm.special === "normal"
        ? `<h3>雀头（对子）</h3>${choices("pair", [
            [0, `${pairDiagramSvg(0)}<span>非役牌 +0符</span>`],
            [2, `${pairDiagramSvg(2)}<span>役牌 +2符</span>`],
            [4, `${pairDiagramSvg(4)}<span>连风（自风＋场风） +4符</span>`],
          ])}<h3>听牌形</h3>${choices("wait", [
            [0, `${waitDiagramSvg(0)}<span>两面 / 双碰 +0符</span>`],
            [2, `${waitDiagramSvg(2)}<span>边张 / 嵌张 / 单骑 +2符</span>`],
          ])}<h3>刻子与杠子</h3>${fuForm.melds
            .map(
              (m, i) =>
                `<div class="fu-meld"><h3>第${i + 1}组</h3><div class="choice-grid meld-grid">${[
                  ["openTriplet", "明刻 2/4符"],
                  ["closedTriplet", "暗刻 4/8符"],
                  ["openKan", "明杠 8/16符"],
                  ["closedKan", "暗杠 16/32符"],
                ]
                  .map(
                    ([value, label]) =>
                      `<button class="meld-btn${m.type === value ? " selected" : ""}" data-meld="${i}" data-value="${value}" aria-pressed="${m.type === value}">${meldDiagramSvg(value, m.terminal)}<span>${label}</span></button>`,
                  )
                  .join(
                    "",
                  )}</div><div class="choice-row"><button data-terminal="${i}" data-value="false" class="${!m.terminal ? "selected" : ""}" aria-pressed="${!m.terminal}">中张 · 二至八</button><button data-terminal="${i}" data-value="true" class="${m.terminal ? "selected" : ""}" aria-pressed="${m.terminal}">幺九牌／字牌</button><button data-remove="${i}">移除这组</button></div></div>`,
            )
            .join(
              "",
            )}<button id="add-meld" ${fuForm.melds.length === 4 ? "disabled" : ""}>添加刻子 / 杠子</button>`
        : ""
    }</div><div class="card"><h2>符数明细</h2>${r ? `${r.items.map((x) => `<div class="line"><span>${x.label}</span><strong>+${x.value}符</strong></div>`).join("")}` : esc(error)}</div></div>`;
  $("#reset-fu").onclick = () => {
    fuForm = defaultFu();
    redrawChoice($("#reset-fu"), renderFu);
  };
  $("#fu")
    .querySelectorAll("[data-fu-key]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          fuForm[b.dataset.fuKey] = JSON.parse(b.dataset.fuValue);
          redrawChoice(b, renderFu);
        }),
    );
  $("#fu")
    .querySelectorAll("[data-meld]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          fuForm.melds[Number(b.dataset.meld)].type = b.dataset.value;
          if (["openTriplet", "openKan"].includes(b.dataset.value))
            fuForm.closed = false;
          redrawChoice(b, renderFu);
        }),
    );
  $("#fu")
    .querySelectorAll("[data-terminal]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          fuForm.melds[Number(b.dataset.terminal)].terminal = JSON.parse(
            b.dataset.value,
          );
          redrawChoice(b, renderFu);
        }),
    );
  $("#fu")
    .querySelectorAll("[data-remove]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          fuForm.melds.splice(Number(b.dataset.remove), 1);
          renderFu();
        }),
    );
  const add = $("#add-meld");
  if (add)
    add.onclick = () => {
      if (fuForm.melds.length < 4) {
        fuForm.closed = false;
        fuForm.melds.push({ type: "openTriplet", terminal: false });
      }
      renderFu();
      const newMeld = document.querySelector(".fu-meld:last-of-type");
      newMeld?.scrollIntoView({ block: "nearest" });
      newMeld?.querySelector("button")?.focus({ preventScroll: true });
    };
  const use = $("#use-fu");
  if (use)
    use.onclick = () => {
      quick.fu = r.fu;
      quick.yakuman = 0;
      quick.method = fuForm.method;
      quick.han = Math.max(
        quick.han,
        r.fu === 25 ? (fuForm.method === "tsumo" ? 3 : 2) : r.fu === 20 ? 2 : 1,
      );
      tab("quick");
      renderQuick();
    };
}
$("#me-tab").onclick = () => showHistory();
$("#account").onclick = () => showProfile();

function openReview(id, index) {
  task(async () => {
    historyScroll = window.scrollY;
    const data = await api("/api/rooms/" + id);
    remember(data, false);
    tab("room");
    if (index != null) {
      const entry = $("#hand-" + index);
      if (entry) {
        entry.open = true;
        entry.querySelector("summary").focus({ preventScroll: true });
        entry.scrollIntoView({ block: "center" });
      } else notice("该局已撤回，请返回战绩刷新");
    }
  });
}

function plotReview(model) {
  const { points, zero } = model;
  const host = $("#review-plot");
  if (!points.length) {
    host.innerHTML = '<p class="empty">当前筛选范围内没有可显示的走势。</p>';
    return;
  }
  const single = points.length === 1;
  const coords = single
    ? `M0 ${zero} L50 ${points[0].y}`
    : "M0 " + zero + points.map((v) => " L" + v.x + " " + v.y).join("");
  const fillPath = single
    ? ""
    : `<path d="${coords} L100 100 L0 100Z" fill="url(#wash)"/>`;
  host.innerHTML = `<div class="plot-area" role="slider" aria-label="累计净点走势，左右方向键选取记录" aria-valuemin="1" aria-valuemax="${points.length}" tabindex="0">
    <svg stroke="none" class="trend-ink" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
    <path d="M0 25H100 M0 50H100 M0 75H100" class="plot-grid"/>
    ${fillPath}
    <path d="M0 ${zero}H100" class="trend-zero"/>
    <path d="${coords}" class="trend-line"/></svg>
    <span class="plot-axis top">${model.peak}</span><span class="plot-axis bottom">${model.peak === model.low ? "" : model.low}</span>
    <i class="plot-cursor"></i><i class="plot-dot"></i></div>
    <div class="plot-dates"><span>${esc(model.startLabel)}</span><span>${esc(model.endLabel)}</span></div>
    <button id="inspect-point" aria-live="polite"><span></span><b></b><span class="chevron">›</span></button>`;
  const area = host.firstElementChild,
    inspect = $("#inspect-point");
  let current;
  function select(i) {
    current = Math.min(points.length - 1, Math.max(0, i));
    const v = points[current];
    area.style.setProperty("--x", v.x + "%");
    area.style.setProperty("--y", v.y + "%");
    area.setAttribute("aria-valuenow", current + 1);
    area.setAttribute(
      "aria-valuetext",
      v.at + " " + v.label + " " + v.title + " 累计" + v.total,
    );
    inspect.firstElementChild.textContent =
      (v.at.startsWith(currentMonth().slice(0, 4))
        ? v.at.slice(5, 10)
        : v.at.slice(0, 10)) +
      "  " +
      v.label +
      " · " +
      v.title;
    inspect.querySelector("b").textContent = v.change;
    inspect.querySelector("b").className = tone(v.delta);
    $("#trend-total").textContent = v.total;
    $("#trend-total").className = tone(v.value);
    $("#trend-scope").textContent =
      current === points.length - 1
        ? "累计净点数"
        : "第 " + (current + 1) + (filters.byHand ? " 笔" : " 场") + " · 累计";
  }
  function locate(e) {
    const rect = area.getBoundingClientRect();
    select(
      Math.round(((e.clientX - rect.left) / rect.width) * points.length) - 1,
    );
  }
  area.onpointerdown = (e) => {
    area.setPointerCapture(e.pointerId);
    locate(e);
  };
  area.onpointermove = (e) => {
    if (area.hasPointerCapture(e.pointerId)) locate(e);
  };
  area.onkeydown = (e) => {
    const next = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: points.length - 1,
    }[e.key];
    if (next != null) {
      e.preventDefault();
      select(next);
    }
    if (e.key === "Enter") inspect.click();
  };
  inspect.onclick = () => openReview(points[current].id, points[current].index);
  select(filters.point ?? points.length - 1);
  area.addEventListener("pointerup", () => {
    filters.point = current;
  });
  area.addEventListener("keydown", () => {
    filters.point = current;
  });
}
function handButton(v) {
  return `<button class="play-line" data-history-room="${esc(v.id)}" ${v.index == null ? "" : 'data-index="' + v.index + '"'}><span>${esc(v.label)}<small>${esc(filters.range === "all" ? v.at.slice(0, 10) : v.at.slice(5))}</small></span><span><b>${esc(v.title)}</b><small>${esc(v.note)}</small></span><span><b class="${tone(v.delta)}">${v.change}</b><small>累计 ${v.total}</small></span></button>`;
}

function showHistory(restore = false) {
  task(async () => {
    tab("me");
    await renderMe();
    if (restore) window.scrollTo(0, historyScroll);
  });
}
function tone(value) {
  return value > 0 ? "positive" : value < 0 ? "negative" : "muted";
}
function gameButton(g, recent = false) {
  const key = recent ? "data-open" : "data-history-room";
  const lengthLabel =
    g.rounds === 1 ? "东风" : g.rounds === 2 ? "半庄" : "";
  return `<button class="${recent ? "recent-game" : "history-game"}" ${key}="${esc(g.id)}" data-live="${!g.finished}">
    <span class="place ${g.rank === 1 ? "first" : ""}">${g.rank ? g.rank + "位" : g.finished ? "结束" : recent ? "继续" : "查看"}</span>
    <span class="game-copy"><span class="game-time" title="${esc(g.state)}">${esc(g.date.startsWith(currentMonth().slice(0, 4)) ? g.date.slice(5) : g.date) + " "}${esc(g.time)}　${g.players === 3 ? "三麻" : "四麻"}${lengthLabel ? "·" + lengthLabel : ""} · ${g.hands}局${g.penalties ? " · 罚付" + g.penalties + "次" : ""}${recent && g.finished ? "" : " · " + esc(g.state.split(" · ")[0])}${g.reviewCount ? `<b class="negative"> · 待核对 ${g.reviewCount} 局</b>` : ""}</span><span class="names" title="${esc(g.namesText)}">${esc(g.namesText)}</span></span>
    <strong class="${tone(g.net)}">${g.netText}</strong><span class="chevron" aria-hidden="true">›</span></button>`;
}
const editProfileButton = `<button id="edit-profile" aria-haspopup="dialog">
<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>改昵称</button>`;
function showProfile() {
  tab("profile");
  renderProfile();
}
function renderProfile() {
  $("#login")?.replaceChildren();
  const host = $("#profile");
  const selected = document.documentElement.dataset.theme || "ink";
  const choices = window.RIICHI_THEMES || [
    { id: "ink", name: "松间水墨", note: "宣纸 · 松绿" },
    { id: "gemini", name: "Google 浅白", note: "纯白 · 谷歌蓝" },
    { id: "claude", name: "Claude", note: "象牙纸 · 陶土" },
    { id: "linear", name: "Linear", note: "深空夜 · 紫蓝" },
    { id: "supabase", name: "Supabase", note: "夜翠桌 · 翡翠" },
  ];
  host.innerHTML = `<div class="between page-heading profile-heading">
      <button type="button" id="profile-back" class="text-button">‹ 返回</button>
      <h1 class="ledger-title">我的</h1>
      <span class="profile-spacer" aria-hidden="true"></span>
    </div>
    <section class="profile-band" aria-label="个人资料">
      ${
        user
          ? `<div class="band-head"><h2>账号</h2><small class="muted">所有牌桌同步此昵称</small></div><div class="identity-line"><div class="identity-user"><span class="avatar-badge" aria-hidden="true">${esc(user.name.slice(0, 1))}</span><div><b>${esc(user.name)}</b><small class="muted">本机已登录</small></div></div>${editProfileButton}</div>`
          : `<div id="profile-login"></div>`
      }
    </section>
    <section class="profile-band" aria-label="界面主题">
      <div class="band-head"><h2>${metricIconSvg("palette")}<span>界面主题</span></h2><p id="theme-status" class="muted" role="status">点选即刻切换，保存于本机</p></div>
      <div class="theme-options">${choices
        .map(
          ({ id, name, note }) => `
        <button type="button" data-set-theme="${id}" aria-pressed="${selected === id}" aria-label="${name}">
          ${themePreviewSvg(id)}
          <span class="theme-caption">${name}<small>${note}</small></span>
        </button>`,
        )
        .join("")}</div>
    </section>`;
  $("#profile-back").onclick = () => {
    const dest = previousTab === "profile" ? "room" : previousTab;
    if (dest === "me") {
      if ($("#me").childElementCount) tab("me");
      else showHistory();
    } else {
      tab(dest);
      if (dest === "room") renderRoom();
      else if (dest === "fu") renderFu();
      else if (dest === "quick") renderQuick();
    }
  };
  if (user) {
    $("#edit-profile").onclick = openEditProfile;
  } else {
    mountAccountName($("#profile-login"), { api, changed: accountNameChanged });
  }
}
function openEditProfile() {
  if (!user) return;
  modal({ title: "修改昵称", body: '<div id="edit"></div>' });
  mountAccountName($("#edit"), {
    name: user.name,
    api,
    changed: accountNameChanged,
  });
}
function renderRankBlock(title, pack) {
  if (!pack.total) return "";
  return `<div class="rank-section">
    <div class="rank-visual-row">
      ${rankDonutSvg(pack.bars, pack.avg)}
      <div class="rank-detail-col">
        <div class="rank-head"><span>${title}（${pack.total} 场）</span><span>一位 <b>${pack.firstRate}</b> · 连对 <b>${pack.top2Rate}</b> · 避末 <b>${pack.lastAvoidRate}</b></span></div>
        <div class="rank-bar-track">${pack.bars.map((b) => (b.count ? `<span class="rank-seg-${b.place}" data-pct="${b.pct}" title="${b.label} ${b.count}场 (${b.pct}%)"></span>` : "")).join("")}</div>
        <div class="rank-legend">${pack.bars.map((b) => `<span><i class="rank-seg-${b.place}"></i>${b.label} <b>${b.count}</b> (${b.pct}%)</span>`).join("")}</div>
      </div>
    </div>
  </div>`;
}
function parseRatePct(text) {
  const m = String(text ?? "").match(/(\d+(?:\.\d+)?)%/);
  return m ? Math.min(100, Math.max(0, Number(m[1]))) : null;
}
async function renderMe(cachedGames) {
  const me = $("#me");
  if (!user) {
    $("#profile-login")?.replaceChildren();
    me.innerHTML = `<div class="between page-heading guest-heading"><h1 class="ledger-title">战绩</h1></div>
      <p class="muted guest-prompt">登录后查看过去的牌桌、走势与多维分析。</p><div id="login"></div>`;
    mountAccountName($("#login"), { api, changed: accountNameChanged });
    return;
  }
  const games = cachedGames ?? (await api("/api/rooms?review=1"));
  past = games;
  if (!filters.initialized && games.length) {
    if (
      !games.some((g) =>
        localStamp(g.updatedAt ?? null).startsWith(filters.month),
      )
    ) {
      filters.range = "all";
      filters.all = true;
    }
    filters.initialized = true;
  }
  // Collect frequent peers across all user games for 1-tap filter chips.
  const peerFreq = new Map();
  for (const g of games) {
    (g.names || []).forEach((name, idx) => {
      if (idx === g.mySeat || !name || name === "空位") return;
      peerFreq.set(name, (peerFreq.get(name) || 0) + 1);
    });
  }
  const topPeers = [...peerFreq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([name]) => name);

  me.innerHTML = `<div class="between page-heading me-header"><h1 class="ledger-title">战绩</h1></div>
    <section class="filter-dock" aria-label="战绩筛选">
      <div class="filter-toolbar">
        <div class="seg-group time-pills">
          <button type="button" data-range="month">按月</button>
          <button type="button" data-range="30d">近30天</button>
          <button type="button" data-range="90d">近90天</button>
          <button type="button" data-range="all">全部</button>
        </div>
        <div class="month-nav-inline" id="month-nav">
          <button type="button" data-step="-1" aria-label="上个月">‹</button>
          <button type="button" id="stats-month" aria-label="选择月份"></button>
          <button type="button" data-step="1" aria-label="下个月">›</button>
        </div>
        <span class="filter-sep" aria-hidden="true"></span>
        <div class="seg-group players-pills">
          <button type="button" data-players="0">全部桌型</button>
          <button type="button" data-players="4">${tableModeSvg(4)}<span>四麻</span></button>
          <button type="button" data-players="3">${tableModeSvg(3)}<span>三麻</span></button>
        </div>
        <button type="button" id="refine" class="filter-refine-btn" aria-controls="search-tools">${metricIconSvg("filter")}<span>更多筛选</span></button>
      </div>
      <div id="search-tools" hidden>
        <div class="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg><input id="search" type="search" aria-label="搜索牌友" placeholder="搜牌友，多人用空格分隔" value="${esc(filters.query)}"></div>
        ${topPeers.length ? `<div class="peer-quick-chips"><small>常打牌友</small>${topPeers.map((n) => `<button type="button" data-quick-peer="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : ""}
        <div class="filters">
          <div class="choice-row">
            <button type="button" data-rounds="0">全部场长</button>
            <button type="button" data-rounds="2">半庄</button>
            <button type="button" data-rounds="1">东风</button>
          </div>
          <div class="choice-row">
            <button type="button" data-status="active">未结束</button>
            <button type="button" data-status="finished">已结束</button>
          </div>
        </div>
      </div>
      <div id="active-filter-bar" class="filter-summary-bar" hidden><span id="group-result" role="status"></span><button type="button" id="clear">清除筛选</button></div>
    </section>
    <div class="review-grid"><aside>
    <div class="card performance">
      <div class="analysis-tabs" role="tablist" aria-label="战绩分析维度">
        <button type="button" data-atab="trend">${metricIconSvg("trend")}<span>走势与顺位</span></button>
        <button type="button" data-atab="combat">${metricIconSvg("combat")}<span>攻防与打点</span></button>
        <button type="button" data-atab="peers">${metricIconSvg("peers")}<span>牌友交锋</span></button>
      </div>
      <div id="panel-trend">
        <div class="between">
          <button class="trend-figure" id="collapse-trend" aria-controls="review-plot" aria-expanded="true">
            <small id="trend-scope">累计净点数</small>
            <div class="trend-meta-row"><strong id="trend-total"></strong><span id="trend-avg" class="trend-sub-badge"></span></div>
          </button>
          <div class="switch-view"><button type="button" data-view="table">逐场</button><button type="button" data-view="hand">逐局</button></div>
        </div>
        <div id="review-plot"></div>
        <div id="rates"></div>
        <div id="rank-bars"></div>
      </div>
      <div id="panel-combat" hidden></div>
      <div id="panel-peers" hidden></div>
    </div></aside>
    <section class="card game-history">
      <div class="between log-tools">
        <h2 id="list-heading">对局历史记录</h2>
        <small id="count" role="status"></small>
      </div>
      <div id="focus-plays" hidden>
        <button type="button" data-focus="">全部</button>
        <button type="button" data-focus="win">和牌</button>
        <button type="button" data-focus="loss">放铳</button>
        <button type="button" data-focus="paid">被自摸</button>
        <button type="button" data-focus="reach">立直</button>
        <button type="button" data-focus="mangan">满贯+</button>
        <button type="button" data-focus="draw">流局</button>
      </div>
      ${games.some((g) => g.reviewCount) ? `<button id="review" class="warning" data-status="review">立直与听牌不一致 · 查看全部 ${games.filter((g) => g.reviewCount).length} 桌待核对记录</button>` : ""}
      <div id="games"></div>
    </section></div>`;

  const showFilters = () => {
    $("#search-tools").hidden = !filters.refine;
    $("#refine").setAttribute("aria-expanded", String(!!filters.refine));
    const extras =
      (filters.query.trim() ? 1 : 0) +
      (filters.rounds ? 1 : 0) +
      (filters.status ? 1 : 0);
    $("#refine span").textContent = filters.refine
      ? "收起"
      : extras
        ? `筛选 (${extras})`
        : "更多筛选";
    $("#refine").classList.toggle("active", extras > 0);
  };
  $("#refine").onclick = () => {
    filters.refine = !filters.refine;
    showFilters();
  };

  $("#stats-month").onclick = () => {
    const months = [
      ...new Set([
        currentMonth(),
        ...games
          .map((g) => localStamp(g.updatedAt ?? null).slice(0, 7))
          .filter(Boolean),
      ]),
    ]
      .sort()
      .reverse();
    modal({
      title: "选择月份",
      body:
        '<div class="choice-grid">' +
        `<button data-month="__all__" aria-pressed="${filters.range === "all"}">全部月份</button>` +
        months
          .map(
            (month) =>
              `<button data-month="${month}" aria-pressed="${filters.range === "month" && month === filters.month}">${month}</button>`,
          )
          .join("") +
        "</div>",
    });
    document.querySelectorAll("[data-month]").forEach(
      (b) =>
        (b.onclick = () => {
          const val = b.dataset.month;
          $("#modal").close();
          if (val === "__all__") change({ range: "all", all: true });
          else change({ month: val, range: "month", all: false });
        }),
    );
  };

  me.querySelectorAll("[data-step]").forEach(
    (b) =>
      (b.onclick = () => {
        const [y, m] = filters.month.split("-");
        const nextMonth = new Date(
          Date.UTC(+y, +m - 1 + Number(b.dataset.step), 1),
        )
          .toISOString()
          .slice(0, 7);
        change({ month: nextMonth, range: "month", all: false });
      }),
  );

  const refresh = () => {
    const [y, m] = filters.month.split("-");
    const days =
      filters.range === "30d" ? 30 : filters.range === "90d" ? 90 : 0;
    const rows = gameRows(games, {
      ...filters,
      month: filters.range === "month" ? filters.month : "",
      days,
    });
    const model = reviewModel(rows, filters.byHand, filters.focus);
    showFilters();

    me.querySelectorAll("[data-range]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.range === filters.range)),
    );
    $("#month-nav").hidden = filters.range !== "month";
    $("#stats-month").textContent = y + "年" + Number(m) + "月 ⌄";
    me.querySelector('[data-step="1"]').disabled =
      filters.month >= currentMonth();
    me.querySelectorAll("[data-players]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.players) === filters.players),
      ),
    );
    me.querySelectorAll("[data-rounds]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.rounds) === filters.rounds),
      ),
    );
    me.querySelectorAll("[data-status]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.status === filters.status),
      ),
    );
    const terms = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    me.querySelectorAll("[data-quick-peer]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(terms.includes(b.dataset.quickPeer.toLowerCase())),
      ),
    );

    const hasFilter = !!(
      filters.query.trim() ||
      filters.players ||
      filters.rounds ||
      filters.status
    );
    const summaryText = groupResult(rows);
    $("#active-filter-bar").hidden = !hasFilter;
    $("#group-result").textContent =
      summaryText || `已筛选 · 命中 ${rows.length} 场`;

    // Analysis tabs
    me.querySelectorAll("[data-atab]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.atab === filters.analysisTab),
      ),
    );
    $("#panel-trend").hidden = filters.analysisTab !== "trend";
    $("#panel-combat").hidden = filters.analysisTab !== "combat";
    $("#panel-peers").hidden = filters.analysisTab !== "peers";

    // Tab 1: Trend & Ranks
    me.querySelectorAll("[data-view]").forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.view === "hand") === filters.byHand),
      ),
    );
    $("#trend-scope").textContent = "累计净点数";
    $("#trend-total").textContent = model.total;
    $("#trend-total").className = tone(model.net);
    $("#trend-avg").textContent = model.tables
      ? `${model.tables} 场 ${model.count} 局 · 场均 ${model.avgNet}`
      : "";
    $("#review-plot").hidden = !!filters.compact;
    $("#rates").hidden = !!filters.compact;
    $("#collapse-trend").setAttribute(
      "aria-expanded",
      String(!filters.compact),
    );
    if (!filters.compact) plotReview(model);
    else {
      $("#trend-scope").textContent = "展开走势";
      $("#review-plot").replaceChildren();
    }
    $("#collapse-trend").onclick = () => {
      filters.compact = !filters.compact;
      filters.point = null;
      refresh();
    };
    $("#rates").innerHTML = model.stats
      .map(([title, value, caption]) => {
        const pct = parseRatePct(value);
        return `<div><small>${title}</small><b>${value}</b>${pct != null ? `<span class="micro-track"><i class="micro-fill" data-pct="${pct}"></i></span>` : ""}<small>${caption}</small></div>`;
      })
      .join("");
    const rs = model.rankSummary;
    $("#rank-bars").innerHTML = rs.mixed
      ? renderRankBlock("四麻顺位", rs.p4) + renderRankBlock("三麻顺位", rs.p3)
      : renderRankBlock(
          rs.p3.total && !rs.p4.total ? "三麻顺位分布" : "顺位分布",
          rs.active,
        );

    // Tab 2: Combat & Tiers
    const cb = model.combat;
    const metricGrid = (items) =>
      `<div class="combat-grid">${items
        .map((x) => {
          const pct = parseRatePct(x.value);
          return `<div class="combat-cell"><small>${x.label}</small><b>${x.value}</b>${pct != null ? `<span class="micro-track"><i class="micro-fill" data-pct="${pct}"></i></span>` : ""}<small>${x.sub}</small></div>`;
        })
        .join("")}</div>`;
    const dc = cb.dealerVsChild;
    const dWin = parseRatePct(dc.dealer.winRate) ?? 0;
    const cWin = parseRatePct(dc.child.winRate) ?? 0;
    const dDeal = parseRatePct(dc.dealer.dealinRate) ?? 0;
    const cDeal = parseRatePct(dc.child.dealinRate) ?? 0;
    $("#panel-combat").innerHTML = model.count
      ? `<div class="combat-block"><h3>${metricIconSvg("attack")}<span>进攻效率</span></h3>${metricGrid(cb.attack)}</div>
         <div class="combat-block"><h3>${metricIconSvg("defense")}<span>防守与控场</span></h3>${metricGrid(cb.defense)}</div>
         <div class="combat-block"><h3>${metricIconSvg("riichi")}<span>立直专项</span></h3>${metricGrid(cb.riichi)}</div>
         ${
           cb.tierTotal
             ? `<div class="combat-block"><h3>和牌打点分布（${cb.tierTotal} 次）</h3><div class="tier-list">${cb.tiers.map((t) => `<div class="tier-row"><span>${t.label}</span><div class="tier-track"><div class="tier-fill" data-pct="${t.pct}"></div></div><span class="tier-val">${t.count} (${t.pct}%)</span></div>`).join("")}</div></div>`
             : ""
         }
         ${
           dc.hasData
             ? `<div class="combat-block"><h3>庄闲表现对比</h3><div class="dealer-compare">
                <div class="dealer-col">
                  <div class="dealer-head">${windTile("東")}<strong>坐庄</strong><small>${dc.dealer.hands} 局 · 最长 ${dc.dealer.maxStreak} 连</small></div>
                  <div class="cmp-row"><span>和牌率</span><b>${dc.dealer.winRate}</b><div class="micro-track"><i class="micro-fill" data-pct="${dWin}"></i></div></div>
                  <div class="cmp-row"><span>放铳率</span><b>${dc.dealer.dealinRate}</b><div class="micro-track"><i class="micro-fill is-neg" data-pct="${dDeal}"></i></div></div>
                  <div class="cmp-row"><span>局均收支</span><b>${dc.dealer.avgDelta}</b></div>
                </div>
                <div class="dealer-col">
                  <div class="dealer-head">${windTile("南")}<strong>闲家</strong><small>${dc.child.hands} 局</small></div>
                  <div class="cmp-row"><span>和牌率</span><b>${dc.child.winRate}</b><div class="micro-track"><i class="micro-fill" data-pct="${cWin}"></i></div></div>
                  <div class="cmp-row"><span>放铳率</span><b>${dc.child.dealinRate}</b><div class="micro-track"><i class="micro-fill is-neg" data-pct="${cDeal}"></i></div></div>
                  <div class="cmp-row"><span>局均收支</span><b>${dc.child.avgDelta}</b></div>
                </div>
              </div></div>`
             : ""
         }
         ${cb.chomboCount ? `<small>含诈胡罚付 ${cb.chomboCount} 次（净变动 ${signed(cb.chomboNet)} 点），计入净点不计局数。</small>` : ""}`
      : '<p class="empty">当前筛选范围内暂无对局数据。</p>';

    // Tab 3: Peers & Direct Ron Matchups
    const sortedPeers = [...model.peers].sort((a, b) =>
      filters.peerSort === "direct"
        ? b.directNet - a.directNet || b.net - a.net
        : filters.peerSort === "hands"
          ? b.hands - a.hands || b.net - a.net
          : b.net - a.net || a.name.localeCompare(b.name),
    );
    const maxPeerAbs = Math.max(
      1,
      ...sortedPeers.map((p) => Math.abs(p.net || 0)),
    );
    const hl = (icon, label, item, field) =>
      `<div class="peer-hl-cell"><small class="hl-label">${metricIconSvg(icon)}<span>${label}</span></small>${
        item
          ? `<b>${esc(item.name)}</b><span class="${tone(item[field])}">${signed(item[field])}</span>`
          : '<b>暂无</b><span class="muted">—</span>'
      }</div>`;
    $("#panel-peers").innerHTML = model.peers.length
      ? `<div class="peer-highlights">
           ${hl("best", "同桌带福之人", model.bestPeer, "net")}
           ${hl("worst", "同桌带负之人", model.worstPeer, "net")}
           ${hl("prey", "直接荣和净赚", model.preyPeer, "directNet")}
           ${hl("nemesis", "直接放铳克星", model.nemesisPeer, "directNet")}
         </div>
         <div class="peer-sort-bar">
           <button type="button" data-peer-sort="net" aria-pressed="${filters.peerSort === "net"}">按同桌净点</button>
           <button type="button" data-peer-sort="direct" aria-pressed="${filters.peerSort === "direct"}">按直接荣和</button>
           <button type="button" data-peer-sort="hands" aria-pressed="${filters.peerSort === "hands"}">按同桌局数</button>
         </div>
         <small class="muted">点击任意牌友可直接筛选共同牌桌与走势。</small>
         <div>${sortedPeers
           .map((p) => {
             const barPct = Math.max(
               4,
               Math.round((Math.abs(p.net) / maxPeerAbs) * 100),
             );
             return `<button type="button" class="peer-row-btn" data-filter-peer="${esc(p.name)}">
                 <span><b>${esc(p.name)}</b><small>${p.tables} 场 · ${p.hands} 局</small></span>
                 <span class="peer-direct">
                   <span>荣 ${p.ronWins} : 铳 ${p.ronLosses}</span>
                   <span class="peer-bar-track"><i class="peer-bar-fill ${p.net >= 0 ? "is-pos" : "is-neg"}" data-pct="${barPct}"></i></span>
                   <small class="${tone(p.directNet)}">直击 ${p.directText}</small>
                 </span>
                 <span class="peer-net ${tone(p.net)}">${p.netText}<small>同桌净点</small></span>
               </button>`;
           })
           .join("")}</div>`
      : '<p class="empty">当前筛选范围内暂无同桌牌友数据。</p>';
    me.querySelectorAll("[data-pct]").forEach((el) => {
      el.style.width = el.dataset.pct + "%";
    });
    $("#panel-peers")
      .querySelectorAll("[data-peer-sort]")
      .forEach((b) => {
        b.onclick = () => {
          filters.peerSort = b.dataset.peerSort;
          refresh();
        };
      });
    $("#panel-peers")
      .querySelectorAll("[data-filter-peer]")
      .forEach((b) => {
        b.onclick = () => {
          const name = b.dataset.filterPeer;
          $("#search").value = name;
          change({ query: name, refine: true, analysisTab: "trend" });
        };
      });

    // List Panel
    const visible = filters.byHand ? model.entries : rows;
    $("#list-heading").textContent = filters.byHand ? "逐局记录" : "对局历史记录";
    $("#focus-plays").hidden = !filters.byHand;
    me.querySelectorAll("[data-focus]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.focus === filters.focus)),
    );
    const scopeLabel =
      filters.range === "all"
        ? "全部"
        : filters.range === "30d"
          ? "近30天"
          : filters.range === "90d"
            ? "近90天"
            : filters.month;
    $("#count").textContent = filters.byHand
      ? `${scopeLabel} · ${visible.length} 条`
      : `${scopeLabel} · ${rows.length} 场`;

    $("#games").innerHTML =
      visible
        .slice(0, filters.limit)
        .map((g) => (filters.byHand ? handButton(g) : gameButton(g)))
        .join("") ||
      (games.length
        ? `<div class="empty">${filters.byHand ? "没有符合条件的记录。" : "没有符合条件的牌桌。"}${filters.range !== "all" ? '<button class="text-button" id="widen">跨月查找</button>' : ""}</div>`
        : '<div class="empty">还没有牌桌。<button class="text-button" id="first-game">去开桌</button></div>');
    if ($("#widen"))
      $("#widen").onclick = () => change({ range: "all", all: true });
    if ($("#first-game")) $("#first-game").onclick = () => task(goHome);
    if (visible.length > filters.limit) {
      const more = document.createElement("button");
      more.textContent = `再看 ${Math.min(16, visible.length - filters.limit)} ${filters.byHand ? "条" : "场"} · 还剩 ${visible.length - filters.limit} ${filters.byHand ? "条" : "场"}`;
      more.className = "more";
      more.onclick = () => {
        filters.limit += 16;
        refresh();
      };
      $("#games").append(more);
    }
    me.querySelectorAll("[data-history-room]").forEach(
      (b) =>
        (b.onclick = () => openReview(b.dataset.historyRoom, b.dataset.index)),
    );
  };

  const change = (values) => {
    Object.assign(filters, values, { limit: 16, point: null });
    filters.all = filters.range === "all";
    refresh();
  };
  me.querySelectorAll("[data-range]").forEach(
    (b) =>
      (b.onclick = () =>
        change({
          range: b.dataset.range,
          all: b.dataset.range === "all",
        })),
  );
  me.querySelectorAll("[data-atab]").forEach(
    (b) =>
      (b.onclick = () => {
        filters.analysisTab = b.dataset.atab;
        refresh();
      }),
  );
  me.querySelectorAll("[data-view]").forEach(
    (b) =>
      (b.onclick = () =>
        change({ byHand: b.dataset.view === "hand", focus: "" })),
  );
  me.querySelectorAll("[data-focus]").forEach(
    (b) => (b.onclick = () => change({ focus: b.dataset.focus })),
  );
  $("#search").oninput = (e) => change({ query: e.target.value });
  me.querySelectorAll("[data-quick-peer]").forEach(
    (b) =>
      (b.onclick = () => {
        const peer = b.dataset.quickPeer;
        const cur = filters.query.trim().split(/\s+/).filter(Boolean);
        const idx = cur.findIndex((t) => t.toLowerCase() === peer.toLowerCase());
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(peer);
        const next = cur.join(" ");
        $("#search").value = next;
        change({ query: next });
      }),
  );
  $("#clear").onclick = () => {
    $("#search").value = "";
    change({ query: "", players: 0, rounds: 0, status: "" });
  };
  me.querySelectorAll("[data-players]").forEach(
    (b) => (b.onclick = () => change({ players: Number(b.dataset.players) })),
  );
  me.querySelectorAll("[data-rounds]").forEach(
    (b) => (b.onclick = () => change({ rounds: Number(b.dataset.rounds) })),
  );
  me.querySelectorAll("[data-status]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.status === "review" && filters.status !== "review") {
          $("#search").value = "";
          change({
            range: "all",
            all: true,
            query: "",
            players: 0,
            rounds: 0,
            status: "review",
          });
        } else
          change({
            status: b.dataset.status === filters.status ? "" : b.dataset.status,
          });
      }),
  );
  refresh();
}
async function accountNameChanged(profile) {
  user = { name: profile.name };
  $("#account .nickname").textContent = user.name;
  $("#modal").close();
  past = await api("/api/rooms");
  const id = localStorage.getItem("riichi-room");
  if (id && past.some((g) => g.id === id))
    remember(await api("/api/rooms/" + id));
  else {
    room = null;
    localStorage.removeItem("riichi-room");
    renderRoom();
  }
  if (activeTab === "profile") renderProfile();
  await renderMe();
}
