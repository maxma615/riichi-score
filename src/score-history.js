// All dates, including the initial selection on devices abroad, use Shanghai time.
export function localStamp(iso = Date.now()) {
  if (iso == null) return "";
  const d = new Date(new Date(iso).getTime() + 28800000);
  return Number.isFinite(d.getTime())
    ? d.toISOString().slice(0, 16).replace("T", " ")
    : "";
}
export function signed(n) {
  return (n > 0 ? "+" : "") + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
export function gameRows(
  games,
  { month = "", query = "", players = 0, status = "" } = {},
) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  let day;
  return games
    .filter((g) => {
      if (players && g.players !== players) return false;
      if (status === "review" && !g.reviewCount) return false;
      if (
        (status === "finished" && !g.finished) ||
        (status === "active" && g.finished)
      )
        return false;
      if (month && !localStamp(g.updatedAt ?? null).startsWith(month))
        return false;
      return terms.every((term) =>
        g.names.some((name) => name.toLowerCase().includes(term)),
      );
    })
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
    .map((g) => {
      const stamp = localStamp(g.updatedAt ?? null);
      const date = stamp.slice(0, 10) || "日期未知";
      const heading = day !== date ? date : "";
      day = date;
      const score = g.scores?.[g.mySeat];
      const rank =
        g.finished && (g.hands || g.penalties) && score !== undefined
          ? 1 +
            g.scores.filter(
              (v, i) => v > score || (v === score && i < g.mySeat),
            ).length
          : 0;
      return {
        id: g.id,
        players: g.players,
        hands: g.hands,
        penalties: g.penalties || 0,
        reviewCount: g.reviewCount || 0,
        finished: g.finished,
        rank,
        heading,
        date,
        time: stamp.slice(11),
        ...(g.events && { events: g.events, names: g.names }),
        namesText: g.names.join(" / "),
        net: g.net,
        netText: signed(g.net),
        state: g.finished
          ? "已结束" +
            (g.endReason && g.endReason !== "手动结束"
              ? " · " + g.endReason
              : "")
          : g.hands || g.penalties
            ? "进行中"
            : "待开局",
      };
    });
}
export function drawWarning(e) {
  return e?.kind === "draw" && e.riichi?.some((i) => !e.tenpai?.includes(i))
    ? "有立直玩家未勾选听牌，请核对罚符和连庄。"
    : "";
}
export function handRows(room) {
  const n = room.rules.players;
  const name = (i) => room.members[i]?.name || "座位 " + (i + 1);
  const events = reviewEvents(room, room.mySeat);
  const names = room.members.map((_, i) => name(i));
  let running = 0;
  return room.history
    .filter((h) => h.kind !== "finish")
    .map((h, index) => {
      const e = h.event;
      const lines = [];
      if (e?.kind === "win") {
        if (e.method === "ron") lines.push("放铳　" + name(e.loser));
        for (const w of e.winners) {
          const points = w.yakuman
            ? (w.yakuman > 1 ? w.yakuman + "倍" : "") + "役满"
            : w.han != null && w.fu != null
              ? w.han + "番" + w.fu + "符"
              : "符番未记录";
          lines.push(
            (e.method === "ron" ? "荣和" : "自摸") +
              "　" +
              name(w.seat) +
              " · " +
              points,
          );
        }
        const pot = (h.before?.pot || 0) + (e.riichi?.length || 0);
        if (pot) lines.push("领取供托　" + pot + " 根");
      }
      if (e?.kind === "chombo") {
        lines.push("违规者　" + name(e.offender) + " · 反向满贯");
        for (let seat = 0; seat < n; seat++) {
          if (seat !== e.offender)
            lines.push(
              name(e.offender) +
                " → " +
                name(seat) +
                "　" +
                signed(
                  h.delta[seat] -
                    (h.end?.potSeat === seat ? h.end.potIncome : 0),
                ) +
                " 点",
            );
        }
        if (!h.end)
          lines.push(
            "原局重打，本场不变，保留此前供托 " +
              (h.before?.pot || 0) +
              " 根。",
          );
      }
      if (e?.kind === "draw")
        lines.push("听牌　" + (e.tenpai?.map(name).join("、") || "无人听牌"));
      if (e?.kind === "draw" && e.nagashi?.length)
        lines.push(
          "流局满贯　" + e.nagashi.map(name).join("、") + " · 不收听牌罚符",
        );
      if (e?.kind === "abort" && e.abortReason)
        lines.push("途中流局　" + e.abortReason);
      if (h.end) {
        lines.push("终局　" + h.end.reason);
        if (h.end.potIncome)
          lines.push(
            "终局供托　" +
              name(h.end.potSeat) +
              " 领取 " +
              h.end.potIncome +
              " 点",
          );
      }
      if (e?.riichi?.length)
        lines.push("立直　" + e.riichi.map(name).join("、"));
      const label = handLabel(h.hand, n);
      const changes = h.delta.map((value, i) => ({
        name: name(i),
        value,
        text: signed(value),
        positive: value >= 0,
      }));
      const [outcome, note] = handCaption(events[index], names);
      running += changes[room.mySeat]?.value || 0;
      return {
        index,
        outcome,
        note,
        running: signed(running),
        label,
        dealerName: h.before?.dealer == null ? "未记录" : name(h.before.dealer),
        honba: h.honba,
        penalty: h.kind === "chombo",
        description: h.description,
        changes,
        lines,
        warning: drawWarning(e),
        time: localStamp(h.createdAt ?? null),
        mine: changes[room.mySeat],
        createdAt: h.createdAt,
      };
    })
    .reverse();
}

