import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { reviewEvents, gameRows } from "../src/score-history.js";
import { Store } from "../src/store.js";
import {
  computeSixAxisRadar,
  computeActivityCalendar,
  computePeerMatrix,
  buildPeerProfile,
} from "../src/stats-analytics.js";

function makeHand({
  hand = 0,
  honba = 0,
  dealer = 0,
  kind = "win",
  event,
  delta,
  createdAt = "2026-12-20T10:00:00Z",
}) {
  return {
    hand,
    honba,
    before: { dealer },
    kind,
    event,
    delta,
    createdAt,
  };
}

function makeRoomGame({
  id,
  players = 4,
  start = players === 3 ? 35000 : 25000,
  mySeat = 0,
  names = ["我", "半山", "青崖", "松风"].slice(0, players),
  history = [],
  finished = true,
  updatedAt = history.at(-1)?.createdAt || "2026-12-20T10:00:00Z",
}) {
  const scores = Array(players).fill(start);
  for (const h of history) {
    for (let s = 0; s < players; s++) {
      scores[s] += h.delta[s] || 0;
    }
  }
  const events = reviewEvents({ rules: { players }, history }, mySeat);
  return {
    id,
    players,
    rounds: 2,
    start,
    mySeat,
    names,
    scores,
    net: scores[mySeat] - start,
    hands: history.filter((h) => h.kind !== "finish" && h.kind !== "chombo").length,
    penalties: history.filter((h) => h.kind === "chombo").length,
    finished,
    events,
    updatedAt,
    createdAt: history[0]?.createdAt || updatedAt,
  };
}

test("computeSixAxisRadar: 正常计算本人、对手均值、指定牌友及边界归一化", () => {
  const g1 = makeRoomGame({
    id: "g1",
    history: [
      // Hand 0: 我坐庄立直荣和半山 12000
      makeHand({
        hand: 0,
        dealer: 0,
        event: {
          kind: "win",
          method: "ron",
          loser: 1,
          winners: [{ seat: 0, han: 5, fu: 30 }],
          riichi: [0],
        },
        delta: [12000, -12000, 0, 0],
        createdAt: "2026-12-20T04:00:00Z",
      }),
      // Hand 1: 我坐庄流局听牌连庄 (半山也听牌)
      makeHand({
        hand: 0,
        honba: 1,
        dealer: 0,
        kind: "draw",
        event: { kind: "draw", tenpai: [0, 1], riichi: [] },
        delta: [1500, 1500, -1500, -1500],
        createdAt: "2026-12-20T04:05:00Z",
      }),
      // Hand 2: 半山立直自摸 8000 (我未放铳)
      makeHand({
        hand: 1,
        dealer: 1,
        event: {
          kind: "win",
          method: "tsumo",
          winners: [{ seat: 1, han: 4, fu: 40 }],
          riichi: [1],
        },
        delta: [-2000, 8000, -4000, -2000],
        createdAt: "2026-12-20T04:10:00Z",
      }),
      // Hand 3: 青崖荣和松风 3900
      makeHand({
        hand: 2,
        dealer: 2,
        event: {
          kind: "win",
          method: "ron",
          loser: 3,
          winners: [{ seat: 2, han: 3, fu: 30 }],
        },
        delta: [0, 0, 3900, -3900],
        createdAt: "2026-12-20T04:15:00Z",
      }),
    ],
  });

  const radarAvg = computeSixAxisRadar([g1], "avg");
  assert.equal(radarAvg.self.axes.length, 6);
  assert.equal(radarAvg.baseline.label, "同桌对手均值");
  assert.equal(radarAvg.availablePeers.length, 3);
  assert.equal(radarAvg.self.hands, 4);

  const byId = Object.fromEntries(radarAvg.self.axes.map((a) => [a.id, a]));
  // Win rate: 1/4 = 25% -> between 22% (55) and 35% (100) => ~65
  assert.equal(byId.winRate.raw, "25%");
  assert.ok(byId.winRate.score >= 60 && byId.winRate.score <= 70);
  // Defense: 0/4 = 0% deal-in -> 100
  assert.equal(byId.defense.score, 100);
  assert.equal(byId.defense.raw, "放铳 0%");
  // Avg win: 12000 >= 10000 -> 100
  assert.equal(byId.avgWin.score, 100);
  // Dealer hold: 2/2 = 100% -> 100
  assert.equal(byId.dealerHold.score, 100);
  // Last avoid: rank 1 -> 100% -> 100
  assert.equal(byId.lastAvoid.score, 100);
  // Riichi: 1/1 win +12000 -> 100
  assert.equal(byId.riichi.score, 100);

  for (const ax of [...radarAvg.self.axes, ...radarAvg.baseline.axes]) {
    assert.ok(ax.score >= 0 && ax.score <= 100, `${ax.id} bounded`);
  }

  // Specific peer comparison
  const radarPeer = computeSixAxisRadar([g1], "半山");
  assert.equal(radarPeer.baseline.label, "半山");
  assert.equal(radarPeer.baseline.hands, 4);
  const peerById = Object.fromEntries(
    radarPeer.baseline.axes.map((a) => [a.id, a]),
  );
  // 半山 won 1/4, dealt in 1/4 (25% -> defense score 10), riichi 1/1 (+8000 -> 100)
  assert.equal(peerById.winRate.raw, "25%");
  assert.equal(peerById.defense.score, 10);
  assert.equal(peerById.riichi.score, 100);

  // None comparison
  const radarNone = computeSixAxisRadar([g1], "none");
  assert.equal(radarNone.baseline, null);
  assert.ok(radarAvg.archetype.length === 4);
});

