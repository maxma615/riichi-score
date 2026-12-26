import { points, settle, targetPoints } from "./scoring.js";
export function matchInfo(room, end) {
  const target = targetPoints(room.rules),
    n = room.rules.players;
  const normal = n * room.rules.rounds;
  const wind = room.rules.rounds === 1 ? "南" : "西";
  const inExtra = !!target && room.hand >= normal;
  const phase = inExtra
    ? wind + "入延长"
    : room.hand === normal - 1
      ? "末局"
      : "";
  const cutoff = target === 40000 ? "40,000" : "30,000";
  const round =
    "东南西北"[Math.floor(room.hand / n) % 4] + ((room.hand % n) + 1) + "局";
  const last = room.history?.[room.history.length - 1];
  const result = end || (room.finished && last?.end);
  const notes = [];
  if (result) {
    notes.push(result.reason);
    if (result.reason === "击飞")
      notes.push(
        room.scores
          .map((v, i) =>
            v < 0
              ? (room.members?.[i]?.name || "座位 " + (i + 1)) + " " + v + " 点"
              : "",
          )
          .filter(Boolean)
          .join("、"),
      );
    if (result.potIncome)
      notes.push(
        "终局供托 " +
          result.potIncome +
          " 点归 " +
          (room.members?.[result.potSeat]?.name || "一位"),
      );
  }
  return {
    round,
    target,
    inExtra,
    phase,
    result: notes.join(" · "),
    rule: !target
      ? ""
      : inExtra
        ? wind + "入延长 · 达到 " + cutoff + " 点结算，最多到" + wind + n + "局"
        : (phase ? phase + " · " : "") +
          "一位未满 " +
          cutoff +
          " 点则" +
          wind +
          "入 · 负分击飞",
  };
}

export function roundStatus(room) {
  let repeats = 0;
  for (const h of [...(room.history || [])].reverse()) {
    if (h.kind === "finish" || h.kind === "chombo") continue;
    if (h.hand !== room.hand) break;
    repeats++;
  }
  return {
    honba: room.honba,
    repeats,
    label: repeats ? `连庄 ${repeats} 次` : "首次坐庄",
    dealerName: room.members?.[room.dealer]?.name || `座位 ${room.dealer + 1}`,
  };
}
export function settlementView(room, event) {
  const settled = settle(room, event),
    n = room.rules.players;
  const rows = Array.from({ length: n }, (_, seat) => ({
    seat,
    name: room.members?.[seat]?.name || `座位 ${seat + 1}`,
    base: 0,
    bonus: 0,
    total: 0,
    riichi: (event.riichi || []).includes(seat) ? 1000 : 0,
    value: settled.delta[seat],
    positive: settled.delta[seat] >= 0,
  }));
  const transfers = [];
  if (event.kind === "win") {
    for (const w of event.winners) {
      const q = {
        ...w,
        method: event.method,
        players: n,
        dealer: w.seat === room.dealer,
        kiriage: room.rules.kiriage,
        kazoe: room.rules.kazoe,
      };
      const base = points({ ...q, honba: 0 }),
        final = points({
          ...q,
          honba:
            targetPoints(room.rules) && w.seat !== settled.potSeat
              ? 0
              : room.honba,
        });
      const payers =
        event.method === "ron"
          ? [event.loser]
          : Array.from({ length: n }, (_, i) => i).filter((i) => i !== w.seat);
      for (const payer of payers) {
        const key =
          event.method === "ron"
            ? "ron"
            : payer === room.dealer
              ? "parent"
              : "child";
        const payment = {
          from: payer,
          to: w.seat,
          fromName: rows[payer].name,
          toName: rows[w.seat].name,
          base: base[key],
          bonus: final[key] - base[key],
          total: final[key],
        };
        transfers.push(payment);
        rows[payer].base += payment.base;
        rows[payer].bonus += payment.bonus;
        rows[payer].total += payment.total;
      }
    }
  }
  if (event.kind === "chombo") {
    const payer = rows[event.offender];
    payer.total = payer.base = 0;
    for (const row of rows) {
      if (row.seat !== payer.seat) {
        const amount =
          row.seat === room.dealer || payer.seat === room.dealer ? 4000 : 2000;
        payer.total += amount;
        payer.base += amount;
        transfers.push({
          from: payer.seat,
          to: row.seat,
          fromName: payer.name,
          toName: row.name,
          base: amount,
          bonus: 0,
          total: amount,
        });
      }
    }
  }
  if (event.kind === "draw" && event.nagashi?.length) {
    for (const to of event.nagashi)
      for (const row of rows) {
        if (row.seat === to) continue;
        const total =
          row.seat === room.dealer || to === room.dealer ? 4000 : 2000;
        transfers.push({
          from: row.seat,
          to,
          fromName: row.name,
          toName: rows[to].name,
          total,
          base: total,
          bonus: 0,
        });
      }
  }
  const info = matchInfo(settled.next, settled.end);
  const continuing =
    settled.next.dealer === room.dealer && settled.next.hand === room.hand;
  const next = {
    round: info.round,
    result: info.result,
    extension: !settled.next.finished && info.inExtra ? info.phase : "",
    honba: settled.next.honba,
    dealerName: rows[settled.next.dealer].name,
    finished: !!settled.next.finished,
    label:
      settled.next.finished
        ? "本场结束"
        : event.kind === "chombo"
          ? "原局重打"
          : continuing
            ? `连庄 ${roundStatus(room).repeats + 1} 次`
            : "换庄",
    hand: settled.next.hand,
  };
  return {
    rows,
    transfers,
    next,
    winning: event.kind === "win",
    nagashi: event.kind === "draw" && !!event.nagashi?.length,
    penalty: event.kind === "chombo",
    potName: rows[settled.potSeat ?? settled.end?.potSeat]?.name || "",
    potIncome:
      event.kind === "win"
        ? (room.pot + (event.riichi || []).length) * 1000
        : settled.end?.potIncome || 0,
    description: settled.description,
  };
}
