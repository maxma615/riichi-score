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
function winTier(w, kiriage = false) {
  if (!w) return "";
  if (w.yakuman > 0 || w.han >= 13) return "yakuman";
  if (w.han >= 11) return "sanbaiman";
  if (w.han >= 8) return "baiman";
  if (w.han >= 6) return "haneman";
  if (
    w.han >= 5 ||
    (w.han === 4 && (w.fu >= 40 || (kiriage && w.fu >= 30))) ||
    (w.han === 3 && (w.fu >= 70 || (kiriage && w.fu >= 60)))
  )
    return "mangan";
  return w.han ? "base" : "";
}
export function gameRows(
  games,
  {
    month = "",
    days = 0,
    date = "",
    query = "",
    players = 0,
    rounds = 0,
    status = "",
    now = Date.now(),
  } = {},
) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const cutoff = days > 0 ? now - days * 86400000 : 0;
  let day;
  return games
    .filter((g) => {
      if (players && g.players !== players) return false;
      if (rounds && (g.rounds || 0) !== rounds) return false;
      if (status === "review" && !g.reviewCount) return false;
      if (
        (status === "finished" && !g.finished) ||
        (status === "active" && g.finished)
      )
        return false;
      if (date) {
        if (!localStamp(g.updatedAt ?? null).startsWith(date)) return false;
      } else if (cutoff) {
        const ts = g.updatedAt ? new Date(g.updatedAt).getTime() : NaN;
        if (!Number.isFinite(ts) || ts < cutoff) return false;
      } else if (month && !localStamp(g.updatedAt ?? null).startsWith(month)) {
        return false;
      }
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
        rounds: g.rounds || 0,
        mySeat: g.mySeat ?? -1,
        hands: g.hands,
        penalties: g.penalties || 0,
        reviewCount: g.reviewCount || 0,
        finished: g.finished,
        endReason: g.endReason || "",
        rank,
        heading,
        date,
        time: stamp.slice(11),
        updatedAt: g.updatedAt ?? null,
        ...(g.scores && { scores: g.scores }),
        ...(g.start != null && { start: g.start }),
        ...(g.createdAt !== undefined && { createdAt: g.createdAt }),
        ...(g.events && { events: g.events, names: g.names }),
        ...(g.names && !g.events && { names: g.names }),
        ...(g.memberIds && { memberIds: g.memberIds }),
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

// One point per hand for single-table trend chart (compatible with bar & SVG line).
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
        outcome: h.outcome || "",
        delta: h.mine?.value ?? 0,
        change: signed(h.mine?.value ?? 0),
        value: total,
        text: signed(total),
      };
    });
  const scale = 44 / Math.max(1, peak, -low);
  const y = (v) => (peak === low ? 50 : 12 + ((peak - v) * 76) / (peak - low));
  const zero = y(0);
  const len = values.length;
  return {
    peak: signed(peak),
    low: signed(low),
    zero,
    values: values.map((v, i) => ({
      ...v,
      x: len <= 1 ? 50 : ((i + 1) * 100) / len,
      y: y(v.value),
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
  const kiriage = !!room.rules?.kiriage;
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
    const tier = kind === "win" ? winTier(points, kiriage) : "";
    const dealer =
      h.before?.dealer != null ? h.before.dealer === seat : undefined;
    events.push({
      at: h.createdAt,
      hand: h.hand,
      honba: h.honba,
      delta,
      ...(Array.isArray(h.delta) && { deltas: [...h.delta] }),
      role,
      dealerSeat: h.before?.dealer ?? null,
      ...(dealer !== undefined && { dealer }),
      ...(e.riichi?.includes(seat) && { reach: true }),
      ...(e.riichi?.length && { riichiSeats: [...e.riichi] }),
      ...(e.tenpai?.length && { tenpaiSeats: [...e.tenpai] }),
      ...(kind === "win" && {
        winners: winners.map((w) => w.seat),
        from: e.loser,
        fu,
        ...(tier && { tier }),
        ...(role === "loss" &&
          winners.length > 1 && {
            winDeltas: winners.map((w) => h.delta[w.seat] || 0),
          }),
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

const TIER_META = [
  ["base", "1–3番"],
  ["mangan", "满贯"],
  ["haneman", "跳满"],
  ["baiman", "倍满"],
  ["sanbaiman", "三倍满"],
  ["yakuman", "役满"],
];

// The analysis, peer matchup matrix, and list share one set of tables, even
// across month boundaries. Manual finish payouts and chombo affect net points
// without inflating hand counts or rates.
export function reviewModel(rows, byHand = false, focus = "") {
  const hands = [],
    tables = [],
    ranks = [0, 0, 0, 0],
    ranks4 = [0, 0, 0, 0],
    ranks3 = [0, 0, 0],
    tierCounts = Object.fromEntries(TIER_META.map(([k]) => [k, 0])),
    peersMap = new Map();
  let wins = 0,
    losses = 0,
    draws = 0,
    exhaustDraws = 0,
    tenpaiDraws = 0,
    reach = 0,
    reachWins = 0,
    reachLosses = 0,
    reachNet = 0,
    damaWins = 0,
    tsumo = 0,
    paid = 0,
    gain = 0,
    cost = 0,
    count = 0,
    maxGain = 0,
    maxLoss = 0,
    chomboCount = 0,
    chomboNet = 0,
    dealerHands = 0,
    dealerWins = 0,
    dealerLosses = 0,
    dealerNet = 0,
    maxDealerStreak = 0,
    childHands = 0,
    childWins = 0,
    childLosses = 0,
    childNet = 0;

  const ensurePeer = (key, name) => {
    let p = peersMap.get(key);
    if (!p) {
      p = {
        id: key,
        name,
        tables: 0,
        hands: 0,
        net: 0,
        ronWins: 0,
        ronGain: 0,
        ronLosses: 0,
        ronLoss: 0,
      };
      peersMap.set(key, p);
    }
    return p;
  };

  for (const g of rows.slice().reverse()) {
    if (!g.hands && !g.penalties && !g.net) continue;
    if (g.rank) {
      ranks[g.rank - 1]++;
      if (g.players === 3 && g.rank <= 3) ranks3[g.rank - 1]++;
      if (g.players === 4 && g.rank <= 4) ranks4[g.rank - 1]++;
    }
    tables.push({
      id: g.id,
      at: g.date + " " + g.time,
      label: (g.players === 3 ? "三麻" : "四麻") + " · " + g.hands + "局",
      title: g.rank ? g.rank + "位" : g.state,
      note: g.namesText,
      delta: g.net,
    });
    const names = g.names || [];
    const memberIds = g.memberIds || [];
    const seatPeers = [];
    for (let s = 0; s < names.length; s++) {
      if (s === g.mySeat || !names[s] || names[s] === "空位") {
        seatPeers.push(null);
        continue;
      }
      const key = memberIds[s] || "name:" + names[s];
      const p = ensurePeer(key, names[s]);
      p.tables++;
      p.hands += g.hands || 0;
      p.net += g.net || 0;
      seatPeers.push(p);
    }

    let streak = 0;
    (g.events || []).forEach((e, index) => {
      const win = e.role === "tsumo" || e.role === "ron";
      const realHand = !["chombo", "finish"].includes(e.role);
      if (realHand) {
        count++;
        if (e.delta > maxGain) maxGain = e.delta;
        if (e.delta < maxLoss) maxLoss = e.delta;
      } else if (e.role === "chombo") {
        chomboCount++;
        chomboNet += e.delta;
      }
      if (realHand && e.dealer !== undefined) {
        if (e.dealer) {
          dealerHands++;
          dealerNet += e.delta;
          if (win) dealerWins++;
          if (e.role === "loss") dealerLosses++;
          streak = e.honba ? e.honba + 1 : streak + 1;
          if (streak > maxDealerStreak) maxDealerStreak = streak;
        } else {
          streak = 0;
          childHands++;
          childNet += e.delta;
          if (win) childWins++;
          if (e.role === "loss") childLosses++;
        }
      }
      if (win) {
        wins++;
        gain += e.delta;
        if (!e.reach) damaWins++;
        if (e.tier && tierCounts[e.tier] != null) tierCounts[e.tier]++;
      }
      if (e.role === "tsumo") tsumo++;
      if (e.role === "ron" && seatPeers[e.from]) {
        seatPeers[e.from].ronWins++;
        seatPeers[e.from].ronGain += e.delta;
      }
      if (e.role === "loss") {
        losses++;
        cost += e.delta;
        const ws = e.winners || [];
        ws.forEach((seat, wi) => {
          const p = seatPeers[seat];
          if (!p) return;
          p.ronLosses++;
          const paidAmt =
            ws.length === 1
              ? Math.abs(e.delta)
              : Math.abs(e.winDeltas?.[wi] || Math.round(e.delta / ws.length));
          p.ronLoss += paidAmt;
        });
      }
      if (e.role === "paid") paid++;
      if (["abort", "draw", "nagashi"].includes(e.role)) draws++;
      if (e.role === "draw" || e.role === "nagashi") {
        exhaustDraws++;
        if (e.ready) tenpaiDraws++;
      }
      if (e.reach) {
        reach++;
        reachNet += e.delta;
        if (win) reachWins++;
        if (e.role === "loss") reachLosses++;
      }
      const [title, note] = handCaption(e, names);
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
        reach: !!e.reach,
        manganPlus: !!e.tier && e.tier !== "base",
        players: g.players,
      });
    });
  }

  const ranked = ranks.reduce((a, b) => a + b, 0);
  const ranked4 = ranks4.reduce((a, b) => a + b, 0);
  const ranked3 = ranks3.reduce((a, b) => a + b, 0);
  const rate = (n, d = count) =>
    d ? ((n * 100) / d).toFixed(1).replace(/\.0$/, "") + "%" : "—";
  const pctNum = (n, d) => (d ? Math.round((n * 1000) / d) / 10 : 0);
  const mean = (n, d) => (d ? signed(Math.round(n / d)) : "—");
  const avgRank = (arr, total) =>
    total
      ? (arr.reduce((a, b, i) => a + b * (i + 1), 0) / total).toFixed(2)
      : "—";

  const stats = [
    ["和牌率", rate(wins), wins + " 次"],
    ["放铳率", rate(losses), losses + " 次"],
    ["立直率", rate(reach), reach + " 次"],
    ["平均顺位", avgRank(ranks, ranked), ranked + " 场完赛"],
  ];
  const details = [
    ["自摸 / 荣和", tsumo + " / " + (wins - tsumo)],
    ["被自摸 / 流局", paid + " / " + draws],
    ["和牌局均收支", mean(gain, wins)],
    ["放铳局均收支", mean(cost, losses)],
    ["立直后和牌率", rate(reachWins, reach)],
    ["一位率", rate(ranks[0], ranked)],
  ];

  const makeRankPack = (arr, total) => ({
    counts: arr,
    total,
    avg: avgRank(arr, total),
    firstRate: rate(arr[0], total),
    top2Rate: rate((arr[0] || 0) + (arr[1] || 0), total),
    lastAvoidRate: rate(total - (arr[arr.length - 1] || 0), total),
    bars: arr.map((c, i) => ({
      place: i + 1,
      label: i + 1 + "位",
      count: c,
      pct: pctNum(c, total),
    })),
  });
  const rankSummary = {
    mixed: ranked4 > 0 && ranked3 > 0,
    p4: makeRankPack(ranks4, ranked4),
    p3: makeRankPack(ranks3, ranked3),
    active:
      ranked3 > 0 && ranked4 === 0
        ? makeRankPack(ranks3, ranked3)
        : makeRankPack(ranks4, ranked4),
  };

  const tierTotal = Object.values(tierCounts).reduce((a, b) => a + b, 0);
  const tiers = TIER_META.map(([id, label]) => ({
    id,
    label,
    count: tierCounts[id],
    pct: pctNum(tierCounts[id], tierTotal),
  }));

  const combat = {
    attack: [
      { label: "和牌均收支", value: mean(gain, wins), sub: wins + " 次和牌" },
      { label: "自摸占比", value: rate(tsumo, wins), sub: tsumo + " 次自摸" },
      {
        label: "默听和牌",
        value: rate(damaWins, wins),
        sub: damaWins + " 次非立直",
      },
      {
        label: "单局最高",
        value: maxGain ? signed(maxGain) : "—",
        sub: "单局峰值收入",
      },
    ],
    defense: [
      {
        label: "放铳均失点",
        value: mean(cost, losses),
        sub: losses + " 次放铳",
      },
      { label: "被自摸率", value: rate(paid), sub: paid + " 次被自摸" },
      {
        label: "荒牌听牌率",
        value: rate(tenpaiDraws, exhaustDraws),
        sub: tenpaiDraws + "/" + exhaustDraws + " 次流局",
      },
      {
        label: "单局最大支出",
        value: maxLoss ? signed(maxLoss) : "—",
        sub: "单局最大失分",
      },
    ],
    riichi: [
      { label: "立直率", value: rate(reach), sub: reach + " 次立直" },
      {
        label: "立直和牌率",
        value: rate(reachWins, reach),
        sub: reachWins + " 次和牌",
      },
      {
        label: "立直放铳率",
        value: rate(reachLosses, reach),
        sub: reachLosses + " 次放铳",
      },
      {
        label: "立直均收支",
        value: mean(reachNet, reach),
        sub: "含供托与失分",
      },
    ],
    tiers,
    tierTotal,
    dealerVsChild: {
      hasData: dealerHands > 0 || childHands > 0,
      dealer: {
        hands: dealerHands,
        winRate: rate(dealerWins, dealerHands),
        dealinRate: rate(dealerLosses, dealerHands),
        avgDelta: mean(dealerNet, dealerHands),
        maxStreak: maxDealerStreak,
      },
      child: {
        hands: childHands,
        winRate: rate(childWins, childHands),
        dealinRate: rate(childLosses, childHands),
        avgDelta: mean(childNet, childHands),
      },
    },
    chomboCount,
    chomboNet,
  };

  const peers = [...peersMap.values()]
    .map((p) => {
      const directNet = p.ronGain - p.ronLoss;
      return {
        ...p,
        netText: signed(p.net),
        directNet,
        directText: signed(directNet),
      };
    })
    .sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  const bestPeer = peers.find((p) => p.net > 0) || null;
  const worstPeer = [...peers].reverse().find((p) => p.net < 0) || null;
  const directSorted = peers
    .filter((p) => p.ronWins || p.ronLosses)
    .sort((a, b) => b.directNet - a.directNet);
  const preyPeer = directSorted.find((p) => p.directNet > 0) || null;
  const nemesisPeer =
    [...directSorted].reverse().find((p) => p.directNet < 0) || null;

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
    x: series.length === 1 ? 50 : ((i + 1) * 100) / series.length,
    y: y(v.value),
  }));
  const matches = points.filter((v) => {
    if (!byHand || !focus) return true;
    if (focus === "win") return v.role === "tsumo" || v.role === "ron";
    if (focus === "reach") return v.reach;
    if (focus === "mangan") return v.manganPlus;
    if (focus === "draw")
      return v.role === "draw" || v.role === "abort" || v.role === "nagashi";
    return v.role === focus;
  });
  return {
    stats,
    details,
    ranks,
    ranked,
    rankSummary,
    combat,
    peers,
    bestPeer,
    worstPeer,
    preyPeer,
    nemesisPeer,
    net,
    total: signed(net),
    avgNet: mean(net, tables.length),
    peak: signed(peak),
    low: signed(low),
    zero,
    startLabel: points[0] ? points[0].at.slice(5, 10) : "",
    endLabel: points.length ? points[points.length - 1].at.slice(5, 10) : "",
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