test("computeSixAxisRadar: 空数据与零立直优雅降级", () => {
  const empty = computeSixAxisRadar([], "avg");
  assert.equal(empty.self.hands, 0);
  for (const ax of empty.self.axes) {
    assert.equal(ax.score, 0);
    assert.equal(ax.hasData, false);
    assert.equal(ax.raw, "样本不足");
  }

  const noRiichiGame = makeRoomGame({
    id: "nr",
    history: [
      makeHand({
        hand: 0,
        dealer: 1,
        event: {
          kind: "win",
          method: "ron",
          loser: 0,
          winners: [{ seat: 1, han: 2, fu: 30 }],
        },
        delta: [-2000, 2000, 0, 0],
      }),
    ],
  });
  const res = computeSixAxisRadar([noRiichiGame], "avg");
  const riichiAxis = res.self.axes.find((a) => a.id === "riichi");
  assert.equal(riichiAxis.score, 0);
  assert.equal(riichiAxis.raw, "样本不足");
  assert.equal(riichiAxis.hasData, false);
});

test("computeActivityCalendar: 上海时区归组、正负强度分级、连打与最值日统计", () => {
  // Now: 2026-12-27 20:00 Shanghai = 2026-12-27T12:00:00Z
  const now = Date.parse("2026-12-27T12:00:00Z");
  const games = [
    // 2026-12-26 23:30 Shanghai -> 2026-12-26 (+3000 -> level +1)
    { id: "d1", hands: 4, net: 3000, updatedAt: "2026-12-26T15:30:00Z" },
    // 2026-12-27 00:30 Shanghai -> 2026-12-27 (+18000 -> level +3)
    { id: "d2", hands: 8, net: 18000, updatedAt: "2026-12-26T16:30:00Z" },
    // 2026-12-25 18:00 Shanghai -> 2026-12-25 (-9000 -> level -2)
    { id: "d3", hands: 6, net: -9000, updatedAt: "2026-12-25T10:00:00Z" },
    // 2026-12-20 18:00 Shanghai -> 2026-12-20 (-22000 -> level -3)
    { id: "d4", hands: 8, net: -22000, updatedAt: "2026-12-20T10:00:00Z" },
    // Same day 2026-12-20 second game (+2000 -> net -20000 still -3)
    { id: "d5", hands: 4, net: 2000, updatedAt: "2026-12-20T12:00:00Z" },
  ];

  const cal = computeActivityCalendar(games, { weeks: 12, now });
  assert.equal(cal.today, "2026-12-27");
  assert.equal(cal.columns.length, 12);
  // Every column starts on Monday (dow=0) and ends on Sunday (dow=6)
  for (const col of cal.columns) {
    assert.equal(col.length, 7);
    assert.equal(new Date(col[0].date + "T00:00:00Z").getUTCDay(), 1);
    assert.equal(new Date(col[6].date + "T00:00:00Z").getUTCDay(), 0);
  }

  const byDate = new Map(cal.days.map((d) => [d.date, d]));
  assert.equal(byDate.get("2026-12-26").level, 1);
  assert.equal(byDate.get("2026-12-26").net, 3000);
  assert.equal(byDate.get("2026-12-27").level, 3);
  assert.equal(byDate.get("2026-12-27").net, 18000);
  assert.equal(byDate.get("2026-12-25").level, -2);
  assert.equal(byDate.get("2026-12-20").level, -3);
  assert.equal(byDate.get("2026-12-20").gamesCount, 2);
  assert.equal(byDate.get("2026-12-20").handsCount, 12);

  assert.equal(cal.activeDays, 4);
  assert.equal(cal.currentStreak, 3); // Dec 25, 26, 27
  assert.equal(cal.longestStreak, 3);
  assert.equal(cal.bestDay.date, "2026-12-27");
  assert.equal(cal.bestDay.net, 18000);
  assert.equal(cal.worstDay.date, "2026-12-20");
  assert.equal(cal.worstDay.net, -20000);
  assert.equal(cal.totalNet, -8000);
  assert.ok(cal.monthLabels.length >= 2);
});

