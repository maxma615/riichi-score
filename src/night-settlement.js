// Pure zero-DOM multi-table night settlement & minimum-transfer engine.
// All timestamps use Shanghai time (UTC+8) with a 05:00 AM night cutoff.

const SHANGHAI_OFFSET_MS = 8 * 3600000;
const NIGHT_CUTOFF_MS = 5 * 3600000;
const NIGHT_SHIFT_MS = SHANGHAI_OFFSET_MS - NIGHT_CUTOFF_MS; // +3h from UTC

export const UMA_PRESETS = [
  {
    id: "raw",
    name: "纯素点",
    note: "无马点无返点",
    uma4: [0, 0, 0, 0],
    uma3: [0, 0, 0],
    oka: false,
  },
  {
    id: "5-15",
    name: "5-15",
    note: "雀魂友好",
    uma4: [15, 5, -5, -15],
    uma3: [15, 0, -15],
    oka: false,
  },
  {
    id: "10-20",
    name: "10-20",
    note: "关西常用",
    uma4: [20, 10, -10, -20],
    uma3: [20, 0, -20],
    oka: false,
  },
  {
    id: "10-30",
    name: "M-League 10-30",
    note: "3万返点+20",
    uma4: [30, 10, -10, -30],
    uma3: [30, 0, -30],
    oka: true,
  },
  {
    id: "custom",
    name: "自定义",
    note: "自设马点与返点",
    uma4: [15, 5, -5, -15],
    uma3: [15, 0, -15],
    oka: false,
  },
];

export const UMA_PRESET_MAP = Object.fromEntries(
  UMA_PRESETS.map((p) => [p.id, p]),
);

function round1(n) {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? 0 : v;
}

function round2(n) {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? 0 : v;
}

function formatNum(n, decimals = 1) {
  const fixed = Number(n).toFixed(decimals);
  return decimals > 1 ? fixed.replace(/\.?0+$/, (m) => (m === ".00" ? "" : m)) : fixed;
}

function formatSigned(n, decimals = 1) {
  const v = decimals === 1 ? round1(n) : round2(n);
  const abs = Math.abs(v);
  const body =
    decimals === 1
      ? abs.toFixed(1)
      : Number.isInteger(abs)
        ? String(abs)
        : abs.toFixed(2).replace(/0$/, "");
  return (v > 0 ? "+" : v < 0 ? "-" : "") + body;
}

function formatAmount(n) {
  const v = round2(n);
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(2).replace(/0$/, "");
}

function parseTimestamp(iso) {
  if (iso == null || iso === "") return NaN;
  const ms = typeof iso === "number" ? iso : new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

/**
 * Returns Shanghai night session date key `YYYY-MM-DD` with 05:00 AM cutoff.
 * Games played between 2026-05-10 05:00 and 2026-05-11 04:59:59 (UTC+8)
 * all belong to night key `"2026-05-10"`.
 */
export function nightKeyOf(iso = Date.now()) {
  const ms = parseTimestamp(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + NIGHT_SHIFT_MS).toISOString().slice(0, 10);
}

/**
 * Groups games into Shanghai night sessions (05:00 AM cutoff), sorted newest-first.
 */
export function groupNightSessions(games = [], now = Date.now()) {
  const nowMs = parseTimestamp(now);
  const todayKey = Number.isFinite(nowMs) ? nightKeyOf(nowMs) : "";
  const yesterdayKey = Number.isFinite(nowMs)
    ? nightKeyOf(nowMs - 86400000)
    : "";

  const map = new Map();
  for (const g of games || []) {
    if (!g) continue;
    const stamp = g.updatedAt ?? g.createdAt ?? null;
    const key = nightKeyOf(stamp) || "unknown";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(g);
  }

  const sessions = [];
  for (const [key, list] of map.entries()) {
    list.sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(
        String(a.updatedAt || a.createdAt || ""),
      ),
    );
    const players = new Set();
    let handsCount = 0;
    let finishedCount = 0;
    for (const g of list) {
      handsCount += g.hands || 0;
      if (g.finished) finishedCount++;
      for (const name of g.names || []) {
        if (name && name !== "空位") players.add(name);
      }
    }
    const label =
      key === "unknown"
        ? "日期未知"
        : key === todayKey
          ? "今晚"
          : key === yesterdayKey
            ? "昨晚"
            : `${key.slice(5)} 晚场`;

    sessions.push({
      key,
      label,
      date: key === "unknown" ? "" : key,
      gameIds: list.map((g) => g.id),
      games: list,
      playersCount: players.size,
      handsCount,
      finishedCount,
    });
  }

  sessions.sort((a, b) => {
    if (a.key === "unknown") return 1;
    if (b.key === "unknown") return -1;
    return b.key.localeCompare(a.key);
  });

  return sessions;
}

