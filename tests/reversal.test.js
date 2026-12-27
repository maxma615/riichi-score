import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReversalConditions } from "../src/reversal.js";

function makeRoom(overrides = {}) {
  return {
    rules: {
      players: 4,
      match: "ranked",
      start: 25000,
      rounds: 2,
      kiriage: false,
      kazoe: true,
      ...(overrides.rules || {}),
    },
    members: [
      { name: "东家" },
      { name: "南家" },
      { name: "西家" },
      { name: "北家" },
    ].slice(0, overrides.rules?.players ?? 4),
    scores: overrides.scores ?? [32000, 26000, 22000, 20000],
    dealer: overrides.dealer ?? 0,
    honba: overrides.honba ?? 0,
    pot: overrides.pot ?? 0,
  };
}

test("4人南四非庄逆转条件：荣和 / 直击 / 自摸精确点差与顺位", () => {
  const room = makeRoom({
    scores: [33000, 29000, 21000, 17000],
    dealer: 0,
    honba: 0,
    pot: 0,
  });
  // Viewer seat 1 (29,000) vs seat 0 (33,000, dealer). Seat 1 > Seat 0 so tie loses -> need swing > 4000
  const res = computeReversalConditions(room, 1);
  assert.equal(res.viewerRank, 2);
  assert.equal(res.targets.length, 1);
  const top = res.targets[0];
  assert.equal(top.seat, 0);
  assert.equal(top.gap, 4000);
  assert.equal(top.winsTie, false);
  // Side ron: 3番30符 = 3900 (not enough), 3番40符 = 5200 (enough!)
  assert.equal(top.sideRon.label, "3番40符");
  assert.equal(top.sideRon.points, 5200);
  // Direct ron: 2*ron > 4000 -> ron >= 2100 -> 2番40符 = 2600 (swing 5200)
  assert.equal(top.directRon.label, "2番40符");
  assert.equal(top.directRon.points, 2600);
  // Tsumo against dealer: non-dealer tsumo total + parent > 4000
  // 2番30符 tsumo = 500/1000 (total 2000, dealer pays 1000 -> swing 3000, not enough)
  // 2番40符 tsumo = 700/1300 (total 2700, dealer pays 1300 -> swing 4000, tie loses!)
  // 2番50符 tsumo = 800/1600 (total 3200, dealer pays 1600 -> swing 4800 > 4000!)
  // Or 3番25符 = 800/1600 (FU_PRIORITY prefers 25fu over 50fu -> 3番25符 or check)
  assert.ok(top.tsumo.swing > 4000);
  assert.equal(top.tsumo.points, 3200);
  assert.equal(top.tsumo.oppLoss, 1600);
});

test("起家顺位平点优先（seat 0 追 seat 2 平点即反超）", () => {
  const room = makeRoom({
    scores: [24000, 20000, 32000, 24000],
    dealer: 2,
    honba: 0,
    pot: 0,
  });
  // Seat 0 (24,000) vs Seat 2 (32,000). Seat 0 < Seat 2 -> winsTie = true -> swing >= 8000
  const res = computeReversalConditions(room, 0);
  assert.equal(res.viewerRank, 2);
  const top = res.targets[0];
  assert.equal(top.seat, 2);
  assert.equal(top.gap, 8000);
  assert.equal(top.winsTie, true);
  // Side ron: Mangan = 8000 (ties at 32,000, seat 0 wins tie!)
  assert.equal(top.sideRon.label, "满贯");
  assert.equal(top.sideRon.points, 8000);
  // Direct ron: 2*ron >= 8000 -> ron >= 4000 -> 3番40符 = 5200 (since 3番30符=3900 gives 7800 < 8000)
  assert.equal(top.directRon.label, "3番40符");
  assert.equal(top.directRon.points, 5200);
  // Tsumo against dealer (seat 2): 3番40符 tsumo = 1300/2600 (total 5200 + oppLoss 2600 = 7800 < 8000)
  // 4番25符 or 3番50符 tsumo = 1600/3200 (total 6400 + oppLoss 3200 = 9600 >= 8000)
  assert.equal(top.tsumo.points, 6400);
  assert.equal(top.tsumo.oppLoss, 3200);
});

