import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { defaults, settle } from "../src/scoring.js";
import { matchInfo, settlementView } from "../src/settlement-view.js";
import { handRows, localStamp } from "../src/score-history.js";
import { monthlyStats } from "../src/stats.js";
import { Store } from "../src/store.js";
import { auditScore } from "../scripts/audit-score.mjs";

const mini = createRequire(import.meta.url)(
  "../miniprogram/utils/settlement-view.js",
);
function table(n = 4, rounds = 2, hand = n * rounds - 1) {
  const rules = { ...defaults(n), rounds };
  return {
    rules,
    hand,
    dealer: hand % n,
    pot: 0,
    honba: 0,
    finished: false,
    history: [],
    members: Array.from("甲乙丙丁".slice(0, n), (name) => ({ name })),
    scores: Array(n).fill(rules.start),
  };
}
const draw = (...tenpai) => ({ kind: "draw", tenpai });
const ron = (seat, loser, han = 1) => ({
  kind: "win",
  method: "ron",
  loser,
  winners: [{ seat, fu: 30, han }],
});
function check(r, event, reason) {
  const v = settlementView(r, event);
  assert.deepEqual(mini.settlementView(r, event), v);
  const { next, delta, end } = settle(r, event);
  assert.equal(end?.reason, reason);
  assert.equal(!!next.finished, !!reason);
  assert.deepEqual(
    v.rows.map((row) => row.value),
    delta,
  );
  assert.equal(
    next.scores.reduce((s, x) => s + x, 0) + next.pot * 1000,
    r.rules.players * r.rules.start,
  );
  if (reason) assert.match(v.next.result, new RegExp(reason));
  return next;
}

for (const n of [3, 4])
  for (const rounds of [1, 2]) {
    test(
      n +
        "麻 " +
        (rounds === 1 ? "东风南入" : "半庄西入") +
        "，只延长一圈，延长末局仍可连庄",
      () => {
        const room = table(n, rounds);
        const v = settlementView(room, draw());
        assert.equal(v.next.extension, rounds === 1 ? "南入延长" : "西入延长");
        let r = check(room, draw());
        assert.equal(r.hand, n * rounds);
        assert.equal(r.honba, 1);
        assert.equal(matchInfo(r).round, rounds === 1 ? "南1局" : "西1局");
        for (let i = 1; i < n; i++) r = check(r, draw());
        const last = check(r, draw(n - 1));
        assert.equal(last.hand, r.hand);
        check(last, draw(), "延长场结束");
      },
    );
    test(
      n + "麻 " + rounds + "圈，门槛按实点，等号达标，不提前计算立直棒",
      () => {
        const r = table(n, rounds);
        r.scores[0] += 5000;
        r.scores[1] -= 5000;
        check(r, draw(), "末局达标");
        check({ ...r, hand: r.hand - 1, dealer: n - 2 }, draw());
        r.scores[0] -= 1000;
        r.pot = 1;
        const extra = check(r, draw());
        assert.equal(extra.pot, 1);
        const ended = check(extra, ron(0, 1), "和了止");
        assert.equal(ended.pot, 0);
        const early = table(n, rounds, n * rounds);
        check(early, ron(1, 2, 5), "延长达标");
      },
    );
  }