test("computePeerMatrix & buildPeerProfile: 严格反对称性、双响核算与双人交锋档案", () => {
  const g1 = makeRoomGame({
    id: "m1",
    names: ["我", "半山", "青崖", "松风"],
    history: [
      // 我荣和半山 8000
      makeHand({
        hand: 0,
        dealer: 0,
        event: {
          kind: "win",
          method: "ron",
          loser: 1,
          winners: [{ seat: 0, han: 4, fu: 30 }],
        },
        delta: [8000, -8000, 0, 0],
        createdAt: "2026-12-10T10:00:00Z",
      }),
      // 双响：我和青崖同时荣和松风 (我+3900, 青崖+5200, 松风-9100)
      makeHand({
        hand: 1,
        dealer: 1,
        event: {
          kind: "win",
          method: "ron",
          loser: 3,
          winners: [
            { seat: 0, han: 3, fu: 30 },
            { seat: 2, han: 3, fu: 40 },
          ],
        },
        delta: [3900, 0, 5200, -9100],
        createdAt: "2026-12-10T10:10:00Z",
      }),
    ],
  });

  const g2 = makeRoomGame({
    id: "m2",
    names: ["我", "半山", "青崖", "松风"],
    history: [
      // 半山荣和我 12000
      makeHand({
        hand: 0,
        dealer: 1,
        event: {
          kind: "win",
          method: "ron",
          loser: 0,
          winners: [{ seat: 1, han: 5, fu: 30 }],
        },
        delta: [-12000, 12000, 0, 0],
        createdAt: "2026-12-12T10:00:00Z",
      }),
    ],
  });

  const matrix = computePeerMatrix([g1, g2], "我");
  assert.equal(matrix.players[0], "我");
  assert.equal(matrix.players.length, 4);

  // Check strict symmetry for EVERY pair (A, B)
  for (const a of matrix.players) {
    for (const b of matrix.players) {
      const ab = matrix.byName[a][b];
      const ba = matrix.byName[b][a];
      assert.equal(
        ab.directNet,
        ba.directNet === 0 ? 0 : -ba.directNet,
        `${a}<->${b} directNet`,
      );
      assert.equal(ab.ronWins, ba.ronLosses, `${a}<->${b} ronWins`);
      assert.equal(ab.sharedGames, ba.sharedGames, `${a}<->${b} sharedGames`);
      if (a !== b) {
        assert.equal(ab.rankWins + ba.rankWins, ab.sharedGames);
      }
    }
  }

  // Exact direct Ron values
  assert.equal(matrix.byName["我"]["半山"].directNet, -4000); // +8000 - 12000
  assert.equal(matrix.byName["半山"]["我"].directNet, 4000);
  assert.equal(matrix.byName["我"]["松风"].directNet, 3900);
  assert.equal(matrix.byName["青崖"]["松风"].directNet, 5200);
  assert.equal(matrix.byName["松风"]["青崖"].directNet, -5200);

  // Dual-player matchup profile
  const profile = buildPeerProfile([g1, g2], "半山");
  assert.equal(profile.sharedGames, 2);
  assert.equal(profile.sharedHands, 3);
  assert.equal(profile.directRonWon.count, 1);
  assert.equal(profile.directRonWon.points, 8000);
  assert.equal(profile.directRonLost.count, 1);
  assert.equal(profile.directRonLost.points, 12000);
  assert.equal(profile.directNet, -4000);
  assert.equal(profile.myTotalNet, 11900 - 12000);
  assert.equal(profile.peerTotalNet, -8000 + 12000);
  assert.equal(profile.myRankAhead, 1);
  assert.equal(profile.peerRankAhead, 1);
  assert.equal(profile.sharedTrend.length, 2);
  assert.equal(profile.sharedTrend[0].myCum, 11900);
  assert.equal(profile.sharedTrend[1].myCum, -100);
  assert.equal(profile.sharedTrend[0].peerCum, -8000);
  assert.equal(profile.sharedTrend[1].peerCum, 4000);
});

