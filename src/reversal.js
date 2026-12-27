import { points, targetPoints } from "./scoring.js";

const FU_PRIORITY = [30, 40, 20, 25, 50, 60, 70, 80, 90, 100, 110];
const FU_ORDER = new Map(FU_PRIORITY.map((fu, i) => [fu, i]));

const RON_PAIRS = [
  [1, 30], [1, 40], [1, 50],
  [2, 25], [2, 30], [2, 40], [2, 50],
  [3, 25], [3, 30], [3, 40], [3, 50],
  [4, 25], [4, 30],
];

const TSUMO_PAIRS = [
  [1, 30], [1, 40], [1, 50],
  [2, 20], [2, 30], [2, 40], [2, 50],
  [3, 20], [3, 25], [3, 30], [3, 40], [3, 50],
  [4, 20], [4, 25], [4, 30],
];

const LIMIT_HANDS = [
  { han: 5, fu: 30, yakuman: 0, label: "满贯" },
  { han: 6, fu: 30, yakuman: 0, label: "跳满" },
  { han: 8, fu: 30, yakuman: 0, label: "倍满" },
  { han: 11, fu: 30, yakuman: 0, label: "三倍满" },
  { han: 13, fu: 30, yakuman: 1, label: "役满" },
  { han: 26, fu: 30, yakuman: 2, label: "双倍役满" },
  { han: 39, fu: 30, yakuman: 3, label: "三倍役满" },
];

