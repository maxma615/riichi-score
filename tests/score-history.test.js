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
