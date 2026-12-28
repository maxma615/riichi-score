import { localStamp, signed } from "./score-history.js";

const DAY_MS = 86400000;

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function piecewise(val, anchors) {
  if (!Number.isFinite(val)) return 0;
  if (val <= anchors[0][0]) return clamp(anchors[0][1]);
  for (let i = 1; i < anchors.length; i++) {
    const [x0, y0] = anchors[i - 1];
    const [x1, y1] = anchors[i];
    if (val <= x1) {
      const t = x1 === x0 ? 0 : (val - x0) / (x1 - x0);
      return clamp(y0 + t * (y1 - y0));
    }
  }
  return clamp(anchors[anchors.length - 1][1]);
}

function fmtPct(ratio) {
  return (ratio * 100).toFixed(1).replace(/\.0$/, "") + "%";
}

function isPlayableHand(e) {
  return e && e.role !== "chombo" && e.role !== "finish";
}

function seatEventDelta(e, seat, mySeat) {
  if (Array.isArray(e.deltas) && typeof e.deltas[seat] === "number") {
    return e.deltas[seat];
  }
  if (seat === mySeat && typeof e.delta === "number") {
    return e.delta;
  }
  return 0;
}

function seatDidWin(e, seat, mySeat) {
  if (Array.isArray(e.winners)) return e.winners.includes(seat);
  if (seat === mySeat) return e.role === "tsumo" || e.role === "ron";
  return false;
}

function seatDidDealin(e, seat, mySeat) {
  if (typeof e.from === "number" && Array.isArray(e.winners) && e.winners.length > 0) {
    return e.from === seat;
  }
  if (seat === mySeat) return e.role === "loss";
  return false;
}

function seatDidRiichi(e, seat, mySeat) {
  if (Array.isArray(e.riichiSeats)) return e.riichiSeats.includes(seat);
  if (seat === mySeat) return !!e.reach;
  return false;
}

function seatWasDealer(e, seat, mySeat) {
  if (e.dealerSeat != null) return e.dealerSeat === seat;
  if (seat === mySeat && typeof e.dealer === "boolean") return e.dealer;
  return null;
}

function seatWasTenpai(e, seat, mySeat) {
  if (Array.isArray(e.tenpaiSeats)) return e.tenpaiSeats.includes(seat);
  if (seat === mySeat) return !!e.ready;
  return false;
}

function seatGameRank(g, seat) {
  if (!g.finished || !(g.hands || g.penalties)) return 0;
  if (!Array.isArray(g.scores) || typeof g.scores[seat] !== "number") {
    return seat === g.mySeat && g.rank ? g.rank : 0;
  }
  const score = g.scores[seat];
  return (
    1 +
    g.scores.filter((v, i) => v > score || (v === score && i < seat)).length
  );
}

function seatGameNet(g, seat) {
  if (seat === g.mySeat && typeof g.net === "number") return g.net;
  if (Array.isArray(g.scores) && typeof g.scores[seat] === "number") {
    const start = g.start ?? (g.players === 3 ? 35000 : 25000);
    return g.scores[seat] - start;
  }
  let sum = 0;
  for (const e of g.events || []) {
    sum += seatEventDelta(e, seat, g.mySeat);
  }
  return sum;
}

function directRonAmount(e, wSeat, wIdx, loserSeat, mySeat) {
  const winners = e.winners || [];
  if (Array.isArray(e.deltas) && typeof e.deltas[wSeat] === "number") {
    return Math.max(0, e.deltas[wSeat]);
  }
  if (wSeat === mySeat && typeof e.delta === "number") {
    return Math.max(0, e.delta);
  }
  if (loserSeat === mySeat && typeof e.delta === "number") {
    if (winners.length <= 1) return Math.abs(e.delta);
    if (Array.isArray(e.winDeltas) && typeof e.winDeltas[wIdx] === "number") {
      return Math.abs(e.winDeltas[wIdx]);
    }
    return Math.abs(Math.round(e.delta / winners.length));
  }
  return 0;
}

