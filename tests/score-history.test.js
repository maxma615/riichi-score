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
}