test("store.list & gameRows 兼容新增字段（deltas/dealerSeat/riichiSeats/tenpaiSeats/start/createdAt/date筛选）", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "riichi-p3-"));
  const store = new Store(path.join(dir, "test.db"));
  try {
    const a = store.session("测试甲");
    const b = store.session("测试乙");
    const c = store.session("测试丙");
    let room = store.create(a, { players: 3 });
    room = store.join(b, room.code);
    room = store.join(c, room.code);
    room = store.command(a, room.id, {
      version: room.version,
      nonce: "n-record-1",
      action: "record",
      event: {
        kind: "win",
        method: "ron",
        loser: 1,
        winners: [{ seat: 0, han: 3, fu: 30 }],
        riichi: [0, 2],
      },
    });
    room = store.command(a, room.id, {
      version: room.version,
      nonce: "n-record-2",
      action: "record",
      event: {
        kind: "draw",
        tenpai: [0, 1],
        riichi: [0],
      },
    });

    const list = store.list(a, true);
    assert.equal(list.length, 1);
    assert.equal(list[0].start, 35000);
    assert.ok(typeof list[0].createdAt === "string");
    assert.equal(list[0].events.length, 2);
    assert.deepEqual(list[0].events[0].deltas.length, 3);
    assert.equal(list[0].events[0].dealerSeat, 0);
    assert.deepEqual(list[0].events[0].riichiSeats, [0, 2]);
    assert.deepEqual(list[0].events[1].tenpaiSeats, [0, 1]);

    const rows = gameRows(list);
    assert.deepEqual(rows[0].scores, list[0].scores);
    assert.equal(rows[0].start, 35000);

    const exactDate = rows[0].date;
    assert.equal(gameRows(list, { date: exactDate }).length, 1);
    assert.equal(gameRows(list, { date: "1999-01-01" }).length, 0);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