function computeSeatAxes(gameSeats, label) {
  let hands = 0;
  let wins = 0;
  let winGain = 0;
  let dealins = 0;
  let riichiCount = 0;
  let riichiWins = 0;
  let riichiNet = 0;
  let dealerHands = 0;
  let dealerHolds = 0;
  let finishedGames = 0;
  let lastPlaceCount = 0;

  for (const { game: g, seat } of gameSeats) {
    const rank = seatGameRank(g, seat);
    if (rank > 0) {
      finishedGames++;
      if (rank === g.players) lastPlaceCount++;
    }
    for (const e of g.events || []) {
      if (!isPlayableHand(e)) continue;
      hands++;
      const won = seatDidWin(e, seat, g.mySeat);
      const dealt = seatDidDealin(e, seat, g.mySeat);
      const riichi = seatDidRiichi(e, seat, g.mySeat);
      const isDealer = seatWasDealer(e, seat, g.mySeat);
      const delta = seatEventDelta(e, seat, g.mySeat);

      if (won) {
        wins++;
        winGain += delta;
      }
      if (dealt) {
        dealins++;
      }
      if (riichi) {
        riichiCount++;
        riichiNet += delta;
        if (won) riichiWins++;
      }
      if (isDealer === true) {
        dealerHands++;
        const isDraw = e.role === "draw" || e.role === "nagashi";
        if (won || (isDraw && seatWasTenpai(e, seat, g.mySeat))) {
          dealerHolds++;
        }
      }
    }
  }

  // 1. 和牌力: 0% → 0, 22% → 55, 35%+ → 100
  const winRate = hands ? wins / hands : 0;
  const winScore = hands
    ? Math.round(
        piecewise(winRate * 100, [
          [0, 0],
          [22, 55],
          [35, 100],
        ]),
      )
    : 0;

  // 2. 打点力: 2,000 → 20, 6,000 → 60, 10,000+ → 100
  const avgWinVal = wins ? winGain / wins : 0;
  const avgWinScore = wins
    ? Math.round(
        piecewise(avgWinVal, [
          [0, 0],
          [2000, 20],
          [6000, 60],
          [10000, 100],
        ]),
      )
    : 0;

  // 3. 立直效: riichi win rate (60%) + avg net per riichi hand (40%)
  let riichiScore = 0;
  let riichiRaw = "样本不足";
  if (riichiCount > 0) {
    const rWinRate = riichiWins / riichiCount;
    const rAvgNet = riichiNet / riichiCount;
    const rWinSub = piecewise(rWinRate * 100, [
      [0, 10],
      [45, 60],
      [70, 100],
    ]);
    const rNetSub = piecewise(rAvgNet, [
      [-3000, 10],
      [1500, 60],
      [5000, 100],
    ]);
    riichiScore = Math.round(clamp(0.6 * rWinSub + 0.4 * rNetSub));
    riichiRaw = `和${fmtPct(rWinRate)} · ${signed(Math.round(rAvgNet))}`;
  }

  // 4. 连庄力: dealer hold rate (won or tenpai on draw)
  const dealerHoldRate = dealerHands ? dealerHolds / dealerHands : 0;
  const dealerHoldScore = dealerHands
    ? Math.round(
        piecewise(dealerHoldRate * 100, [
          [0, 0],
          [30, 55],
          [55, 100],
        ]),
      )
    : 0;

  // 5. 避末率: 50% avoid → 20, 75% → 65, 95%+ → 100
  const lastAvoidRate = finishedGames
    ? 1 - lastPlaceCount / finishedGames
    : 0;
  const lastAvoidScore = finishedGames
    ? Math.round(
        piecewise(lastAvoidRate * 100, [
          [0, 0],
          [50, 20],
          [75, 65],
          [95, 100],
        ]),
      )
    : 0;

  // 6. 防守力: 25%+ deal-in → 10, 13% → 60, 5% or lower → 100
  const dealinRate = hands ? dealins / hands : 0;
  const defenseScore = hands
    ? Math.round(
        piecewise(dealinRate * 100, [
          [5, 100],
          [13, 60],
          [25, 10],
        ]),
      )
    : 0;

  const axes = [
    {
      id: "winRate",
      label: "和牌力",
      score: winScore,
      raw: hands ? fmtPct(winRate) : "样本不足",
      formula: hands
        ? `和牌率 ${wins}/${hands}（0%→0 · 22%→55 · 35%+→100）`
        : "有效对局为 0",
      hasData: hands > 0,
    },
    {
      id: "avgWin",
      label: "打点力",
      score: avgWinScore,
      raw: wins ? signed(Math.round(avgWinVal)) : "样本不足",
      formula: wins
        ? `和牌均收支（${wins} 次和牌，2千→20 · 6千→60 · 1万+→100）`
        : "暂无和牌记录",
      hasData: wins > 0,
    },
    {
      id: "riichi",
      label: "立直效",
      score: riichiScore,
      raw: riichiRaw,
      formula: riichiCount
        ? `立直 ${riichiCount} 次 · 和牌 ${riichiWins} 次 · 均收支 ${signed(Math.round(riichiNet / riichiCount))}`
        : "暂无立直样本",
      hasData: riichiCount > 0,
    },
    {
      id: "dealerHold",
      label: "连庄力",
      score: dealerHoldScore,
      raw: dealerHands ? fmtPct(dealerHoldRate) : "样本不足",
      formula: dealerHands
        ? `坐庄连庄 ${dealerHolds}/${dealerHands} 局（和牌或流局听牌）`
        : "暂无坐庄样本",
      hasData: dealerHands > 0,
    },
    {
      id: "lastAvoid",
      label: "避末率",
      score: lastAvoidScore,
      raw: finishedGames ? fmtPct(lastAvoidRate) : "样本不足",
      formula: finishedGames
        ? `完赛 ${finishedGames} 场避末 ${finishedGames - lastPlaceCount} 场（50%→20 · 75%→65 · 95%+→100）`
        : "暂无完赛场次",
      hasData: finishedGames > 0,
    },
    {
      id: "defense",
      label: "防守力",
      score: defenseScore,
      raw: hands ? `放铳 ${fmtPct(dealinRate)}` : "样本不足",
      formula: hands
        ? `放铳 ${dealins}/${hands} 局（≤5%→100 · 13%→60 · ≥25%→10）`
        : "有效对局为 0",
      hasData: hands > 0,
    },
  ];

  return {
    label,
    hands,
    games: gameSeats.length,
    finishedGames,
    axes,
  };
}

