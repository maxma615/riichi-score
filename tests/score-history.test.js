import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as web from "../src/score-history.js";
const mini = createRequire(import.meta.url)(
  "../miniprogram/utils/score-history.js",
);
for (const [channel, model] of Object.entries({ web, mini })) {
  test(
    channel + " 战绩按上海日期分组，搜索多人、状态、桌型和跨年月份组合",
    () => {
      const table = {
        id: "one",
        updatedAt: "2026-12-31T16:01:00Z",
        players: 3,
        hands: 3,
        net: 0,
        scores: [35000, 35000, 35000],
        mySeat: 1,
        names: ["甲", "小明", "Alex"],
        finished: true,
      };
      const records = [
        { ...table, id: "old", updatedAt: "2026-12-31T15:59:00Z" },
        table,
        {
          ...table,
          id: "later",
          updatedAt: "2026-12-31T16:20:00Z",
          finished: false,
        },
        { ...table, id: "unknown", updatedAt: null },
      ];
      const rows = model.gameRows(records, {
        month: "2027-01",
        players: 3,
        query: " aLeX  小明 ",
      });
      assert.deepEqual(
        rows.map((r) => [r.id, r.heading, r.rank]),
        [
          ["later", "2027-01-01", 0],
          ["one", "", 2],
        ],
      );
      assert.equal(rows[1].time, "00:01");
      assert.equal(model.gameRows(records, { status: "active" }).length, 1);
      assert.equal(model.gameRows(records, { players: 4 }).length, 0);
      assert.equal(
        model.gameRows(records, { status: "finished" }).at(-1).date,
        "日期未知",
      );
      assert.equal(records[0].id, "old");
    },
  );
  test(
    channel + " 逐局详情与净点走势排除手动结束，包含双响、流局提示和缺失数据",
    () => {
      const rows = model.handRows({
        rules: { players: 3 },
        mySeat: 1,
        members: ["东", "南", "西"].map((name) => ({ name })),
        history: [
          {
            hand: 0,
            honba: 0,
            delta: [3000, -1000, -2000],
            event: { kind: "draw", tenpai: [0], riichi: [1] },
          },
          {
            hand: 0,
            honba: 1,
            delta: [-8000, 4000, 4000],
            before: { pot: 1, dealer: 0 },
            event: {
              kind: "win",
              method: "ron",
              loser: 0,
              winners: [
                { seat: 1, fu: 30, han: 3 },
                { seat: 2, yakuman: 2 },
              ],
            },
          },
          { hand: 1, honba: 0, delta: [0, 0, 0] },
          { kind: "finish", delta: [0, 0, 0] },
        ],
      });
      assert.equal(rows.length, 3);
      assert.equal(rows[0].dealerName, "未记录");
      assert.equal(
        rows[1].lines.join("|"),
        "放铳　东|荣和　南 · 3番30符|荣和　西 · 2倍役满|领取供托　1 根",
      );
      assert.match(rows[2].warning, /听牌/);
      assert.deepEqual(
        model.scorePath(rows).values.map((v) => v.value),
        [-1000, 3000, 3000],
      );
      assert.equal(model.scorePath(rows).peak, "+3,000");
    },
  );
}

