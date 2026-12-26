export class ValidationError extends Error {
  status = 400;
}
export const FU = [20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110];
export function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new ValidationError(`${label}无效`);
  return value;
}
export function points({
  fu = 30,
  han = 1,
  yakuman = 0,
  dealer = false,
  method = "ron",
  players = 4,
  honba = 0,
  kiriage = false,
  kazoe = true,
}) {
  integer(players, 3, 4, "人数");
  integer(honba, 0, 1000000, "本场");
  integer(yakuman, 0, 6, "役满倍数");
  if (!["ron", "tsumo"].includes(method))
    throw new ValidationError("和牌方式无效");
  let base,
    label = "";
  if (yakuman) {
    base = 8000 * yakuman;
    label = yakuman === 1 ? "役满" : `${yakuman}倍役满`;
  } else {
    integer(han, 1, 100, "番数");
    if (!FU.includes(fu)) throw new ValidationError("符数无效");
    if (
      (fu === 20 && (method === "ron" || han < 2)) ||
      (fu === 25 && (han < 2 || (method === "tsumo" && han < 3))) ||
      (fu === 110 && method === "tsumo" && han < 2)
    )
      throw new ValidationError("这个符番组合不能用于此和牌方式");
    base =
      han >= 13 && kazoe
        ? 8000
        : han >= 11
          ? 6000
          : han >= 8
            ? 4000
            : han >= 6
              ? 3000
              : Math.min(2000, fu * 2 ** (han + 2));
    if (kiriage && ((han === 4 && fu === 30) || (han === 3 && fu === 60)))
      base = 2000;
    label =
      base === 8000
        ? "累计役满"
        : base === 6000
          ? "三倍满"
          : base === 4000
            ? "倍满"
            : base === 3000
              ? "跳满"
              : base === 2000
                ? "满贯"
                : "";
  }
  const ceil = (n) => Math.ceil(n / 100) * 100;
  const ron =
    ceil(base * (dealer ? 6 : 4)) + honba * (players === 3 ? 200 : 300);
  const child = ceil(base * (dealer ? 2 : 1)) + honba * 100,
    parent = ceil(base * 2) + honba * 100;
  return {
    base,
    label,
    ron,
    child,
    parent,
    total:
      method === "ron"
        ? ron
        : dealer
          ? child * (players - 1)
          : parent + child * (players - 2),
  };
}
export function defaults(players = 4) {
  integer(players, 3, 4, "人数");
  return {
    players,
    match: "ranked",
    start: players === 4 ? 25000 : 35000,
    kiriage: false,
    kazoe: true,
  };
}
export function targetPoints(rules) {
  if (!rules.rounds || rules.match !== "ranked") return 0;
  return rules.players === 3 ? 40000 : 30000;
}

export function abortOptions(players) {
  return players === 3
    ? ["九种九牌", "四杠流局"]
    : ["九种九牌", "四杠流局", "四风连打", "四家立直"];
}

// set-dealer rotates the starting east to index 0. Ties retain that order.
function firstSeat(scores) {
  return scores.indexOf(Math.max(...scores));
}

// Only settle the table deposits after testing the end condition.
export function finishMatch(next, delta, reason) {
  next.finished = true;
  const end = { reason };
  if (targetPoints(next.rules) && next.pot) {
    const seat = firstSeat(next.scores);
    end.potSeat = seat;
    end.potIncome = next.pot * 1000;
    next.scores[seat] += end.potIncome;
    delta[seat] += end.potIncome;
    next.pot = 0;
  }
  return end;
}

function endReason(state, next, event, keep) {
  const n = state.rules.players,
    normal = n * state.rules.rounds;
  const target = targetPoints(state.rules);
  if (!target)
    return state.rules.rounds && next.hand >= normal ? "场长结束" : "";
  if (next.scores.some((score) => score < 0)) return "击飞";
  if (
    event.kind === "abort" ||
    event.kind === "chombo" ||
    state.hand < normal - 1
  )
    return "";
  const first = firstSeat(next.scores);
  const reached = next.scores[first] >= target;
  if (keep && first === state.dealer && reached)
    return event.kind === "draw" ? "听牌止" : "和了止";
  if (state.hand >= normal && reached) {
    if (keep && event.kind === "win" && event.winners.length > 1) return "";
    return "延长达标";
  }
  if (keep) return "";
  if (reached) return "末局达标";
  return next.hand >= normal + n ? "延长场结束" : "";
}