test("终局庄家达标且第一才和了止或听牌止，途中流局不止，同点按起庄顺序", () => {
  const r = table();
  r.scores = [21000, 25000, 25000, 29000];
  check(r, ron(3, 0), "和了止");
  check(r, draw(3), "听牌止");
  check(r, { kind: "abort", abortReason: "九种九牌" });
  r.scores = [30000, 20000, 20000, 30000];
  const repeated = check(r, draw(0, 1, 2, 3));
  assert.equal(repeated.dealer, 3);
  check(r, { kind: "abort", abortReason: "四风连打" });
  r.scores = [36000, 17000, 17000, 30000];
  check(r, ron(3, 1));
  check(r, draw(), "末局达标");
});
test("负分优先于连庄，零点继续，流局罚符、诈胡也判击飞", () => {
  const r = table(4, 2, 0);
  r.scores = [25000, 1500, 48500, 25000];
  const zero = check(r, ron(0, 1));
  assert.equal(zero.scores[1], 0);
  check(zero, ron(0, 1), "击飞");
  check(zero, draw(0), "击飞");
  check(zero, { kind: "chombo", offender: 1 }, "击飞");
  const other = table(3, 2, 0);
  other.scores = [35000, 500, 69500];
  check(other, draw(2), "击飞");
});
test("三家荣和以头家取得本场和供托，放铳者一次付清，延长双响允许庄家续庄", () => {
  const r = table(4, 2, 8);
  r.honba = 2;
  r.pot = 1;
  r.scores = [25000, 24000, 25000, 25000];
  const event = {
    kind: "win",
    method: "ron",
    loser: 1,
    winners: [0, 3, 2].map((seat) => ({ seat, fu: 30, han: 1 })),
  };
  const v = settlementView(r, event);
  assert.equal(v.potName, "丙");
  assert.deepEqual(
    v.rows.map((x) => x.value),
    [1500, -4100, 2600, 1000],
  );
  assert.equal(v.rows[1].bonus, 600);
  const next = check(r, event);
  assert.equal(next.hand, 8);
  const both = {
    ...event,
    winners: [
      { seat: 2, fu: 30, han: 5 },
      { seat: 0, fu: 30, han: 1 },
    ],
  };
  assert.equal(check(r, both).hand, 8);
});
test("流局满贯可多人，替代罚符，不计本场加点，听牌决定连庄，供托留下", () => {
  const r = table(4, 2, 0);
  r.honba = 3;
  const e = { ...draw(0), nagashi: [1, 2], riichi: [0] };
  const next = check(r, e);
  assert.deepEqual(next.scores, [16000, 31000, 31000, 21000]);
  assert.equal(next.pot, 1);
  assert.equal(next.honba, 4);
  assert.equal(next.hand, 0);
  assert.equal(settlementView(r, e).transfers.length, 6);
  const three = check(table(3, 2, 0), { ...draw(1), nagashi: [0] });
  assert.equal(three.hand, 1);
  assert.deepEqual(three.scores, [43000, 31000, 31000]);
  assert.throws(() => settle(r, { ...draw(), nagashi: [3, 3] }), /无效/);
  assert.throws(() => settle(r, { kind: "abort", nagashi: [1] }), /荒牌/);
});
test("途中流局按桌型限制，四家立直留棒，不扣听牌罚符", () => {
  const e = { kind: "abort", abortReason: "四家立直", riichi: [0, 1, 2, 3] };
  const r = check(table(), e);
  assert.equal(r.pot, 4);
  assert.equal(r.honba, 1);
  assert.equal(r.hand, 7);
  assert.throws(() => settle(table(), { ...e, riichi: [1, 2] }), /四根/);
  assert.throws(
    () => settle(table(3), { kind: "abort", abortReason: "四风连打" }),
    /不适用/,
  );
  check(table(3), { kind: "abort", abortReason: "四杠流局" });
});
test("终局供托入账、撤回、统计和只读回放一致，手动结束不增加局数", (t) => {
  mkdirSync(".local/test-data", { recursive: true });
  const dir = mkdtempSync(".local/test-data/rounds-"),
    file = dir + "/db";
  const store = new Store(file);
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const a = store.session("甲");
  let r = store.create(a, { rounds: 1 });
  for (const name of ["乙", "丙", "丁"])
    r = store.join(store.session(name), r.code);
  const send = (action, event) =>
    (r = store.command(a, r.id, {
      action,
      event,
      version: r.version,
      nonce: crypto.randomUUID(),
    }));
  send("record", { kind: "abort", riichi: [1] });
  const month = localStamp(r.history[0].createdAt).slice(0, 7);
  send("finish");
  assert.equal(r.scores[0], 26000);
  assert.equal(r.pot, 0);
  assert.equal(store.stats(a, month).net, 1000);
  assert.equal(store.stats(a, month).hands, 1);
  assert.equal(auditScore(file).failedReplays, 0);
  send("undo");
  assert.equal(r.pot, 1);
  assert.equal(store.stats(a, month).net, 0);
  for (let i = 0; i < 8; i++) send("record", draw());
  assert.equal(r.history.at(-1).end.reason, "延长场结束");
  assert.equal(r.scores[0], 26000);
  assert.equal(r.pot, 0);
  assert.match(handRows(r)[0].lines.join(" "), /终局供托.*甲/);
  assert.equal(auditScore(file).failedReplays, 0);
  send("undo");
  assert.equal(r.hand, 7);
  assert.equal(r.pot, 1);
  assert.equal(r.finished, false);
});
test("旧桌保留固定场长、原多响与供托规则，续桌启用新规则", (t) => {
  const store = new Store(":memory:");
  t.after(() => store.close());
  const a = store.session("甲");
  let r = store.create(a, { players: 3, rounds: 1 });
  for (const name of ["乙", "丙"]) r = store.join(store.session(name), r.code);
  const raw = store.raw(r.id);
  delete raw.rules.match;
  store.save(raw);
  const send = (action, event) =>
    (r = store.command(a, r.id, {
      action,
      event,
      version: r.version,
      nonce: crypto.randomUUID(),
    }));
  send("record", { ...draw(1), riichi: [1] });
  assert.equal(r.scores[1], 37000);
  send("record", draw());
  send("record", draw());
  assert.equal(r.finished, true);
  assert.equal(r.pot, 1);
  send("rematch");
  assert.equal(r.rules.match, "ranked");
  assert.equal(r.hand, 0);
});

test("途中流局标注只写入战绩，不改变本场、庄家、供托或分数", () => {
  const r = table();
  r.pot = 1;
  r.scores[0] -= 1000;
  const baseline = settle(r, { kind: "abort" });
  for (const abortReason of ["四风连打", "九种九牌", "四杠流局"]) {
    const event = { kind: "abort", abortReason };
    const { next, delta, description } = settle(r, event);
    assert.deepEqual(next, baseline.next);
    assert.deepEqual(delta, baseline.delta);
    const [h] = handRows({
      ...r,
      mySeat: 0,
      history: [{ kind: "abort", hand: 7, honba: 0, delta, event, description }],
    });
    assert.ok(h.lines.includes("途中流局　" + abortReason));
  }
});

test("诈胡触发击飞时，末局供托计入净点但不算罚付", () => {
  const r = table(4, 2, 0);
  r.members.forEach((m, i) => (m.id = i));
  r.scores = [49000, 0, 25000, 25000];
  r.pot = 1;
  const event = { kind: "chombo", offender: 1 };
  const { next, delta, end } = settle(r, event);
  assert.equal(settlementView(r, event).next.label, "本场结束");
  next.history.push({ kind: event.kind, delta, end, createdAt: "2026-01-15" });
  const stats = monthlyStats([next], 0, "2026-01");
  assert.equal(stats.net, 5000);
  assert.equal(stats.penaltyNet, 4000);
  assert.equal(stats.hands, 0);
});