for (const [channel, model] of Object.entries({ web, mini })) {
  test(
    channel + " 逐场和逐局同额，单独找放铳不裁掉累计走势，供托和罚付不计局数",
    () => {
      const history = [
        {
          kind: "win",
          event: {
            kind: "win",
            method: "ron",
            winners: [{ seat: 1, han: 3, fu: 30 }],
            loser: 0,
            riichi: [1],
          },
          delta: [-3900, 3900, 0],
        },
        {
          kind: "win",
          event: {
            kind: "win",
            method: "ron",
            winners: [
              { seat: 0, han: 2, fu: 30 },
              { seat: 2, han: 1, fu: 40 },
            ],
            loser: 1,
          },
          delta: [2000, -3300, 1300],
        },
        {
          kind: "abort",
          event: { kind: "abort", abortReason: "九种九牌" },
          delta: [0, 0, 0],
        },
        {
          kind: "chombo",
          event: { kind: "chombo", offender: 0 },
          delta: [-8000, 4000, 4000],
        },
        { kind: "finish", delta: [0, 1000, 0] },
      ].map((h, i) => ({
        ...h,
        hand: i,
        honba: 0,
        createdAt: "2026-12-01T01:0" + i + ":00Z",
      }));
      const events = model.reviewEvents({ history }, 1);
      const rows = model.gameRows([
        {
          id: "sample",
          players: 3,
          names: ["甲", "乙", "丙"],
          net: 5600,
          mySeat: 1,
          scores: [25100, 40600, 40300],
          hands: 3,
          finished: true,
          events,
          updatedAt: history.at(-1).createdAt,
        },
      ]);
      const report = model.reviewModel(rows, true, "loss");
      assert.equal(report.total, "+5,600");
      assert.equal(model.reviewModel(rows).total, report.total);
      assert.equal(report.count, 3);
      assert.equal(report.entries.length, 1);
      assert.equal(report.entries[0].index, 1);
      assert.equal(report.entries[0].note, "甲、丙 荣和");
      assert.equal(report.entries[0].value, 600);
      assert.equal(report.points.length, 5);
      assert.equal(report.points[0].note, "立直 · 甲 放铳 · 3番30符");
      assert.equal(report.points[2].title, "九种九牌");
      assert.equal(report.points[4].index, undefined);
      assert.deepEqual(
        report.stats.map(([, value]) => value),
        ["33.3%", "33.3%", "33.3%", "1.00"],
      );
      assert.equal(report.details[4][1], "100%");
      assert.equal(model.reviewModel(rows, true, "win").entries.length, 1);
    },
  );
  test(
    channel + " 并行牌桌按实际记分顺序合并，未完赛不计均顺，零值走势有限",
    () => {
      const row = (id, at) => ({
        id,
        players: 4,
        names: ["甲", "乙", "丙", "丁"],
        hands: 1,
        net: 0,
        events: [{ at, delta: 0, hand: 0, role: "abort" }],
        updatedAt: "2026-12-20T11:00:00Z",
      });
      const report = model.reviewModel(
        model.gameRows([
          row("first", "2026-12-19T09:00:00Z"),
          row("next", "2026-12-19T09:01:00Z"),
        ]),
        true,
      );
      assert.deepEqual(
        report.points.map((p) => p.id),
        ["first", "next"],
      );
      assert.equal(report.zero, 50);
      assert.equal(report.stats[3][1], "—");
      assert.equal(model.reviewModel([], true).count, 0);
    },
  );
  test(
    channel + " 多维分析涵盖时段/场长筛选、攻防打点、庄闲对比、三四麻分顺位与牌友直接荣和交锋",
    () => {
      const now = Date.parse("2026-12-27T12:00:00Z");
      const h4 = [
        {
          hand: 0,
          honba: 0,
          before: { dealer: 0 },
          kind: "win",
          event: {
            kind: "win",
            method: "ron",
            loser: 1,
            winners: [{ seat: 0, han: 5, fu: 30 }],
            riichi: [0],
          },
          delta: [12000, -12000, 0, 0],
          createdAt: "2026-12-20T10:00:00Z",
        },
        {
          hand: 0,
          honba: 1,
          before: { dealer: 0 },
          kind: "win",
          event: {
            kind: "win",
            method: "ron",
            loser: 0,
            winners: [{ seat: 2, han: 3, fu: 30 }],
            riichi: [0],
          },
          delta: [-4900, 0, 4900, 0],
          createdAt: "2026-12-20T10:05:00Z",
        },
        {
          hand: 1,
          honba: 0,
          before: { dealer: 1 },
          kind: "draw",
          event: { kind: "draw", tenpai: [0, 1], riichi: [] },
          delta: [1500, 1500, -1500, -1500],
          createdAt: "2026-12-20T10:10:00Z",
        },
      ];
      const h3 = [
        {
          hand: 0,
          honba: 0,
          before: { dealer: 1 },
          kind: "win",
          event: {
            kind: "win",
            method: "tsumo",
            winners: [{ seat: 0, han: 2, fu: 30 }],
          },
          delta: [2000, -1000, -1000],
          createdAt: "2026-10-01T10:00:00Z",
        },
      ];
      const g4 = {
        id: "r4",
        players: 4,
        rounds: 2,
        mySeat: 0,
        memberIds: ["u0", "u1", "u2", "u3"],
        names: ["我", "甲", "乙", "丙"],
        scores: [33600, 14500, 28400, 23500],
        net: 8600,
        hands: 3,
        finished: true,
        events: model.reviewEvents({ rules: { players: 4 }, history: h4 }, 0),
        updatedAt: "2026-12-20T10:10:00Z",
      };
      const g3 = {
        id: "r3",
        players: 3,
        rounds: 1,
        mySeat: 0,
        memberIds: ["u0", "u1", "u2"],
        names: ["我", "甲", "乙"],
        scores: [37000, 34000, 34000],
        net: 2000,
        hands: 1,
        finished: true,
        events: model.reviewEvents({ rules: { players: 3 }, history: h3 }, 0),
        updatedAt: "2026-10-01T10:00:00Z",
      };
      assert.equal(model.gameRows([g4, g3], { days: 30, now }).length, 1);
      assert.equal(model.gameRows([g4, g3], { rounds: 1 }).length, 1);
      const allRows = model.gameRows([g4, g3]);
      const rep = model.reviewModel(allRows, true, "mangan");
      assert.equal(rep.rankSummary.mixed, true);
      assert.equal(rep.rankSummary.p4.firstRate, "100%");
      assert.equal(rep.rankSummary.p3.firstRate, "100%");
      assert.equal(rep.combat.dealerVsChild.dealer.hands, 2);
      assert.equal(rep.combat.dealerVsChild.dealer.maxStreak, 2);
      assert.equal(rep.combat.dealerVsChild.child.hands, 2);
      assert.equal(rep.combat.tiers.find((t) => t.id === "mangan").count, 1);
      assert.equal(rep.combat.tiers.find((t) => t.id === "base").count, 1);
      assert.equal(rep.entries.length, 1);
      assert.equal(model.reviewModel(allRows, true, "reach").entries.length, 2);
      assert.equal(model.reviewModel(allRows, true, "draw").entries.length, 1);
      assert.equal(rep.preyPeer.name, "甲");
      assert.equal(rep.preyPeer.directNet, 12000);
      assert.equal(rep.nemesisPeer.name, "乙");
      assert.equal(rep.nemesisPeer.directNet, -4900);
      const single = model.reviewModel(model.gameRows([g4]), false);
      assert.equal(single.points[0].x, 50);
    },
  );
}
