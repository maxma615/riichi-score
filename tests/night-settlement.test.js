import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  UMA_PRESETS,
  computeMinTransfers,
  groupNightSessions,
  nightKeyOf,
  settleNightGames,
} from "../src/night-settlement.js";

function makeGame(overrides = {}) {
  return {
    id: overrides.id || "g1",
    players: overrides.players ?? 4,
    rounds: overrides.rounds ?? 2,
    start: overrides.start ?? (overrides.players === 3 ? 35000 : 25000),
    hands: overrides.hands ?? 8,
    penalties: overrides.penalties ?? 0,
    finished: overrides.finished ?? true,
    names:
      overrides.names ??
      (overrides.players === 3
        ? ["松间月", "半山", "知夏"]
        : ["松间月", "半山", "知夏", "阿青"]),
    scores:
      overrides.scores ??
      (overrides.players === 3
        ? [48000, 34000, 23000]
        : [41200, 27800, 19500, 11500]),
    updatedAt: overrides.updatedAt ?? "2026-05-10T14:00:00.000Z", // 22:00 Shanghai
  };
}

describe("UMA_PRESETS", () => {
  it("defaults to raw first and exposes all 5 presets", () => {
    assert.equal(UMA_PRESETS.length, 5);
    assert.equal(UMA_PRESETS[0].id, "raw");
    assert.deepEqual(UMA_PRESETS[0].uma4, [0, 0, 0, 0]);
    assert.equal(UMA_PRESETS[0].oka, false);
    const ids = UMA_PRESETS.map((p) => p.id);
    assert.deepEqual(ids, ["raw", "5-15", "10-20", "10-30", "custom"]);
    const ml = UMA_PRESETS.find((p) => p.id === "10-30");
    assert.equal(ml.oka, true);
    assert.deepEqual(ml.uma4, [30, 10, -10, -30]);
    assert.deepEqual(ml.uma3, [30, 0, -30]);
  });
});

describe("nightKeyOf & groupNightSessions (05:00 AM Shanghai cutoff)", () => {
  it("groups 21:00 and next-day 04:30 Shanghai into the same night", () => {
    // 2026-05-10 21:30 Shanghai = 2026-05-10T13:30:00Z
    const evening = "2026-05-10T13:30:00.000Z";
    // 2026-05-11 04:59 Shanghai = 2026-05-10T20:59:00Z
    const lateNight = "2026-05-10T20:59:00.000Z";
    // 2026-05-11 05:00 Shanghai = 2026-05-10T21:00:00Z
    const nextMorning = "2026-05-10T21:00:00.000Z";

    assert.equal(nightKeyOf(evening), "2026-05-10");
    assert.equal(nightKeyOf(lateNight), "2026-05-10");
    assert.equal(nightKeyOf(nextMorning), "2026-05-11");
  });

  it("labels today, yesterday, and older nights properly and sorts newest-first", () => {
    // Now = 2026-05-11 01:30 Shanghai (= 2026-05-10T17:30:00Z) -> tonight key = 2026-05-10
    const now = Date.parse("2026-05-10T17:30:00.000Z");
    const games = [
      makeGame({ id: "old", updatedAt: "2026-05-05T14:00:00.000Z", hands: 8 }),
      makeGame({
        id: "tonight-1",
        updatedAt: "2026-05-10T13:00:00.000Z", // 21:00 Shanghai
        hands: 8,
      }),
      makeGame({
        id: "tonight-2",
        updatedAt: "2026-05-10T18:30:00.000Z", // 02:30 Shanghai next day
        hands: 6,
      }),
      makeGame({
        id: "yesterday",
        updatedAt: "2026-05-09T15:00:00.000Z", // 23:00 Shanghai previous day
        hands: 10,
      }),
    ];
    const sessions = groupNightSessions(games, now);
    assert.equal(sessions.length, 3);
    assert.equal(sessions[0].key, "2026-05-10");
    assert.equal(sessions[0].label, "今晚");
    assert.deepEqual(sessions[0].gameIds, ["tonight-2", "tonight-1"]);
    assert.equal(sessions[0].handsCount, 14);
    assert.equal(sessions[0].playersCount, 4);

    assert.equal(sessions[1].key, "2026-05-09");
    assert.equal(sessions[1].label, "昨晚");

    assert.equal(sessions[2].key, "2026-05-05");
    assert.equal(sessions[2].label, "05-05 晚场");
  });
});