function classifyArchetype(selfPack) {
  if (!selfPack.hands) {
    return { archetype: "均衡雀士", archetypeNote: "样本积累中，记录更多牌局解锁画像" };
  }
  const byId = Object.fromEntries(selfPack.axes.map((a) => [a.id, a]));
  const active = selfPack.axes.filter((a) => a.hasData);
  const scores = active.map((a) => a.score);
  const max = scores.length ? Math.max(...scores) : 0;
  const min = scores.length ? Math.min(...scores) : 0;
  const avg = scores.length
    ? scores.reduce((s, v) => s + v, 0) / scores.length
    : 0;

  if (active.length >= 4 && max - min <= 14) {
    return avg >= 58
      ? { archetype: "稳健攻守", archetypeNote: "六维均衡且整体在线，节奏稳定" }
      : { archetype: "均衡雀士", archetypeNote: "各维度分布平缓，攻防未见明显偏科" };
  }

  const w = byId.winRate.score;
  const d = byId.defense.score;
  const p = byId.avgWin.score;
  const r = byId.riichi.score;
  const h = byId.dealerHold.score;
  const l = byId.lastAvoid.score;

  if (p >= 68 && w >= 50 && p >= d) {
    return { archetype: "重炮强攻", archetypeNote: "高打点火力压制，追求一击制胜" };
  }
  if (d >= 70 && l >= 60 && d >= w) {
    return { archetype: "铁壁防守", archetypeNote: "低放铳严密控场，稳守避末位" };
  }
  if (h >= 65 && w >= 55) {
    return { archetype: "速攻连庄", archetypeNote: "和牌推进果断，坐庄连庄施压强劲" };
  }
  if (byId.riichi.hasData && r >= 68 && r >= p) {
    return { archetype: "立直锐锋", archetypeNote: "立直转化与收益突出，门清攻势犀利" };
  }
  if (d >= 60 && w >= 58) {
    return { archetype: "稳健攻守", archetypeNote: "进攻效率与低铳防守兼备" };
  }

  const top = [...active].sort((a, b) => b.score - a.score)[0];
  switch (top?.id) {
    case "avgWin":
      return { archetype: "重炮强攻", archetypeNote: "打点维度领先，偏好高番大牌" };
    case "defense":
    case "lastAvoid":
      return { archetype: "铁壁防守", archetypeNote: "避铳与避末表现最为突出" };
    case "dealerHold":
    case "winRate":
      return { archetype: "速攻连庄", archetypeNote: "和牌推进与连庄节奏占优" };
    case "riichi":
      return { archetype: "立直锐锋", archetypeNote: "立直期望收益表现亮眼" };
    default:
      return { archetype: "均衡雀士", archetypeNote: "风格均衡，攻防节奏平稳" };
  }
}

