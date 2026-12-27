import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateHand } from "../src/hand-eval.js";

test("平和自摸 20 符 + 断幺九", () => {
  const res = evaluateHand({
    closed: ["m2", "m3", "m4", "p3", "p4", "p5", "s2", "s3", "s4", "s6", "s7", "m8", "m8"],
    melds: [],
    winTile: "s8",
    method: "tsumo",
    roundWind: 0,
    seatWind: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.fu, 20);
  assert.equal(res.han, 3);
  assert.equal(res.yakuman, 0);
  assert.deepEqual(
    res.yakuList.map((y) => y.name),
    ["门前清自摸和", "平和", "断幺九"],
  );
  assert.equal(res.totalPoints, 2700);
});

test("七对子固定 25 符荣和", () => {
  const res = evaluateHand({
    closed: ["m1", "m1", "m4", "m4", "p2", "p2", "p8", "p8", "s3", "s3", "s9", "s9", "z7"],
    melds: [],
    winTile: "z7",
    method: "ron",
    roundWind: 0,
    seatWind: 1,
  });
  assert.equal(res.ok, true);
  assert.equal(res.fu, 25);
  assert.equal(res.han, 2);
  assert.equal(res.yakuList[0].name, "七对子");
  assert.equal(res.totalPoints, 1600);
});

test("立直 + 一发 + 断幺九 + 赤宝牌 + 额外宝牌", () => {
  const res = evaluateHand({
    closed: ["m2", "m3", "m4", "m6", "m7", "m8", "p3", "p4", "p0", "s4", "s4", "s6", "s7"],
    melds: [],
    winTile: "s8",
    method: "ron",
    roundWind: 0,
    seatWind: 1,
    riichi: 1,
    ippatsu: true,
    dora: 2,
  });
  assert.equal(res.ok, true);
  // 立直(1) + 一发(1) + 平和(1) + 断幺九(1) + 赤宝牌(1) + 宝牌(2) = 7番跳满
  assert.equal(res.han, 7);
  assert.equal(res.fu, 30);
  assert.equal(res.totalPoints, 12000);
  assert.ok(res.yakuList.some((y) => y.name === "立直"));
  assert.ok(res.yakuList.some((y) => y.name === "一发"));
  assert.ok(res.yakuList.some((y) => y.name === "赤宝牌"));
  assert.ok(res.yakuList.some((y) => y.name === "宝牌" && y.han === 2));
});

test("副露混一色 + 役牌碰（自动中文译名与副露减番）", () => {
  const res = evaluateHand({
    closed: ["p1", "p2", "p3", "p4", "p5", "p6", "p8", "p8", "z1", "z1"],
    melds: [{ type: "pon", tiles: ["z6", "z6", "z6"] }],
    winTile: "p8",
    method: "ron",
    roundWind: 0,
    seatWind: 2,
    riichi: 1, // Open hand must ignore riichi!
  });
  assert.equal(res.ok, true);
  // 役牌 发(1) + 混一色副露(2) = 3番30符 (or 40符 with closed p8 triplet + east pair)
  assert.equal(res.han, 3);
  assert.ok(!res.yakuList.some((y) => y.name === "立直"));
  assert.ok(res.yakuList.some((y) => y.name === "混一色"));
  assert.ok(res.yakuList.some((y) => y.name === "役牌 发"));
});

test("国士无双十三面双倍役满", () => {
  const res = evaluateHand({
    closed: ["m1", "m9", "p1", "p9", "s1", "s9", "z1", "z2", "z3", "z4", "z5", "z6", "z7"],
    melds: [],
    winTile: "m1",
    method: "tsumo",
    roundWind: 0,
    seatWind: 0, // dealer
  });
  assert.equal(res.ok, true);
  assert.equal(res.yakuman, 2);
  assert.equal(res.totalPoints, 96000);
  assert.equal(res.yakuList[0].name, "国士无双十三面听牌");
});

test("仅有宝牌无役时拒绝和牌", () => {
  const res = evaluateHand({
    closed: ["m1", "m2", "m3", "p2", "p3", "p4", "s4", "s0", "s6", "s7", "s8", "p9", "p9"],
    melds: [{ type: "pon", tiles: ["m9", "m9", "m9"] }],
    winTile: "s9",
    method: "ron",
    dora: 5,
  });
  // Wrong closed count (13 + 3 = 16) -> test legal 10 closed + 1 pon + 1 win = 14 with only red 5 & dora
  assert.equal(res.ok, false);

  const noYaku = evaluateHand({
    closed: ["m1", "m2", "m3", "p2", "p3", "p4", "s7", "s8", "p9", "p9"],
    melds: [{ type: "chi", tiles: ["s4", "s0", "s6"] }],
    winTile: "s9",
    method: "ron",
    dora: 4,
  });
  assert.equal(noYaku.ok, false);
  assert.equal(noYaku.reason, "no_yaku");
});

test("未构成和牌牌型或超过4张同牌时拒绝", () => {
  const badShape = evaluateHand({
    closed: ["m1", "m3", "m5", "p1", "p3", "p5", "s1", "s3", "s5", "z1", "z2", "z3", "z4"],
    melds: [],
    winTile: "z5",
    method: "ron",
  });
  assert.equal(badShape.ok, false);
  assert.equal(badShape.reason, "invalid_shape");

  const fiveCopies = evaluateHand({
    closed: ["m5", "m5", "m5", "m5", "p2", "p3", "p4", "s2", "s3", "s4", "s6", "s7", "s8"],
    melds: [],
    winTile: "m0",
    method: "ron",
  });
  assert.equal(fiveCopies.ok, false);
  assert.equal(fiveCopies.reason, "too_many_tiles");
});

test("三人日麻庄家与闲家自摸点数与 src/scoring.js 一致", () => {
  // 3p dealer mangan tsumo = 4000 * 2 = 8000 (not 12000!)
  const dealerRes = evaluateHand({
    closed: ["m2", "m3", "m4", "m6", "m7", "m8", "p3", "p4", "p0", "s4", "s4", "s6", "s7"],
    melds: [],
    winTile: "s8",
    method: "tsumo",
    roundWind: 0,
    seatWind: 0,
    riichi: 1,
    players: 3,
  });
  assert.equal(dealerRes.ok, true);
  // 立直(1) + 门前清自摸和(1) + 平和(1) + 断幺九(1) + 赤宝牌(1) = 5番满贯
  assert.equal(dealerRes.han, 5);
  assert.equal(dealerRes.totalPoints, 8000);
  assert.equal(dealerRes.detail.child, 4000);

  // 3p non-dealer mangan tsumo = 4000 + 2000 = 6000 (not 8000!)
  const childRes = evaluateHand({
    closed: ["m2", "m3", "m4", "m6", "m7", "m8", "p3", "p4", "p0", "s4", "s4", "s6", "s7"],
    melds: [],
    winTile: "s8",
    method: "tsumo",
    roundWind: 0,
    seatWind: 1,
    riichi: 1,
    players: 3,
  });
  assert.equal(childRes.ok, true);
  assert.equal(childRes.han, 5);
  assert.equal(childRes.totalPoints, 6000);
  assert.equal(childRes.detail.parent, 4000);
  assert.equal(childRes.detail.child, 2000);
});