function buildCandidates({ method, dealer, players, honba, kiriage, kazoe }) {
  const pairs = method === "tsumo" ? TSUMO_PAIRS : RON_PAIRS;
  const raw = [];
  for (const [han, fu] of pairs) {
    const p = points({
      han,
      fu,
      yakuman: 0,
      dealer,
      method,
      players,
      honba,
      kiriage,
      kazoe,
    });
    // Skip non-limit hands that already reach Mangan (handled by canonical limit entry)
    if (p.base >= 2000) continue;
    raw.push({
      han,
      fu,
      yakuman: 0,
      label: `${han}番${fu}符`,
      isLimit: false,
      points: p,
    });
  }
  for (const lim of LIMIT_HANDS) {
    const p = points({
      han: lim.han,
      fu: lim.fu,
      yakuman: lim.yakuman,
      dealer,
      method,
      players,
      honba,
      kiriage,
      kazoe,
    });
    raw.push({
      han: lim.han,
      fu: lim.fu,
      yakuman: lim.yakuman,
      label: lim.label,
      isLimit: true,
      points: p,
    });
  }
  // Sort by total ascending, then canonical readability (prefer limit or common fu like 30/40/20/25)
  raw.sort((a, b) => {
    const diff = a.points.total - b.points.total;
    if (diff !== 0) return diff;
    if (a.yakuman !== b.yakuman) return a.yakuman - b.yakuman;
    if (a.isLimit !== b.isLimit) return a.isLimit ? -1 : 1;
    const fa = FU_ORDER.get(a.fu) ?? 99;
    const fb = FU_ORDER.get(b.fu) ?? 99;
    if (fa !== fb) return fa - fb;
    return a.han - b.han;
  });

  // Deduplicate identical point outputs (keep the most canonical label)
  const deduped = [];
  const seen = new Set();
  for (const c of raw) {
    const key =
      method === "ron"
        ? `r:${c.points.ron}`
        : `t:${c.points.total}:${c.points.parent}:${c.points.child}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  return deduped;
}

function formatRequirement(candidate, extra) {
  return {
    label: candidate.label,
    han: candidate.han,
    fu: candidate.fu,
    yakuman: candidate.yakuman,
    points: candidate.points.total,
    ...extra,
  };
}

/**
 * Compute exact point gaps and minimal reversal conditions for `viewerSeat`.
 * Tie-breaker matches src/scoring.js: lower seat index wins ties.
 */
export function computeReversalConditions(room, viewerSeat) {
  const players = room.rules.players;
  const honba = room.honba || 0;
  const pot = room.pot || 0;
  const potBonus = pot * 1000;
  const dealer = room.dealer;
  const scores = room.scores;
  const kiriage = !!room.rules.kiriage;
  const kazoe = room.rules.kazoe !== false;

  const seatName = (s) => room.members?.[s]?.name || `座位 ${s + 1}`;
  const ranking = scores
    .map((score, seat) => ({ seat, score, name: seatName(seat) }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);

  const viewerIndex = ranking.findIndex((r) => r.seat === viewerSeat);
  const viewerRank = viewerIndex + 1;
  const viewerScore = scores[viewerSeat];
  const isDealer = viewerSeat === dealer;

  const ronCandidates = buildCandidates({
    method: "ron",
    dealer: isDealer,
    players,
    honba,
    kiriage,
    kazoe,
  });
  const tsumoCandidates = buildCandidates({
    method: "tsumo",
    dealer: isDealer,
    players,
    honba,
    kiriage,
    kazoe,
  });

  const beats = (swing, gap, winsTie) => (winsTie ? swing >= gap : swing > gap);

  const targets = ranking.slice(0, viewerIndex).map((opp, idx) => {
    const gap = opp.score - viewerScore;
    const winsTie = viewerSeat < opp.seat;
    const isOppDealer = opp.seat === dealer;

    // 1. Side Ron: viewer gains ron + potBonus; target unchanged
    const sideMatch = ronCandidates.find((c) =>
      beats(c.points.ron + potBonus, gap, winsTie),
    );
    const sideRon = sideMatch
      ? formatRequirement(sideMatch, {
          gain: sideMatch.points.ron + potBonus,
          swing: sideMatch.points.ron + potBonus,
        })
      : null;

    // 2. Direct Ron: viewer gains ron + potBonus; target loses ron
    const directMatch = ronCandidates.find((c) =>
      beats(c.points.ron * 2 + potBonus, gap, winsTie),
    );
    const directRon = directMatch
      ? formatRequirement(directMatch, {
          gain: directMatch.points.ron + potBonus,
          oppLoss: directMatch.points.ron,
          swing: directMatch.points.ron * 2 + potBonus,
        })
      : null;

    // 3. Tsumo: viewer gains total + potBonus; target loses parent (if dealer) or child (if non-dealer)
    const tsumoMatch = tsumoCandidates.find((c) => {
      const oppLoss = isOppDealer ? c.points.parent : c.points.child;
      return beats(c.points.total + potBonus + oppLoss, gap, winsTie);
    });
    const tsumo = tsumoMatch
      ? (() => {
          const oppLoss = isOppDealer
            ? tsumoMatch.points.parent
            : tsumoMatch.points.child;
          return formatRequirement(tsumoMatch, {
            gain: tsumoMatch.points.total + potBonus,
            oppLoss,
            parent: tsumoMatch.points.parent,
            child: tsumoMatch.points.child,
            swing: tsumoMatch.points.total + potBonus + oppLoss,
          });
        })()
      : null;

    return {
      seat: opp.seat,
      name: opp.name,
      rank: idx + 1,
      score: opp.score,
      gap,
      winsTie,
      sideRon,
      directRon,
      tsumo,
    };
  });

  // Target threshold check (30,000 for 4p ranked / 40,000 for 3p ranked)
  const target = targetPoints(room.rules);
  let targetGoal = null;
  if (target > 0 && viewerScore < target) {
    const deficit = target - viewerScore;
    const ronMatch = ronCandidates.find(
      (c) => c.points.ron + potBonus >= deficit,
    );
    const tsumoMatch = tsumoCandidates.find(
      (c) => c.points.total + potBonus >= deficit,
    );
    targetGoal = {
      target,
      deficit,
      ron: ronMatch
        ? formatRequirement(ronMatch, {
            gain: ronMatch.points.ron + potBonus,
          })
        : null,
      tsumo: tsumoMatch
        ? formatRequirement(tsumoMatch, {
            gain: tsumoMatch.points.total + potBonus,
            parent: tsumoMatch.points.parent,
            child: tsumoMatch.points.child,
          })
        : null,
    };
  }

  return {
    viewerSeat,
    viewerName: seatName(viewerSeat),
    viewerScore,
    viewerRank,
    isDealer,
    honba,
    pot,
    players,
    leadOverSecond:
      viewerRank === 1 && ranking.length > 1
        ? viewerScore - ranking[1].score
        : 0,
    targets,
    targetGoal,
  };
}
