import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { Store } from "../src/store.js";
import { auditScore } from "../scripts/audit-score.mjs";

test("只读核算区分流局待核对、手动结束和损坏的牌谱，继续检查其余桌", (t) => {
  mkdirSync(".local/test-data", { recursive: true });
  const dir = mkdtempSync(".local/test-data/audit-"),
    file = dir + "/score.sqlite";
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => auditScore(file));
  assert.equal(existsSync(file), false);
  const store = new Store(file);
  t.after(() => store.close());
  const a = store.session("合成甲");
  let r = store.create(a, { players: 3 });
  for (const name of ["合成乙", "合成丙"])
    r = store.join(store.session(name), r.code);
  r = store.command(a, r.id, {
    action: "record",
    nonce: "audit-draw",
    version: r.version,
    event: { kind: "draw", riichi: [1], tenpai: [0, 1] },
  });
  r = store.command(a, r.id, {
    action: "finish",
    nonce: "audit-finish",
    version: r.version,
  });
  const before = store.raw(r.id);
  // Recreate a pre-validation record without admitting it through current input checks.
  delete before.rules.match;
  delete before.history[1].end;
  before.history[1].delta = [0, 0, 0];
  before.pot = 1;
  before.history[0].event.tenpai = [0];
  before.history[0].delta = [3000, -2500, -1500];
  before.scores = [38000, 32500, 33500];
  before.history[1].before.scores = [...before.scores];
  store.save(before);
  assert.equal(store.list(a)[0].reviewCount, 1);
  assert.deepEqual(auditScore(file), {
    integrity: true,
    orphanCommands: 0,
    rooms: 1,
    hands: 1,
    manualFinishes: 1,
    emptyRooms: 0,
    unbalancedRooms: 0,
    failedReplays: 0,
    drawsToReview: 1,
  });
  assert.deepEqual(store.raw(r.id), before);
  before.history[0].delta[0] += 100;
  store.save(before);
  const other = store.raw(store.create(a).id);
  other.scores[0] += 100;
  store.save(other);
  store.db.exec(
    "INSERT INTO rooms VALUES ('bad','invalid','{'); INSERT INTO commands VALUES ('gone','unused')",
  );
  store.create(a);
  const report = auditScore(file);
  assert.equal(report.rooms, 4);
  assert.equal(report.failedReplays, 3);
  assert.equal(report.unbalancedRooms, 1);
  assert.equal(report.orphanCommands, 1);
  assert.equal(report.emptyRooms, 2);
});