describe("settleNightGames", () => {
  it("computes exact zero-sum raw (纯素点) settlement across 4p and 3p tables", () => {
    const g4 = makeGame({
      id: "g4",
      players: 4,
      scores: [41200, 27800, 19500, 11500], // sum = 100000
    });
    const g3 = makeGame({
      id: "g3",
      players: 3,
      scores: [48000, 34000, 23000], // sum = 105000
    });
    const empty = makeGame({
      id: "empty",
      players: 4,
      hands: 0,
      penalties: 0,
      scores: [25000, 25000, 25000, 25000],
      finished: false,
    });

    const res = settleNightGames([g4, g3, empty]); // defaults to presetId="raw"
    assert.equal(res.rule.presetId, "raw");
    assert.equal(res.highlights.totalGames, 2);
    assert.equal(res.highlights.uncollectedPot, 0);

    const byName = Object.fromEntries(res.standings.map((s) => [s.name, s]));
    // 松间月: +16.2 + 13.0 = +29.2
    assert.equal(byName["松间月"].rawPt, 29.2);
    assert.equal(byName["松间月"].umaPt, 0);
    assert.equal(byName["松间月"].totalPt, 29.2);
    assert.equal(byName["松间月"].firsts, 2);
    // 半山: +2.8 - 1.0 = +1.8
    assert.equal(byName["半山"].totalPt, 1.8);
    // 知夏: -5.5 - 12.0 = -17.5
    assert.equal(byName["知夏"].totalPt, -17.5);
    // 阿青: -13.5
    assert.equal(byName["阿青"].totalPt, -13.5);

    const sum = res.standings.reduce((acc, s) => acc + s.totalPt, 0);
    assert.ok(Math.abs(sum) < 1e-9);
    assert.ok(res.transfers.length <= 3);
    assert.match(res.shareText, /雀叙牌谱 · 今晚合算/);
    assert.match(res.shareText, /纯素点/);
  });

  it("applies 5-15, 10-20, and M-League 10-30 with Oka accurately", () => {
    const g = makeGame({
      players: 4,
      start: 25000,
      scores: [40000, 30000, 20000, 10000], // raw: +15, +5, -5, -15
    });

    const r515 = settleNightGames([g], { presetId: "5-15" });
    assert.deepEqual(
      r515.standings.map((s) => s.totalPt),
      [30, 10, -10, -30],
    );

    const r1020 = settleNightGames([g], { presetId: "10-20" });
    assert.deepEqual(
      r1020.standings.map((s) => s.totalPt),
      [35, 15, -15, -35],
    );

    // M-League 10-30 with Oka (return 30000):
    // 1st: (40000-30000)/1000 + 20 + 30 = +60  (raw +15, uma+oka +45)
    // 2nd: (30000-30000)/1000 + 10 = +10       (raw +5,  uma+oka +5)
    // 3rd: (20000-30000)/1000 - 10 = -20       (raw -5,  uma+oka -15)
    // 4th: (10000-30000)/1000 - 30 = -50       (raw -15, uma+oka -35)
    const rMl = settleNightGames([g], { presetId: "10-30" });
    assert.deepEqual(
      rMl.standings.map((s) => s.totalPt),
      [60, 10, -20, -50],
    );
    assert.deepEqual(
      rMl.standings.map((s) => s.umaPt),
      [45, 5, -15, -35],
    );

    // 3p M-League 10-30 with Oka (start 35000, return 40000 -> ante 5, 1st gets +15 net +10):
    // scores [50000, 35000, 20000] -> raw +15, 0, -15
    // 1st: (50000-40000)/1000 + 15 + 30 = +55 (raw +15, uma+oka +40)
    // 2nd: (35000-40000)/1000 + 0 = -5        (raw 0,   uma+oka -5)
    // 3rd: (20000-40000)/1000 - 30 = -50      (raw -15, uma+oka -35)
    const g3 = makeGame({
      players: 3,
      start: 35000,
      scores: [50000, 35000, 20000],
    });
    const rMl3 = settleNightGames([g3], { presetId: "10-30" });
    assert.deepEqual(
      rMl3.standings.map((s) => s.totalPt),
      [55, -5, -50],
    );
  });

  it("splits Uma and Oka evenly across tied-score players", () => {
    // 1st & 2nd tied at 35000; 3rd & 4th tied at 15000
    const g = makeGame({
      players: 4,
      start: 25000,
      scores: [35000, 35000, 15000, 15000],
    });
    // Under 10-30 with Oka:
    // slots = [+45, +5, -15, -35]
    // top tie avg = (+45 + +5)/2 = +25 -> totalPt = +10 + 25 = +35 each
    // bottom tie avg = (-15 + -35)/2 = -25 -> totalPt = -10 - 25 = -35 each
    const res = settleNightGames([g], { presetId: "10-30" });
    const totals = res.standings.map((s) => s.totalPt);
    assert.deepEqual(totals, [35, 35, -35, -35]);
    assert.equal(
      res.standings.reduce((acc, s) => acc + s.totalPt, 0),
      0,
    );
  });

  it("detects uncollected riichi pot deficit and bust count", () => {
    const g = makeGame({
      players: 4,
      start: 25000,
      // sum = 98000 -> 2000 uncollected pot; seat 3 busted (-3000)
      scores: [45000, 32000, 24000, -3000],
    });
    const res = settleNightGames([g], { presetId: "raw" });
    assert.equal(res.highlights.uncollectedPot, 2000);
    assert.equal(res.highlights.bustCount, 1);
    assert.match(res.shareText, /未领供托 2,000 点/);
  });

  it("scales final values and transfers cleanly with rate multiplier", () => {
    const g = makeGame({
      players: 4,
      start: 25000,
      scores: [35000, 25000, 25000, 15000], // raw +10, 0, 0, -10
    });
    const res = settleNightGames([g], {
      presetId: "raw",
      rate: 5,
      unitLabel: "",
    });
    assert.equal(res.standings[0].finalValue, 50);
    assert.equal(res.standings[3].finalValue, -50);
    assert.deepEqual(res.transfers, [{ from: "阿青", to: "松间月", amount: 50 }]);
  });
});