// One bar per hand. A shared zero line keeps gains and losses comparable.
export function scorePath(rows) {
  let total = 0,
    peak = 0,
    low = 0;
  const values = rows
    .slice()
    .reverse()
    .map((h) => {
      total += h.mine?.value ?? 0;
      peak = Math.max(total, peak);
      low = Math.min(total, low);
      return {
        index: h.index,
        label:
          h.label + " · " + h.honba + "本场" + (h.penalty ? " · 诈胡罚付" : ""),
        value: total,
        text: signed(total),
      };
    });
  const scale = 44 / Math.max(1, peak, -low);
  return {
    peak: signed(peak),
    low: signed(low),
    values: values.map((v) => ({
      ...v,
      top: 50 - scale * Math.max(0, v.value),
      height: Math.max(2, Math.abs(v.value) * scale),
    })),
  };
}

// Summarize all matching completed games, independent of pagination.
export function groupResult(rows) {
  const ranked = rows.filter((g) => g.rank);
  if (!ranked.length) return "";
  const first = ranked.filter((g) => g.rank === 1).length;
  const net = ranked.reduce((sum, g) => sum + g.net, 0);
  return `已结算 ${ranked.length} 场 · 一位 ${first} 次 · 净点 ${signed(net)}`;
}

// Minimal personal data for the review screen. Seat references use the current
// table names on the client, so a rename also updates older summaries.
export function reviewEvents(room, seat) {
  const events = [];
  for (const h of room.history) {
    const e = h.event || {},
      kind = e.kind || h.kind;
    const delta = h.delta[seat];
    if (kind === "finish" && !delta) continue;
    const winners = e.winners || [];
    const mine = winners.find((w) => w.seat === seat);
    const role =
      kind === "win"
        ? mine
          ? e.method
          : e.loser === seat
            ? "loss"
            : e.method === "tsumo"
              ? "paid"
              : "other"
        : kind === "draw" && e.nagashi?.includes(seat)
          ? "nagashi"
          : kind;
    const points = mine || winners[0];
    const fu = points?.yakuman
      ? (points.yakuman > 1 ? points.yakuman + "倍" : "") + "役满"
      : points?.han && points?.fu
        ? points.han + "番" + points.fu + "符"
        : "";
    events.push({
      at: h.createdAt,
      hand: h.hand,
      honba: h.honba,
      delta,
      role,
      ...(e.riichi?.includes(seat) && { reach: true }),
      ...(kind === "win" && {
        winners: winners.map((w) => w.seat),
        from: e.loser,
        fu,
      }),
      ...(kind === "draw" && {
        ready: e.tenpai?.includes(seat),
        mangan: !!e.nagashi?.length,
      }),
      ...(kind === "abort" && { reason: e.abortReason }),
      ...(kind === "chombo" && { offender: e.offender }),
    });
  }
  return events;
}

function handCaption(e, names) {
  const winners = (e.winners || []).map((i) => names[i]).join("、");
  const fu =
    e.fu && (e.winners.length === 1 || e.role === "ron") ? " · " + e.fu : "";
  switch (e.role) {
    case "tsumo":
      return ["自摸", (names.length === 3 ? "两家支付" : "三家支付") + fu];
    case "ron":
      return ["荣和", names[e.from] + " 放铳" + fu];
    case "loss":
      return ["放铳", winners + " 荣和" + fu];
    case "paid":
      return ["被自摸", winners + " 自摸" + fu];
    case "other":
      return ["他家荣和", names[e.from] + " → " + winners + fu];
    case "nagashi":
      return ["流局满贯", "满贯自摸支付"];
    case "draw":
      return [e.mangan ? "流局满贯" : "荒牌流局", e.ready ? "听牌" : "未听"];
    case "abort":
      return [e.reason || "途中流局", "连庄 · 供托保留"];
    case "chombo":
      return ["诈胡罚付", names[e.offender] + " 违规"];
    case "finish":
      return ["终局供托", "手动结束"];
    default:
      return ["记录", ""];
  }
}