/**
 * Computes minimal settlement transfers from net balances.
 * Uses exact 1-to-1 and 2-to-1 cancellation first, then greedy largest-creditor/debtor.
 */
export function computeMinTransfers(balances = []) {
  const creditors = [];
  const debtors = [];

  for (const entry of balances || []) {
    if (!entry || !entry.name) continue;
    const cents = Math.round(Number(entry.amount || 0) * 100);
    if (Math.abs(cents) < 5) continue;
    if (cents > 0) creditors.push({ name: entry.name, cents });
    else debtors.push({ name: entry.name, cents: -cents });
  }

  const sortDesc = (a, b) => b.cents - a.cents || a.name.localeCompare(b.name);
  creditors.sort(sortDesc);
  debtors.sort(sortDesc);

  const transfers = [];
  const pushTransfer = (from, to, cents) => {
    if (cents < 5) return;
    transfers.push({ from, to, amount: round2(cents / 100) });
  };

  // Phase 1: Exact 1-to-1 matching
  for (let i = 0; i < creditors.length; ) {
    const dIdx = debtors.findIndex((d) => d.cents === creditors[i].cents);
    if (dIdx >= 0) {
      pushTransfer(debtors[dIdx].name, creditors[i].name, creditors[i].cents);
      creditors.splice(i, 1);
      debtors.splice(dIdx, 1);
    } else {
      i++;
    }
  }

  // Phase 2: Exact 2-to-1 / 1-to-2 subset cancellation (reduces transfer count cleanly)
  let matchedSubset = true;
  while (matchedSubset && creditors.length > 0 && debtors.length > 0) {
    matchedSubset = false;
    // 1 creditor == sum of 2 debtors
    outer1: for (let ci = 0; ci < creditors.length; ci++) {
      for (let di = 0; di < debtors.length; di++) {
        for (let dj = di + 1; dj < debtors.length; dj++) {
          if (debtors[di].cents + debtors[dj].cents === creditors[ci].cents) {
            pushTransfer(debtors[di].name, creditors[ci].name, debtors[di].cents);
            pushTransfer(debtors[dj].name, creditors[ci].name, debtors[dj].cents);
            creditors.splice(ci, 1);
            debtors.splice(dj, 1);
            debtors.splice(di, 1);
            matchedSubset = true;
            break outer1;
          }
        }
      }
    }
    if (matchedSubset) continue;
    // 1 debtor == sum of 2 creditors
    outer2: for (let di = 0; di < debtors.length; di++) {
      for (let ci = 0; ci < creditors.length; ci++) {
        for (let cj = ci + 1; cj < creditors.length; cj++) {
          if (creditors[ci].cents + creditors[cj].cents === debtors[di].cents) {
            pushTransfer(debtors[di].name, creditors[ci].name, creditors[ci].cents);
            pushTransfer(debtors[di].name, creditors[cj].name, creditors[cj].cents);
            debtors.splice(di, 1);
            creditors.splice(cj, 1);
            creditors.splice(ci, 1);
            matchedSubset = true;
            break outer2;
          }
        }
      }
    }
  }

  // Phase 3: Greedy largest-creditor / largest-debtor matching
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(sortDesc);
    debtors.sort(sortDesc);
    const c = creditors[0];
    const d = debtors[0];
    const pay = Math.min(c.cents, d.cents);
    pushTransfer(d.name, c.name, pay);
    c.cents -= pay;
    d.cents -= pay;
    if (c.cents < 5) creditors.shift();
    if (d.cents < 5) debtors.shift();
  }

  transfers.sort(
    (a, b) =>
      b.amount - a.amount ||
      a.from.localeCompare(b.from) ||
      a.to.localeCompare(b.to),
  );

  return transfers;
}

function resolveUmaOptions(options = {}) {
  const presetId = options.presetId || "raw";
  const preset = UMA_PRESET_MAP[presetId] || UMA_PRESET_MAP.raw;
  const isCustom = preset.id === "custom";
  const uma4 =
    isCustom && Array.isArray(options.customUma4) && options.customUma4.length === 4
      ? options.customUma4.map((v) => Number(v) || 0)
      : [...preset.uma4];
  const uma3 =
    isCustom && Array.isArray(options.customUma3) && options.customUma3.length === 3
      ? options.customUma3.map((v) => Number(v) || 0)
      : [...preset.uma3];
  const oka = typeof options.oka === "boolean" ? options.oka : preset.oka;
  const rate =
    Number.isFinite(Number(options.rate)) && Number(options.rate) > 0
      ? Number(options.rate)
      : 1;
  const unitLabel =
    options.unitLabel !== undefined ? String(options.unitLabel) : "pt";

  return {
    preset,
    presetId: preset.id,
    presetName: preset.name,
    uma4,
    uma3,
    oka,
    rate,
    unitLabel,
  };
}

