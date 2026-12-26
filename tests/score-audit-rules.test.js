import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { defaults, settle, FU } from "../src/scoring.js";
import { settlementView, roundStatus } from "../src/settlement-view.js";
import { handRows, localStamp, gameRows } from "../src/score-history.js";
import { Store } from "../src/store.js";

const mini = createRequire(import.meta.url)(
  "../miniprogram/utils/settlement-view.js",
);
function table(n, dealer = 0) {
  const rules = { ...defaults(n), rounds: 2 };
  return {
    rules,
    dealer,
    scores: Array(n).fill(rules.start),
    members: Array.from({ length: n }, (_, seat) => ({ name: "玩家" + seat })),
    history: [],
    pot: 0,
    honba: 0,
    hand: dealer,
  };
}

test("对照锁定的 majiang-core 1.4.1 独立核算每座支付、供托、庄闲、满贯边界和多倍役满", (t) => {
  // The reference payment routine is private. Load the pinned local module in
  // isolation, exposing only its calculator, without editing node_modules.
  const file = new URL(
    "../node_modules/@kobalab/majiang-core/lib/hule.js",
    import.meta.url,
  );
  const reference = vm.runInNewContext(
    readFileSync(file, "utf8") + "\nget_defen",
    { module: {}, require: createRequire(file) },
  );
  let count = 0,
    sanmaCount = 0;
  for (const kiriage of [true, false])
    for (const kazoe of [true, false])
      for (const seat of [0, 1, 2, 3])
        for (const method of ["ron", "tsumo"])
          for (const honba of [0, 3])
            for (const fu of FU)
              for (const han of [
                1,
                2,
                3,
                4,
                5,
                6,
                7,
                8,
                9,
                10,
                11,
                12,
                13,
                26,
                ...(fu === 30
                  ? ["*", "**", "***", "****", "*****", "******"]
                  : []),
              ]) {
                if (
                  (fu === 20 && (method === "ron" || han < 2)) ||
                  (fu === 25 && han < (method === "ron" ? 2 : 3)) ||
                  (fu === 110 && method === "tsumo" && han === 1)
                )
                  continue;
                const r = table(4);
                Object.assign(r.rules, { kiriage, kazoe });
                r.honba = honba;
                r.pot = 2;
                r.scores[0] -= 2000;
                const w =
                  typeof han === "string"
                    ? { seat, yakuman: han.length }
                    : { seat, han, fu };
                const expected = reference(
                  fu,
                  [{ fanshu: han }],
                  method === "ron" ? "m1+" : null,
                  {
                    menfeng: seat,
                    jicun: { changbang: honba, lizhibang: 2 },
                    rule: {
                      数え役満あり: kazoe,
                      切り上げ満貫あり: kiriage,
                      役満の複合あり: true,
                    },
                  },
                );
                const actual = settle(r, {
                  kind: "win",
                  winners: [w],
                  method,
                  loser: (seat + 1) % 4,
                });
                assert.deepEqual(
                  actual.delta,
                  Array.from(expected.fenpei),
                  JSON.stringify({
                    seat,
                    method,
                    fu,
                    han,
                    kiriage,
                    kazoe,
                    honba,
                  }),
                );
                count++;
                if (seat === 3) continue;
                // Project sanma keeps the other payments and removes North's
                // tsumo share. Ron loses 100 per honba and skips North in turn order.
                const sanma = table(3);
                Object.assign(sanma.rules, { kiriage, kazoe });
                sanma.honba = honba;
                sanma.pot = 2;
                sanma.scores[0] -= 2000;
                const loser = (seat + 1) % 3;
                const delta = Array.from(expected.fenpei).slice(0, 3);
                if (method === "tsumo") delta[seat] += expected.fenpei[3];
                else {
                  delta[seat] -= 100 * honba;
                  delta[loser] = expected.fenpei[seat + 1] + 100 * honba;
                }
                const result = settle(sanma, {
                  kind: "win",
                  method,
                  loser,
                  winners: [w],
                });
                assert.deepEqual(result.delta, delta);
                sanmaCount++;
              }
  t.diagnostic(count + " 组四麻、" + sanmaCount + " 组三麻逐座支付均一致");
});

for (const n of [3, 4])
  test(n + "麻全座位诈胡，末局重打不改变本场、供托、庄家、局数", () => {
    for (let dealer = 0; dealer < n; dealer++)
      for (let offender = 0; offender < n; offender++) {
        const r = table(n, dealer);
        r.hand = n + dealer;
        r.honba = 4;
        r.pot = 2;
        r.scores[0] -= 2000;
        const e = { kind: "chombo", offender };
        const { next, delta } = settle(r, e);
        const cost =
          offender === dealer
            ? n === 4
              ? 12000
              : 8000
            : n === 4
              ? 8000
              : 6000;
        assert.equal(delta[offender], -cost);
        for (let s = 0; s < n; s++)
          if (s !== offender)
            assert.equal(
              delta[s],
              offender === dealer || s === dealer ? 4000 : 2000,
            );
        assert.deepEqual({ ...next, scores: r.scores }, r);
        const v = settlementView(r, e);
        assert.deepEqual(mini.settlementView(r, e), v);
        assert.equal(v.transfers.length, n - 1);
        assert.equal(v.rows[offender].total, cost);
        assert.equal(v.next.label, "原局重打");
        assert.equal(v.potIncome, 0);
        next.history.push({ kind: "chombo", hand: r.hand });
        assert.equal(roundStatus(next).repeats, 0);
        const win = settle(next, {
          kind: "win",
          method: "tsumo",
          winners: [{ seat: (dealer + 1) % n, fu: 30, han: 3 }],
        });
        assert.equal(win.next.pot, 0);
        assert.equal(
          !!win.next.finished,
          dealer === n - 1 &&
            Math.max(...win.next.scores) >= (n === 4 ? 30000 : 40000),
        );
      }
  });