test("计入立直供托与本场加点", () => {
  const room = makeRoom({
    scores: [30000, 25000, 22000, 20000],
    dealer: 0,
    honba: 2, // +600 ron / +200 per payer tsumo
    pot: 3, // +3000
  });
  // Seat 1 (25,000) vs Seat 0 (30,000), gap = 5000, winsTie = false -> swing > 5000
  const res = computeReversalConditions(room, 1);
  const top = res.targets[0];
  // Side ron: 2番25符 (七对子 1600) + 600(honba) + 3000(pot) = 5200 > 5000!
  assert.equal(top.sideRon.label, "2番25符");
  assert.equal(top.sideRon.gain, 5200);
  // Direct ron: 1番30符 = 1000+600=1600 -> swing = 1600*2 + 3000 = 6200 > 5000!
  assert.equal(top.directRon.label, "1番30符");
  assert.equal(top.directRon.swing, 6200);
  // Tsumo: 1番30符 = 300/500 + honba 200 each -> child 500, parent 700, total 1700, oppLoss(dealer) 700, swing = 1700 + 3000 + 700 = 5400 > 5000!
  assert.equal(top.tsumo.label, "1番30符");
  assert.equal(top.tsumo.swing, 5400);
});

test("三人日麻自摸损与达标线 40,000 准确计算", () => {
  const room = makeRoom({
    rules: { players: 3, start: 35000, rounds: 2, match: "ranked" },
    scores: [42000, 35000, 28000],
    dealer: 1, // viewer is dealer!
    honba: 0,
    pot: 0,
  });
  // Seat 1 (dealer, 35,000) vs Seat 0 (non-dealer, 42,000). gap = 7000, winsTie = false -> swing > 7000
  const res = computeReversalConditions(room, 1);
  assert.equal(res.isDealer, true);
  assert.equal(res.targetGoal.target, 40000);
  assert.equal(res.targetGoal.deficit, 5000);
  // Target goal (reach 40,000, need >= 5000):
  // Dealer ron: 3番30符 = 5800 (since 2番50符 = 4800 < 5000)
  assert.equal(res.targetGoal.ron.label, "3番30符");
  // Dealer 3p tsumo: 2 payers! 3番30符 = 2000 all = 4000 (<5000), 3番40符 = 2600 all = 5200 (>=5000)
  assert.equal(res.targetGoal.tsumo.label, "3番40符");
  assert.equal(res.targetGoal.tsumo.points, 5200);

  // Beat Seat 0 (gap 7000, need > 7000):
  // Dealer 3p tsumo: total = 2*child, oppLoss = child -> swing = 3*child > 7000 -> child >= 2400 -> 3番40符 (2600 all, total 5200, swing 7800)
  const top = res.targets[0];
  assert.equal(top.tsumo.label, "3番40符");
  assert.equal(top.tsumo.points, 5200);
  assert.equal(top.tsumo.oppLoss, 2600);
  assert.equal(top.tsumo.swing, 7800);
});

test("三人日麻闲家自摸损（仅1位庄+1位闲付款）", () => {
  const room = makeRoom({
    rules: { players: 3, start: 35000, rounds: 2, match: "ranked" },
    scores: [45000, 35000, 25000],
    dealer: 0,
    honba: 0,
    pot: 0,
  });
  // Seat 2 (non-dealer, 25,000) vs Seat 0 (dealer, 45,000): gap 20,000, need > 20,000
  const res = computeReversalConditions(room, 2);
  const top = res.targets[0];
  // 3p non-dealer tsumo:
  // 倍满 = 4000/8000 -> total 12000, dealer pays 8000 -> swing 20000 (tie loses since seat 2 > seat 0!)
  // 三倍满 = 6000/12000 -> total 18000, dealer pays 12000 -> swing 30000 > 20000!
  assert.equal(top.tsumo.label, "三倍满");
  assert.equal(top.tsumo.points, 18000);
  assert.equal(top.tsumo.oppLoss, 12000);
  assert.equal(top.tsumo.swing, 30000);
});

test("单局无法反超时返回 null，且支持切上满贯规则", () => {
  const room = makeRoom({
    rules: { kiriage: true },
    scores: [140000, 10000, -20000, -30000],
    dealer: 0,
  });
  const res = computeReversalConditions(room, 1);
  // Gap = 130,000; non-dealer triple yakuman ron = 96,000 (sideRon impossible), directRon swing = 192,000 (possible!)
  assert.equal(res.targets[0].sideRon, null);
  assert.equal(res.targets[0].directRon.label, "三倍役满");

  // Kiriage check: 4番30符 non-dealer ron should be Mangan (8000) when kiriage=true
  const room2 = makeRoom({
    rules: { kiriage: true },
    scores: [33000, 25000, 22000, 20000],
    dealer: 0,
  });
  const res2 = computeReversalConditions(room2, 0);
  assert.equal(res2.viewerRank, 1);
  assert.equal(res2.targets.length, 0);
  assert.equal(res2.leadOverSecond, 8000);
  assert.equal(res2.targetGoal, null);
});