export function computeSixAxisRadar(games, compareTarget = "avg") {
  const list = Array.isArray(games) ? games : [];
  const selfSeats = [];
  const peerMap = new Map();

  for (const g of list) {
    if (g.mySeat != null && g.mySeat >= 0) {
      selfSeats.push({ game: g, seat: g.mySeat });
    }
    const names = g.names || [];
    for (let s = 0; s < names.length; s++) {
      if (s === g.mySeat || !names[s] || names[s] === "空位") continue;
      const name = names[s];
      let entry = peerMap.get(name);
      if (!entry) {
        entry = { name, games: 0, hands: 0 };
        peerMap.set(name, entry);
      }
      entry.games++;
      entry.hands += g.hands || 0;
    }
  }

  const availablePeers = [...peerMap.values()].sort(
    (a, b) => b.hands - a.hands || b.games - a.games || a.name.localeCompare(b.name),
  );

  const self = computeSeatAxes(selfSeats, "我");
  let baseline = null;

  if (compareTarget === "avg") {
    const oppSeats = [];
    for (const g of list) {
      const names = g.names || [];
      for (let s = 0; s < names.length; s++) {
        if (s === g.mySeat || !names[s] || names[s] === "空位") continue;
        oppSeats.push({ game: g, seat: s });
      }
    }
    baseline = computeSeatAxes(oppSeats, "同桌对手均值");
  } else if (compareTarget && compareTarget !== "none") {
    const targetSeats = [];
    for (const g of list) {
      const names = g.names || [];
      const idx = names.findIndex(
        (n, s) => s !== g.mySeat && n === compareTarget,
      );
      if (idx >= 0) {
        targetSeats.push({ game: g, seat: idx });
      }
    }
    baseline = computeSeatAxes(targetSeats, compareTarget);
  }

  const { archetype, archetypeNote } = classifyArchetype(self);

  return {
    self,
    baseline,
    availablePeers,
    archetype,
    archetypeNote,
  };
}