test("非法结算和抵触的立直、听牌不入账，已结束牌局禁止继续记分", () => {
  const r = table(4);
  for (const e of [
    null,
    { kind: "draw", tenpai: [0], riichi: [1] },
    { kind: "chombo" },
    { kind: "chombo", offender: 4 },
    { kind: "chombo", offender: 1, riichi: [2] },
    ...[null, { seat: 0 }, { seat: 0, fu: 30 }, { seat: 0, han: 3 }].map(
      (w) => ({ kind: "win", method: "tsumo", winners: [w] }),
    ),
  ]) {
    assert.throws(
      () => settle(r, e),
      (err) => err.status === 400,
    );
  }
  assert.throws(
    () => settle({ ...r, finished: true }, { kind: "abort" }),
    /已结束/,
  );
  assert.deepEqual(r, table(4));
});

test("三四麻所有双响顺序与放铳位置，本场和供托仅归最近赢家", () => {
  for (const n of [3, 4])
    for (let d = 0; d < n; d++)
      for (let loser = 0; loser < n; loser++)
        for (let i = 1; i < n; i++)
          for (let j = 1; j < n; j++) {
            if (i === j) continue;
            const r = table(n, d);
            r.honba = 2;
            r.pot = 1;
            r.scores[0] -= 1000;
            const seats = [i, j].map((k) => (loser + k) % n);
            const e = {
              kind: "win",
              method: "ron",
              loser,
              riichi: [loser],
              winners: seats.map((seat) => ({ seat, fu: 30, han: 5 })),
            };
            const { next, delta } = settle(r, e);
            const expected = Array(n).fill(0);
            const recipient = (loser + Math.min(i, j)) % n;
            for (const s of seats) {
              const p =
                (s === d ? 12000 : 8000) +
                (s === recipient ? (n - 1) * 200 : 0);
              expected[s] += p;
              expected[loser] -= p;
            }
            expected[recipient] += 2000;
            expected[loser] -= 1000;
            assert.deepEqual(delta, expected);
            assert.equal(next.honba, seats.includes(d) ? 3 : 0);
            assert.equal(settlementView(r, e).potName, "玩家" + recipient);
          }
});

test("罚付可回看和撤回，独立计算月净点与和牌率，续桌后禁止破坏原桌终局", (t) => {
  const store = new Store(":memory:");
  t.after(() => store.close());
  const a = store.session("甲");
  let r = store.create(a, { players: 3 });
  for (const name of ["乙", "丙"]) r = store.join(store.session(name), r.code);
  const id = r.id;
  const send = (action, event) =>
    store.command(a, id, {
      action,
      event,
      version: r.version,
      nonce: crypto.randomUUID(),
    });
  const bad = { kind: "draw", tenpai: [1], riichi: [0] };
  assert.throws(() => send("record", bad), /立直/);
  assert.equal(store.get(id, a).version, r.version);
  r = send("record", { kind: "chombo", offender: 0 });
  const month = localStamp(r.history[0].createdAt).slice(0, 7);
  const stats = () => store.stats(a, month);
  assert.equal(stats().hands, 0);
  assert.equal(stats().net, -8000);
  assert.equal(stats().peers[0].net, -8000);
  assert.equal(stats().maxLoss, 0);
  assert.match(handRows(r)[0].lines.join(" "), /甲 → 乙.*4,000/);
  assert.equal(gameRows(store.list(a))[0].state, "进行中");
  r = send("record", {
    kind: "win",
    method: "tsumo",
    winners: [{ seat: 0, fu: 30, han: 3 }],
  });
  assert.equal(stats().winRate, 100);
  assert.equal(stats().hands, 1);
  assert.equal(stats().penalties, 1);
  assert.equal(stats().net, -4000);
  r = send("undo");
  r = send("undo");
  assert.deepEqual(r.scores, [35000, 35000, 35000]);
  assert.equal(stats().penalties, 0);
  r = send("finish");
  send("rematch");
  r = store.get(id, a);
  assert.throws(() => send("undo"), /已续桌/);
});

test("超出速查的 100 本场显示范围后仍可记分，三麻荒牌罚符 2000，四麻 3000", () => {
  for (const n of [3, 4]) {
    const r = table(n);
    r.honba = 101;
    const win = settle(r, {
      kind: "win",
      method: "ron",
      loser: 1,
      winners: [{ seat: 0, han: 5, fu: 30 }],
    });
    assert.equal(win.delta[0], 12000 + 101 * (n - 1) * 100);
    for (let mask = 0; mask < 2 ** n; mask++) {
      const tenpai = r.scores.map((_, i) => i).filter((i) => mask & (1 << i));
      const { delta, next } = settle(r, {
        kind: "draw",
        tenpai,
        riichi: tenpai,
      });
      const plain = delta.map((v, i) => v + (tenpai.includes(i) ? 1000 : 0));
      assert.equal(
        plain.reduce((sum, v) => sum + Math.max(v, 0), 0),
        tenpai.length === 0 || tenpai.length === n ? 0 : n === 3 ? 2000 : 3000,
      );
      assert.equal(next.pot, tenpai.length);
      assert.equal(next.dealer, tenpai.includes(0) ? 0 : 1);
      assert.equal(next.honba, 102);
    }
  }
});
