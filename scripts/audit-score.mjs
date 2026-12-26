// Run beside the database. Never open Store here: its constructor runs migrations.
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { settle, finishMatch } from "../src/scoring.js";

const fields = ["scores", "dealer", "hand", "honba", "pot", "finished"];
const matches = (a, b) => fields.every((k) => isDeepStrictEqual(a[k], b?.[k]));

function replay(room) {
  const { rules, history } = room;
  let state = {
    rules,
    scores: Array(rules.players).fill(rules.start),
    hand: 0,
    dealer: 0,
    honba: 0,
    pot: 0,
    finished: false,
  };
  for (const h of history) {
    if (
      state.finished ||
      !matches(state, h.before) ||
      h.hand !== state.hand ||
      h.honba !== state.honba
    )
      return false;
    if (h.kind === "finish") {
      const delta=Array(rules.players).fill(0);
      finishMatch(state,delta,"手动结束");
      if (!isDeepStrictEqual(h.delta, delta)) return false;
      continue;
    }
    if (!h.event || h.event.kind !== h.kind) return false;
    const { next, delta } = settle(state, h.event, {legacy: true});
    if (!isDeepStrictEqual(delta, h.delta)) return false;
    state = next;
  }
  return matches(state, room);
}

// Aggregate counts only, with one read transaction for the entire report.
export function auditScore(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; BEGIN");
    const report = {
      integrity:
        db.prepare("PRAGMA integrity_check").get().integrity_check === "ok",
      orphanCommands: db
        .prepare(
          "SELECT COUNT(*) AS n FROM commands c WHERE NOT EXISTS (SELECT 1 FROM rooms r WHERE r.id=c.room)",
        )
        .get().n,
      rooms: 0,
      hands: 0,
      manualFinishes: 0,
      emptyRooms: 0,
      unbalancedRooms: 0,
      failedReplays: 0,
      drawsToReview: 0,
    };
    for (const row of db.prepare("SELECT state FROM rooms").iterate()) {
      report.rooms++;
      try {
        const room = JSON.parse(row.state);
        const hands = room.history.filter((h) => h.kind !== "finish");
        const penalties = hands.filter(h => h.kind === "chombo").length;
        report.hands += hands.length - penalties;
        if (penalties) report.penalties = (report.penalties || 0) + penalties;
        report.manualFinishes += room.history.length - hands.length;
        if (!hands.length) report.emptyRooms++;
        if (
          room.scores.reduce((a, b) => a + b, 0) + room.pot * 1000 !==
          room.rules.start * room.rules.players
        )
          report.unbalancedRooms++;
        for (const { event } of hands) {
          if (
            event?.kind === "draw" &&
            event.riichi?.some((seat) => !event.tenpai?.includes(seat))
          )
            report.drawsToReview++;
        }
        if (!replay(room)) report.failedReplays++;
      } catch {
        // Do not print parser errors which can include private input.
        report.failedReplays++;
      }
    }
    return report;
  } finally {
    db.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) {
    console.error("用法：node scripts/audit-score.mjs <score.sqlite 路径>");
    process.exitCode = 2;
  } else {
    const report = auditScore(process.argv[2]);
    console.log(JSON.stringify(report, null, 2));
    if (
      !report.integrity ||
      report.orphanCommands ||
      report.failedReplays ||
      report.unbalancedRooms
    )
      process.exitCode = 1;
  }
}