const seats = (value, n, label) => {
  if (!Array.isArray(value) || new Set(value).size !== value.length)
    throw new ValidationError(`${label}无效`);
  value.forEach((s) => integer(s, 0, n - 1, label));
  return value;
};
// Only the offline audit replays old records with the original permissive input rules.
export function settle(state, event, { legacy = false } = {}) {
  if (!event || typeof event !== "object")
    throw new ValidationError("请填写结算结果");
  if (state.finished) throw new ValidationError("牌局已结束");
  const ranked = !!targetPoints(state.rules);
  if (event.kind !== "draw" && event.nagashi != null)
    throw new ValidationError("流局满贯仅适用于荒牌流局");
  if (event.kind !== "abort" && event.abortReason != null)
    throw new ValidationError("途中流局原因无效");
  let potSeat = null;
  const next = structuredClone(state),
    n = state.rules.players,
    delta = Array(n).fill(0),
    paid = seats(event.riichi ?? [], n, "立直座位");
  paid.forEach((s) => {
    if (state.scores[s] < 1000)
      throw new ValidationError("点数不足1000，不能立直");
    delta[s] -= 1000;
  });
  let pot = state.pot + paid.length,
    keep = false,
    description = "";
  const transfer = (from, to, value) => {
    delta[from] -= value;
    delta[to] += value;
  };
  if (event.kind === "win") {
    if (
      !["ron", "tsumo"].includes(event.method) ||
      !Array.isArray(event.winners) ||
      event.winners.length < 1 ||
      event.winners.length >= n
    )
      throw new ValidationError("和牌输入无效");
    const wins = seats(
      event.winners.map((w) => w?.seat),
      n,
      "和牌座位",
    );
    if (!ranked && n === 4 && wins.length === 3)
      throw new ValidationError("三家荣和请按途中流局记录");
    if (event.method === "tsumo" && wins.length !== 1)
      throw new ValidationError("自摸只能有一位赢家");
    if (event.method === "ron") {
      integer(event.loser, 0, n - 1, "放铳座位");
      if (wins.includes(event.loser))
        throw new ValidationError("赢家不能同时放铳");
    }
    potSeat =
      event.method === "ron"
        ? [...wins].sort(
            (a, b) => ((a - event.loser + n) % n) - ((b - event.loser + n) % n),
          )[0]
        : wins[0];
    for (const w of event.winners) {
      if (!legacy && !w.yakuman && (w.fu == null || w.han == null))
        throw new ValidationError("普通和牌请填写符数和番数");
      const p = points({
        ...w,
        method: event.method,
        players: n,
        dealer: w.seat === state.dealer,
        honba: ranked && w.seat !== potSeat ? 0 : state.honba,
        kiriage: state.rules.kiriage,
        kazoe: state.rules.kazoe,
      });
      if (event.method === "ron") transfer(event.loser, w.seat, p.ron);
      else
        for (let s = 0; s < n; s++)
          if (s !== w.seat)
            transfer(s, w.seat, s === state.dealer ? p.parent : p.child);
    }
    delta[potSeat] += pot * 1000;
    pot = 0;
    keep = wins.includes(state.dealer);
    description = event.method === "ron" ? "荣和" : "自摸";
    next.honba = keep ? state.honba + 1 : 0;
  } else if (event.kind === "draw") {
    const tenpai = seats(event.tenpai ?? [], n, "听牌座位");
    if (!legacy && paid.some((s) => !tenpai.includes(s)))
      throw new ValidationError(
        "立直者须勾选听牌。若已判定无听立直违规，请改记诈胡。",
      );
    keep = tenpai.includes(state.dealer);
    const noten = ranked && n === 3 ? 2000 : 3000;
    const nagashi = seats(event.nagashi ?? [], n, "流局满贯座位");
    if (nagashi.length) {
      if (!ranked) throw new ValidationError("旧桌不支持流局满贯");
      for (const seat of nagashi)
        for (let other = 0; other < n; other++)
          if (other !== seat)
            transfer(
              other,
              seat,
              seat === state.dealer || other === state.dealer ? 4000 : 2000,
            );
    } else if (tenpai.length && tenpai.length < n)
      for (let s = 0; s < n; s++)
        delta[s] += tenpai.includes(s)
          ? noten / tenpai.length
          : -noten / (n - tenpai.length);
    next.honba++;
    description = nagashi.length ? "流局满贯" : "荒牌流局";
  } else if (event.kind === "chombo") {
    const offender = integer(event.offender, 0, n - 1, "违规座位");
    if (paid.length || event.winners?.length || event.tenpai?.length)
      throw new ValidationError(
        "诈胡只记罚付，退回本局立直棒，不与和牌或流局合并",
      );
    // Reverse mangan. The current hand never settled, so no new deposits or honba.
    for (let i = 0; i < n; i++) {
      if (i !== offender)
        transfer(
          offender,
          i,
          offender === state.dealer || i === state.dealer ? 4000 : 2000,
        );
    }
    keep = true;
    description = "诈胡罚付";
  } else if (event.kind === "abort") {
    keep = true;
    next.honba++;
    if (event.abortReason != null) {
      if (!ranked || !abortOptions(n).includes(event.abortReason))
        throw new ValidationError("该桌不适用此流局原因");
      if (event.abortReason === "四家立直" && paid.length !== 4)
        throw new ValidationError("四家立直须记录四根立直棒");
    }
    description = event.abortReason || "途中流局";
  } else throw new ValidationError("结算类型无效");
  if (!keep) {
    next.dealer = (state.dealer + 1) % n;
    next.hand++;
  }
  next.scores = state.scores.map((s, i) => s + delta[i]);
  next.pot = pot;
  const reason = endReason(state, next, event, keep);
  const end = reason ? finishMatch(next, delta, reason) : null;
  if (
    next.scores.reduce((a, b) => a + b, 0) + next.pot * 1000 !==
    n * state.rules.start
  )
    throw new ValidationError("点数不守恒");
  return { next, delta, description, potSeat, end };
}
