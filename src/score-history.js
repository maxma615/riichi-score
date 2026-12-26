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
      const cycle = Math.floor(h.hand / (4 * n));
      const label =
        (cycle ? "第" + (cycle + 1) + "场 · " : "") +
        "东南西北"[Math.floor(h.hand / n) % 4] +
        ((h.hand % n) + 1) +
        "局";
      const changes = h.delta.map((value, i) => ({
        name: name(i),
        value,
        text: signed(value),
        positive: value >= 0,
      }));
      return {
        index,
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