describe("computeMinTransfers", () => {
  it("matches exact canceling pairs immediately", () => {
    const transfers = computeMinTransfers([
      { name: "甲", amount: 30 },
      { name: "乙", amount: 10 },
      { name: "丙", amount: -30 },
      { name: "丁", amount: -10 },
    ]);
    assert.equal(transfers.length, 2);
    assert.deepEqual(transfers, [
      { from: "丙", to: "甲", amount: 30 },
      { from: "丁", to: "乙", amount: 10 },
    ]);
  });

  it("matches 2-to-1 subsets and keeps total transfers <= N - 1 with sum preservation", () => {
    const balances = [
      { name: "A", amount: 42.5 },
      { name: "B", amount: 17.5 },
      { name: "C", amount: -25.0 },
      { name: "D", amount: -17.5 },
      { name: "E", amount: -17.5 },
    ];
    const transfers = computeMinTransfers(balances);
    // B (+17.5) matches D (-17.5) directly (1 transfer), A (+42.5) gets C (25) + E (17.5) (2 transfers) -> total 3 <= 4!
    assert.equal(transfers.length, 3);

    // Verify net flow equals original balance for every participant
    const net = Object.fromEntries(balances.map((b) => [b.name, 0]));
    for (const t of transfers) {
      net[t.from] -= t.amount;
      net[t.to] += t.amount;
    }
    for (const b of balances) {
      assert.ok(
        Math.abs(net[b.name] - b.amount) < 0.01,
        `mismatch for ${b.name}: got ${net[b.name]}, expected ${b.amount}`,
      );
    }
  });

  it("ignores dust balances under 0.05", () => {
    const transfers = computeMinTransfers([
      { name: "A", amount: 0.02 },
      { name: "B", amount: -0.02 },
    ]);
    assert.deepEqual(transfers, []);
  });
});