function slotBonuses(players, start, umaArr, oka) {
  const n = players === 3 ? 3 : 4;
  const returnPts = n === 3 ? 40000 : 30000;
  const ante = oka ? (returnPts - start) / 1000 : 0;
  const slots = [];
  for (let i = 0; i < n; i++) {
    const baseUma = umaArr[i] ?? 0;
    const okaAdj = oka ? (i === 0 ? (n - 1) * ante : -ante) : 0;
    slots.push(baseUma + okaAdj);
  }
  return slots;
}

/**
 * Settles one or more games across a night session into aggregated standings,
 * minimal transfer plan, highlights, and WeChat-ready share text.
 */
export function settleNightGames(games = [], options = {}) {
  const cfg = resolveUmaOptions(options);
  const playerMap = new Map();
  let totalGames = 0;
  let totalHands = 0;
  let uncollectedPot = 0;
  let bustCount = 0;
  let biggestTable = null;
  const gameBreakdowns = [];

  const ensurePlayer = (name) => {
    let p = playerMap.get(name);
    if (!p) {
      p = {
        name,
        games: 0,
        hands: 0,
        firsts: 0,
        lasts: 0,
        rawPoints: 0,
        rawPtSum: 0,
        umaPtSum: 0,
        bestTableScore: -Infinity,
      };
      playerMap.set(name, p);
    }
    return p;
  };

  for (const g of games || []) {
    if (!g) continue;
    const n = g.players === 3 ? 3 : 4;
    const start = g.start != null ? Number(g.start) : n === 3 ? 35000 : 25000;
    const scores = Array.isArray(g.scores) ? g.scores : [];
    const names = Array.isArray(g.names) ? g.names : [];
    const hands = Number(g.hands || 0);
    const penalties = Number(g.penalties || 0);
    const scoreChanged = scores.some((s) => Number(s) !== start);

    // Skip empty 0-hand tables unless penalties or score adjustments exist
    if (hands === 0 && penalties === 0 && !scoreChanged) continue;

    const seats = [];
    for (let i = 0; i < Math.min(n, scores.length, names.length); i++) {
      const name = names[i];
      if (!name || name === "空位") continue;
      seats.push({
        seat: i,
        name,
        score: Number(scores[i]),
      });
    }
    if (!seats.length) continue;

    totalGames++;
    totalHands += hands;

    // Check uncollected riichi pot
    const actualSum = scores
      .slice(0, n)
      .reduce((acc, s) => acc + Number(s || 0), 0);
    const potDeficit = start * n - actualSum;
    if (potDeficit > 0) {
      uncollectedPot += potDeficit;
    }

    // Sort seats by score desc (preserve seat index order on ties)
    const ordered = [...seats].sort(
      (a, b) => b.score - a.score || a.seat - b.seat,
    );
    const bonuses = slotBonuses(
      n,
      start,
      n === 3 ? cfg.uma3 : cfg.uma4,
      cfg.oka,
    );

    const perGameRows = [];
    let idx = 0;
    while (idx < ordered.length) {
      let end = idx;
      while (
        end + 1 < ordered.length &&
        ordered[end + 1].score === ordered[idx].score
      ) {
        end++;
      }
      const groupSize = end - idx + 1;
      let bonusSum = 0;
      for (let k = idx; k <= end; k++) {
        bonusSum += bonuses[k] ?? 0;
      }
      const avgBonus = bonusSum / groupSize;
      const isFirst = idx === 0;
      const isLast = end === ordered.length - 1 && ordered.length > 1;

      for (let k = idx; k <= end; k++) {
        const s = ordered[k];
        const delta = s.score - start;
        const rawPt = delta / 1000;
        const totalPt = rawPt + avgBonus;
        const p = ensurePlayer(s.name);
        p.games += 1;
        p.hands += hands;
        if (isFirst) p.firsts += 1;
        if (isLast) p.lasts += 1;
        p.rawPoints += delta;
        p.rawPtSum += rawPt;
        p.umaPtSum += avgBonus;
        if (s.score > p.bestTableScore) p.bestTableScore = s.score;
        if (s.score < 0) bustCount += 1;

        if (
          !biggestTable ||
          s.score > biggestTable.score ||
          (s.score === biggestTable.score && delta > biggestTable.delta)
        ) {
          biggestTable = {
            name: s.name,
            score: s.score,
            delta,
            gameId: g.id,
          };
        }

        perGameRows.push({
          name: s.name,
          rank: idx + 1,
          tied: groupSize > 1,
          score: s.score,
          rawPt: round1(rawPt),
          umaPt: round1(avgBonus),
          totalPt: round1(totalPt),
        });
      }
      idx = end + 1;
    }

    gameBreakdowns.push({
      id: g.id,
      players: n,
      hands,
      finished: !!g.finished,
      potDeficit: potDeficit > 0 ? potDeficit : 0,
      rows: perGameRows,
    });
  }

  const standings = [...playerMap.values()]
    .map((p) => {
      const rawPt = round1(p.rawPtSum);
      const umaPt = round1(p.umaPtSum);
      const totalPt = round1(p.rawPtSum + p.umaPtSum);
      const finalValue = round2((p.rawPtSum + p.umaPtSum) * cfg.rate);
      return {
        name: p.name,
        games: p.games,
        hands: p.hands,
        firsts: p.firsts,
        lasts: p.lasts,
        rawPoints: p.rawPoints,
        rawPt,
        umaPt,
        totalPt,
        finalValue,
        bestTableScore:
          p.bestTableScore === -Infinity ? 0 : p.bestTableScore,
      };
    })
    .sort(
      (a, b) =>
        b.finalValue - a.finalValue ||
        b.totalPt - a.totalPt ||
        b.rawPoints - a.rawPoints ||
        a.name.localeCompare(b.name),
    );

  const transfers = computeMinTransfers(
    standings.map((s) => ({ name: s.name, amount: s.finalValue })),
  );

  const mvp = standings.length
    ? {
        name: standings[0].name,
        totalPt: standings[0].totalPt,
        finalValue: standings[0].finalValue,
        rawPoints: standings[0].rawPoints,
        games: standings[0].games,
        firsts: standings[0].firsts,
      }
    : null;

  const mostFirstsCandidate = [...standings]
    .filter((s) => s.firsts > 0)
    .sort(
      (a, b) =>
        b.firsts - a.firsts ||
        b.finalValue - a.finalValue ||
        a.name.localeCompare(b.name),
    )[0];
  const mostFirsts = mostFirstsCandidate
    ? {
        name: mostFirstsCandidate.name,
        firsts: mostFirstsCandidate.firsts,
        games: mostFirstsCandidate.games,
      }
    : null;

  const highlights = {
    mvp,
    biggestTable,
    mostFirsts,
    bustCount,
    totalGames,
    totalHands,
    uncollectedPot,
  };

  const ruleTag =
    cfg.presetId === "custom"
      ? `自定义 ${cfg.uma4[0]}/${cfg.uma4[1]}${cfg.oka ? " · 含返点" : ""}`
      : cfg.presetName;
  const rateTag =
    cfg.unitLabel === "pt" && cfg.rate === 1
      ? "素点 pt"
      : `×${cfg.rate}${cfg.unitLabel ? " " + cfg.unitLabel : ""}`;
  const unitSuffix = cfg.unitLabel ? ` ${cfg.unitLabel}` : "";
  const decimals = cfg.unitLabel === "pt" && cfg.rate === 1 ? 1 : 2;

  const lines = [
    "【雀叙牌谱 · 今晚合算】",
    `场次：${totalGames} 场 · ${totalHands} 局｜规则：${ruleTag}（${rateTag}）`,
    "————————————",
  ];
  standings.forEach((s, i) => {
    const valStr = formatSigned(s.finalValue, decimals) + unitSuffix;
    const detail =
      cfg.presetId === "raw"
        ? `${s.games}场 · ${s.firsts}一位`
        : `素点 ${formatSigned(s.rawPt, 1)}｜马点 ${formatSigned(s.umaPt, 1)}｜${s.firsts}一位`;
    lines.push(`${i + 1}. ${s.name}  ${valStr}（${detail}）`);
  });
  lines.push("————————————");
  if (transfers.length) {
    lines.push(`结账转账（共 ${transfers.length} 笔）：`);
    for (const t of transfers) {
      const amtStr =
        decimals === 1
          ? formatNum(t.amount, 1) + unitSuffix
          : formatAmount(t.amount) + unitSuffix;
      lines.push(`· ${t.from} → ${t.to}：${amtStr}`);
    }
  } else if (standings.length) {
    lines.push("结账转账：全员平账，无需转账");
  }
  if (uncollectedPot > 0) {
    lines.push(
      `注：含未领供托 ${uncollectedPot.toLocaleString()} 点（${Math.round(uncollectedPot / 1000)} 根），供托差额未自动分配。`,
    );
  }

  return {
    rule: {
      presetId: cfg.presetId,
      presetName: cfg.presetName,
      ruleTag,
      rateTag,
      uma4: cfg.uma4,
      uma3: cfg.uma3,
      oka: cfg.oka,
      rate: cfg.rate,
      unitLabel: cfg.unitLabel,
    },
    standings,
    transfers,
    highlights,
    games: gameBreakdowns,
    shareText: lines.join("\n"),
  };
}