function dateStrToUtcMs(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcMsToDateStr(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function dayLevel(gamesCount, net) {
  if (!gamesCount || net === 0) return 0;
  const abs = Math.abs(net);
  const mag = abs > 15000 ? 3 : abs > 5000 ? 2 : 1;
  return net > 0 ? mag : -mag;
}

export function computeActivityCalendar(
  games,
  { weeks = 20, now = Date.now() } = {},
) {
  const list = Array.isArray(games) ? games : [];
  const safeWeeks = Math.max(1, Math.min(52, Math.floor(weeks) || 20));
  const today = localStamp(now).slice(0, 10);
  const todayMs = dateStrToUtcMs(today);
  const todayDow = (new Date(todayMs).getUTCDay() + 6) % 7; // Mon=0..Sun=6
  const endWeekMonMs = todayMs - todayDow * DAY_MS;
  const startMonMs = endWeekMonMs - (safeWeeks - 1) * 7 * DAY_MS;

  const byDate = new Map();
  for (const g of list) {
    const stamp = g.updatedAt != null ? localStamp(g.updatedAt) : "";
    const d = stamp ? stamp.slice(0, 10) : g.date && /^\d{4}-\d{2}-\d{2}$/.test(g.date) ? g.date : "";
    if (!d) continue;
    let bucket = byDate.get(d);
    if (!bucket) {
      bucket = { gamesCount: 0, handsCount: 0, net: 0 };
      byDate.set(d, bucket);
    }
    bucket.gamesCount++;
    bucket.handsCount += g.hands || 0;
    bucket.net += g.net || 0;
  }

  const columns = [];
  const days = [];
  const monthLabels = [];
  let prevMonth = -1;
  let activeDays = 0;
  let totalNet = 0;
  let bestDay = null;
  let worstDay = null;
  let longestStreak = 0;
  let runStreak = 0;

  for (let col = 0; col < safeWeeks; col++) {
    const colDays = [];
    for (let dow = 0; dow < 7; dow++) {
      const ms = startMonMs + (col * 7 + dow) * DAY_MS;
      const date = utcMsToDateStr(ms);
      const future = ms > todayMs;
      const bucket = future ? null : byDate.get(date);
      const gamesCount = bucket ? bucket.gamesCount : 0;
      const handsCount = bucket ? bucket.handsCount : 0;
      const net = bucket ? bucket.net : 0;
      const active = gamesCount > 0;
      const level = dayLevel(gamesCount, net);

      const cell = {
        date,
        dow,
        col,
        gamesCount,
        handsCount,
        net,
        level,
        active,
        future,
      };
      colDays.push(cell);
      days.push(cell);

      if (!future) {
        if (active) {
          activeDays++;
          totalNet += net;
          runStreak++;
          if (runStreak > longestStreak) longestStreak = runStreak;
          if (!bestDay || net > bestDay.net) {
            bestDay = { date, net, gamesCount, handsCount };
          }
          if (!worstDay || net < worstDay.net) {
            worstDay = { date, net, gamesCount, handsCount };
          }
        } else {
          runStreak = 0;
        }
      }
    }
    columns.push(colDays);

    const colMonth = Number(colDays[0].date.slice(5, 7));
    if (col === 0) {
      prevMonth = colMonth;
      monthLabels.push({ col, label: `${colMonth}月` });
    } else {
      // Check if a new month starts anywhere in non-future days of this column
      const firstOfMonth = colDays.find(
        (c) => !c.future && c.date.endsWith("-01"),
      );
      const mNum = firstOfMonth ? Number(firstOfMonth.date.slice(5, 7)) : colMonth;
      if (mNum !== prevMonth) {
        // Avoid colliding with col 0 label when col 1 starts a new month
        if (col === 1 && monthLabels.length === 1 && monthLabels[0].col === 0) {
          monthLabels.pop();
        }
        monthLabels.push({ col, label: `${mNum}月` });
        prevMonth = mNum;
      }
    }
  }

  // Compute currentStreak ending today (or yesterday if today has no games yet)
  let currentStreak = 0;
  let probeMs = byDate.has(today) ? todayMs : todayMs - DAY_MS;
  while (byDate.has(utcMsToDateStr(probeMs))) {
    currentStreak++;
    probeMs -= DAY_MS;
  }

  return {
    weeks: safeWeeks,
    today,
    columns,
    days,
    monthLabels,
    activeDays,
    currentStreak,
    longestStreak,
    bestDay,
    worstDay,
    totalNet,
  };
}

export function buildPeerProfile(games, peerName) {
  const list = Array.isArray(games) ? games : [];
  const shared = [];
  let myName = "我";

  for (const g of list) {
    const names = g.names || [];
    if (g.mySeat != null && names[g.mySeat]) {
      myName = names[g.mySeat];
    }
    const peerSeat = names.findIndex((n, s) => s !== g.mySeat && n === peerName);
    if (peerSeat >= 0) {
      shared.push({ game: g, peerSeat });
    }
  }

  shared.sort((a, b) =>
    (a.game.updatedAt || "").localeCompare(b.game.updatedAt || ""),
  );

  let sharedHands = 0;
  let myTotalNet = 0;
  let peerTotalNet = 0;
  let finishedSharedGames = 0;
  let myRankSum = 0;
  let peerRankSum = 0;
  let myRankAhead = 0;
  let peerRankAhead = 0;
  let ronWonCount = 0;
  let ronWonPoints = 0;
  let ronLostCount = 0;
  let ronLostPoints = 0;
  let myCum = 0;
  let peerCum = 0;
  const sharedTrend = [];

  for (const { game: g, peerSeat } of shared) {
    const mySeat = g.mySeat;
    sharedHands += g.hands || 0;
    const myDelta = seatGameNet(g, mySeat);
    const peerDelta = seatGameNet(g, peerSeat);
    myTotalNet += myDelta;
    peerTotalNet += peerDelta;
    myCum += myDelta;
    peerCum += peerDelta;

    const myRank = seatGameRank(g, mySeat);
    const peerRank = seatGameRank(g, peerSeat);
    if (myRank > 0 && peerRank > 0) {
      finishedSharedGames++;
      myRankSum += myRank;
      peerRankSum += peerRank;
      if (myRank < peerRank) myRankAhead++;
      else if (peerRank < myRank) peerRankAhead++;
    }

    for (const e of g.events || []) {
      if (!Array.isArray(e.winners) || !e.winners.length || typeof e.from !== "number") {
        continue;
      }
      const loser = e.from;
      e.winners.forEach((wSeat, wIdx) => {
        if (wSeat === mySeat && loser === peerSeat) {
          ronWonCount++;
          ronWonPoints += directRonAmount(e, wSeat, wIdx, loser, mySeat);
        } else if (wSeat === peerSeat && loser === mySeat) {
          ronLostCount++;
          ronLostPoints += directRonAmount(e, wSeat, wIdx, loser, mySeat);
        }
      });
    }

    const stamp = g.updatedAt ? localStamp(g.updatedAt) : "";
    const date = stamp ? stamp.slice(0, 10) : g.date || "";
    sharedTrend.push({
      id: g.id,
      date,
      label: date ? date.slice(5) : `#${sharedTrend.length + 1}`,
      myDelta,
      peerDelta,
      myCum,
      peerCum,
    });
  }

  const myAvgRankNum = finishedSharedGames ? myRankSum / finishedSharedGames : null;
  const peerAvgRankNum = finishedSharedGames ? peerRankSum / finishedSharedGames : null;

  return {
    myName,
    peerName,
    sharedGames: shared.length,
    finishedSharedGames,
    sharedHands,
    myTotalNet,
    peerTotalNet,
    myRankAhead,
    peerRankAhead,
    myAvgRank: myAvgRankNum != null ? myAvgRankNum.toFixed(2) : "—",
    peerAvgRank: peerAvgRankNum != null ? peerAvgRankNum.toFixed(2) : "—",
    avgRankDiff:
      myAvgRankNum != null && peerAvgRankNum != null
        ? Number((myAvgRankNum - peerAvgRankNum).toFixed(2))
        : null,
    directRonWon: { count: ronWonCount, points: ronWonPoints },
    directRonLost: { count: ronLostCount, points: ronLostPoints },
    directNet: ronWonPoints - ronLostPoints,
    sharedTrend,
  };
}

export function computePeerMatrix(games, myName = "") {
  const list = Array.isArray(games) ? games : [];
  let resolvedMyName = myName;
  if (!resolvedMyName) {
    for (const g of list) {
      if (g.mySeat != null && g.names?.[g.mySeat]) {
        resolvedMyName = g.names[g.mySeat];
        break;
      }
    }
  }
  if (!resolvedMyName) resolvedMyName = "我";

  const freq = new Map();
  for (const g of list) {
    const names = g.names || [];
    for (let s = 0; s < names.length; s++) {
      const name = names[s];
      if (!name || name === "空位" || name === resolvedMyName || s === g.mySeat) {
        continue;
      }
      const prev = freq.get(name) || { games: 0, hands: 0 };
      prev.games++;
      prev.hands += g.hands || 0;
      freq.set(name, prev);
    }
  }

  const topPeers = [...freq.entries()]
    .sort((a, b) => b[1].games - a[1].games || b[1].hands - a[1].hands || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([name]) => name);

  const players = topPeers.length ? [resolvedMyName, ...topPeers] : [resolvedMyName];
  const indexOf = new Map(players.map((p, i) => [p, i]));
  const n = players.length;

  const rows = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => ({
      rowPlayer: players[r],
      colPlayer: players[c],
      self: r === c,
      directNet: 0,
      ronWins: 0,
      ronLosses: 0,
      sharedGames: 0,
      rankWins: 0,
    })),
  );

  for (const g of list) {
    const names = g.names || [];
    const present = [];
    for (let s = 0; s < names.length; s++) {
      const name = s === g.mySeat ? resolvedMyName : names[s];
      const idx = indexOf.get(name);
      if (idx != null) present.push({ seat: s, idx });
    }

    // Shared games & rankWins between all present pairs
    for (let a = 0; a < present.length; a++) {
      for (let b = a + 1; b < present.length; b++) {
        const pa = present[a];
        const pb = present[b];
        if (pa.idx === pb.idx) continue;
        rows[pa.idx][pb.idx].sharedGames++;
        rows[pb.idx][pa.idx].sharedGames++;

        const rankA = seatGameRank(g, pa.seat);
        const rankB = seatGameRank(g, pb.seat);
        if (rankA > 0 && rankB > 0) {
          if (rankA < rankB) rows[pa.idx][pb.idx].rankWins++;
          else if (rankB < rankA) rows[pb.idx][pa.idx].rankWins++;
        }
      }
    }

    // Direct Ron encounters (strictly antisymmetric by construction)
    const seatToMatrixIdx = new Map(present.map((p) => [p.seat, p.idx]));
    for (const e of g.events || []) {
      if (!Array.isArray(e.winners) || !e.winners.length || typeof e.from !== "number") {
        continue;
      }
      const loserSeat = e.from;
      const lIdx = seatToMatrixIdx.get(loserSeat);
      if (lIdx == null) continue;
      e.winners.forEach((wSeat, wIdx) => {
        const wIdxMat = seatToMatrixIdx.get(wSeat);
        if (wIdxMat == null || wIdxMat === lIdx) return;
        const amt = directRonAmount(e, wSeat, wIdx, loserSeat, g.mySeat);
        rows[wIdxMat][lIdx].ronWins++;
        rows[wIdxMat][lIdx].directNet += amt;
        rows[lIdx][wIdxMat].ronLosses++;
        rows[lIdx][wIdxMat].directNet -= amt;
      });
    }
  }

  let maxAbsDirect = 0;
  const byName = {};
  for (let r = 0; r < n; r++) {
    const rowMap = {};
    for (let c = 0; c < n; c++) {
      const cell = rows[r][c];
      rowMap[players[c]] = cell;
      if (r !== c && Math.abs(cell.directNet) > maxAbsDirect) {
        maxAbsDirect = Math.abs(cell.directNet);
      }
    }
    byName[players[r]] = rowMap;
  }

  return {
    myName: resolvedMyName,
    players,
    rows,
    byName,
    maxAbsDirect,
    buildPeerProfile: (peerName) => buildPeerProfile(list, peerName),
  };
}