// The analysis and the list share one set of tables, even across month
// boundaries. A manual deposit payout affects net points but never hand rates.
export function reviewModel(rows, byHand = false, focus = "") {
  const hands = [],
    tables = [],
    ranks = [0, 0, 0, 0];
  let wins = 0,
    losses = 0,
    draws = 0,
    reach = 0,
    reachWins = 0,
    tsumo = 0,
    paid = 0,
    gain = 0,
    cost = 0,
    count = 0;
  for (const g of rows.slice().reverse()) {
    if (!g.hands && !g.penalties && !g.net) continue;
    if (g.rank) ranks[g.rank - 1]++;
    tables.push({
      id: g.id,
      at: g.date + " " + g.time,
      label: (g.players === 3 ? "三麻" : "四麻") + " · " + g.hands + "局",
      title: g.rank ? g.rank + "位" : g.state,
      note: g.namesText,
      delta: g.net,
    });
    (g.events || []).forEach((e, index) => {
      const win = e.role === "tsumo" || e.role === "ron";
      if (!["chombo", "finish"].includes(e.role)) count++;
      if (win) {
        wins++;
        gain += e.delta;
      }
      if (e.role === "tsumo") tsumo++;
      if (e.role === "loss") {
        losses++;
        cost += e.delta;
      }
      if (e.role === "paid") paid++;
      if (["abort", "draw", "nagashi"].includes(e.role)) draws++;
      if (e.reach) {
        reach++;
        if (win) reachWins++;
      }
      const [title, note] = handCaption(e, g.names);
      const label =
        e.role === "finish"
          ? "终局"
          : handLabel(e.hand, g.players) + " " + (e.honba || 0) + "本场";
      hands.push({
        id: g.id,
        index: e.role === "finish" ? undefined : index,
        at: localStamp(e.at ?? null) || g.date + " " + g.time,
        stamp: e.at || "",
        title,
        note: (e.reach ? "立直 · " : "") + note,
        delta: e.delta,
        label,
        role: e.role,
        players: g.players,
      });
    });
  }
  const ranked = ranks.reduce((a, b) => a + b, 0);
  const rate = (n, d = count) =>
    d ? ((n * 100) / d).toFixed(1).replace(/\.0$/, "") + "%" : "—";
  const mean = (n, d) => (d ? signed(Math.round(n / d)) : "—");
  const stats = [
    ["和牌率", rate(wins), wins + " 次"],
    ["放铳率", rate(losses), losses + " 次"],
    ["立直率", rate(reach), reach + " 次"],
    [
      "平均顺位",
      ranked
        ? (ranks.reduce((a, b, i) => a + b * (i + 1), 0) / ranked).toFixed(2)
        : "—",
      ranked + " 场完赛",
    ],
  ];
  const details = [
    ["自摸 / 荣和", tsumo + " / " + (wins - tsumo)],
    ["被自摸 / 流局", paid + " / " + draws],
    ["和牌局均收支", mean(gain, wins)],
    ["放铳局均收支", mean(cost, losses)],
    ["立直后和牌率", rate(reachWins, reach)],
    ["一位率", rate(ranks[0], ranked)],
  ];
  const series = byHand
    ? hands.sort((a, b) => a.stamp.localeCompare(b.stamp))
    : tables;
  let net = 0,
    peak = 0,
    low = 0;
  for (const v of series) {
    net += v.delta;
    v.total = signed(net);
    v.value = net;
    v.change = signed(v.delta);
    peak = Math.max(peak, net);
    low = Math.min(low, net);
  }
  const y = (v) => (peak === low ? 50 : 9 + ((peak - v) * 82) / (peak - low));
  const zero = y(0);
  const points = series.map((v, i) => ({
    ...v,
    x: ((i + 1) * 100) / series.length,
    y: y(v.value),
  }));
  const matches = points.filter(
    (v) =>
      !byHand ||
      !focus ||
      (focus === "win" ? ["tsumo", "ron"].includes(v.role) : v.role === focus),
  );
  return {
    stats,
    details,
    ranks,
    ranked,
    net,
    total: signed(net),
    peak: signed(peak),
    low: signed(low),
    zero,
    count,
    tables: tables.length,
    points,
    entries: matches.slice().reverse(),
  };
}

function handLabel(hand, n) {
  const cycle = Math.floor(hand / (4 * n));
  return (
    (cycle ? "第" + (cycle + 1) + "场 · " : "") +
    "东南西北"[Math.floor(hand / n) % 4] +
    ((hand % n) + 1) +
    "局"
  );
}
