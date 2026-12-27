import Majiang from "@kobalab/majiang-core";
import { points } from "./scoring.js";
import { mahjongTerm } from "./yaku.js";

const VALID_TILE = /^(?:[mps][0-9]|z[1-7])$/;

function normalizeTileCode(code) {
  if (typeof code !== "string" || !VALID_TILE.test(code)) return null;
  return code;
}

function baseTileKey(code) {
  return code[0] !== "z" && code[1] === "0" ? `${code[0]}5` : code;
}

function formatMeldForMajiang(meld) {
  if (!meld || !Array.isArray(meld.tiles)) {
    throw new Error("副露格式无效");
  }
  const tiles = meld.tiles.map(normalizeTileCode);
  if (tiles.some((t) => !t)) throw new Error("副露包含无效牌面");

  const suit = tiles[0][0];
  if (tiles.some((t) => t[0] !== suit)) {
    throw new Error("副露花色不一致");
  }

  if (meld.type === "chi") {
    if (suit === "z" || tiles.length !== 3) {
      throw new Error("顺子副露必须是三张同花色数牌");
    }
    const nums = tiles
      .map((t) => ({ raw: t[1], val: t[1] === "0" ? 5 : Number(t[1]) }))
      .sort((a, b) => a.val - b.val);
    if (nums[0].val + 1 !== nums[1].val || nums[1].val + 1 !== nums[2].val) {
      throw new Error("顺子副露数字不连续");
    }
    const str = `${suit}${nums[0].raw}-${nums[1].raw}${nums[2].raw}`;
    const valid = Majiang.Shoupai.valid_mianzi(str);
    if (!valid) throw new Error("顺子副露无效");
    return valid;
  }

  const sameRank = baseTileKey(tiles[0]);
  if (tiles.some((t) => baseTileKey(t) !== sameRank)) {
    throw new Error("刻子或杠子必须是相同牌面");
  }
  // Put red 5 last so majiang-core canonicalizes cleanly
  const digits = tiles
    .map((t) => t[1])
    .sort((a, b) => (a === "0" ? 1 : b === "0" ? -1 : 0))
    .join("");

  if (meld.type === "pon") {
    if (tiles.length !== 3) throw new Error("碰必须包含三张牌");
    const valid = Majiang.Shoupai.valid_mianzi(`${suit}${digits}+`);
    if (!valid) throw new Error("刻子副露无效");
    return valid;
  }
  if (meld.type === "openKan") {
    if (tiles.length !== 4) throw new Error("明杠必须包含四张牌");
    const valid = Majiang.Shoupai.valid_mianzi(`${suit}${digits}+`);
    if (!valid) throw new Error("明杠副露无效");
    return valid;
  }
  if (meld.type === "closedKan") {
    if (tiles.length !== 4) throw new Error("暗杠必须包含四张牌");
    const valid = Majiang.Shoupai.valid_mianzi(`${suit}${digits}`);
    if (!valid) throw new Error("暗杠副露无效");
    return valid;
  }
  throw new Error("未知副露类型");
}

function buildClosedString(tiles) {
  // Group tiles by suit while preserving exact count (majiang-core parses [mpsz]\d+ chunks)
  let out = "";
  for (const t of tiles) {
    out += t;
  }
  return out;
}

/**
 * Evaluate a visual 14-tile Riichi hand using @kobalab/majiang-core and src/scoring.js.
 */
export function evaluateHand({
  closed = [],
  melds = [],
  winTile = "",
  method = "ron",
  roundWind = 0,
  seatWind = 0,
  dora = 0,
  riichi = 0,
  ippatsu = false,
  haitei = false,
  rinshan = false,
  chankan = false,
  tenhou = false,
  players = 4,
  kiriage = false,
  kazoe = true,
} = {}) {
  const fail = (reason, error) => ({
    ok: false,
    reason,
    error,
    han: 0,
    fu: 0,
    yakuman: 0,
    yakuList: [],
    scoreLabel: "",
    totalPoints: 0,
    detail: null,
  });

  if (!["ron", "tsumo"].includes(method)) {
    return fail("invalid_input", "和牌方式无效");
  }
  if (!Array.isArray(closed) || !Array.isArray(melds)) {
    return fail("invalid_input", "手牌数据无效");
  }

  const normalizedWin = normalizeTileCode(winTile);
  if (!normalizedWin) {
    return fail("incomplete", "请选择和牌张");
  }

  const normalizedClosed = closed.map(normalizeTileCode);
  if (normalizedClosed.some((t) => !t)) {
    return fail("invalid_input", "手牌包含无效牌面");
  }

  if (melds.length > 4) {
    return fail("invalid_input", "副露最多4组");
  }

  const expectedClosedCount = 13 - melds.length * 3;
  if (normalizedClosed.length !== expectedClosedCount) {
    return fail(
      "incomplete",
      `当前还需凑齐 ${expectedClosedCount + 1} 张门前手牌（含和牌张）`,
    );
  }

  // Validate 4-copy physical tile pool limit (red 5 shares pool with normal 5)
  const counts = new Map();
  const addCount = (t) => {
    const key = baseTileKey(t);
    const next = (counts.get(key) || 0) + 1;
    counts.set(key, next);
    if (next > 4) return false;
    return true;
  };
  for (const t of normalizedClosed) {
    if (!addCount(t)) return fail("too_many_tiles", "同一种牌不能超过4张");
  }
  if (!addCount(normalizedWin)) {
    return fail("too_many_tiles", "同一种牌不能超过4张");
  }

  const formattedMelds = [];
  let hasOpenMeld = false;
  try {
    for (const meld of melds) {
      const formatted = formatMeldForMajiang(meld);
      for (const t of meld.tiles) {
        if (!addCount(t)) return fail("too_many_tiles", "同一种牌不能超过4张");
      }
      formattedMelds.push(formatted);
      if (meld.type !== "closedKan") hasOpenMeld = true;
    }
  } catch (e) {
    return fail("invalid_meld", e instanceof Error ? e.message : "副露无效");
  }

  // Build Shoupai string:
  // - For tsumo, append winTile at the end of closed tiles so shoupai._zimo = winTile
  // - For ron, keep closed tiles at 13 - 3*melds and pass winTile + "=" as rongpai
  const closedPart =
    method === "tsumo"
      ? buildClosedString([...normalizedClosed, normalizedWin])
      : buildClosedString(normalizedClosed);
  const shoupaiStr = [closedPart, ...formattedMelds].join(",");

  let shoupai;
  try {
    shoupai = Majiang.Shoupai.fromString(shoupaiStr);
  } catch {
    return fail("invalid_shape", "手牌构成无效");
  }

  const rongpai = method === "ron" ? `${normalizedWin}=` : null;

  // Check structural winning shape first
  const mianziList = Majiang.Util.hule_mianzi(shoupai, rongpai);
  if (!mianziList || mianziList.length === 0) {
    return fail("invalid_shape", "未构成有效和牌牌型");
  }

  // Sanitize situation flags to legal mahjong rules
  const effectiveRiichi = hasOpenMeld ? 0 : Math.min(2, Math.max(0, Number(riichi) || 0));
  const effectiveIppatsu = effectiveRiichi > 0 && !!ippatsu;
  const effectiveHaidi = haitei ? (method === "tsumo" ? 1 : 2) : 0;
  const effectiveRinshan = method === "tsumo" && !!rinshan;
  const effectiveChankan = method === "ron" && !!chankan;
  const effectiveTenhou =
    !hasOpenMeld && melds.length === 0 && method === "tsumo" && !!tenhou
      ? seatWind === 0
        ? 1
        : 2
      : 0;

  const rule = Majiang.rule({
    切り上げ満貫あり: !!kiriage,
    数え役満あり: kazoe !== false,
  });

  const param = Majiang.Util.hule_param({
    rule,
    zhuangfeng: Math.min(3, Math.max(0, Number(roundWind) || 0)),
    menfeng: Math.min(3, Math.max(0, Number(seatWind) || 0)),
    lizhi: effectiveRiichi,
    yifa: effectiveIppatsu,
    qianggang: effectiveChankan,
    lingshang: effectiveRinshan,
    haidi: effectiveHaidi,
    tianhu: effectiveTenhou,
  });

  const res = Majiang.Util.hule(shoupai, rongpai, param);
  if (!res || !Array.isArray(res.hupai) || res.hupai.length === 0) {
    return fail("no_yaku", "无役，不能和牌");
  }

  const dealer = seatWind === 0;
  const safePlayers = players === 3 ? 3 : 4;

  if (res.damanguan) {
    const yakuman = Math.min(6, res.damanguan);
    const yakuList = res.hupai.map((h) => ({
      name: mahjongTerm(h.name),
      rawName: h.name,
      han: h.fanshu === "**" ? 2 : 1,
      yakuman: true,
    }));
    const detail = points({
      yakuman,
      dealer,
      method,
      players: safePlayers,
      honba: 0,
      kiriage: !!kiriage,
      kazoe: kazoe !== false,
    });
    return {
      ok: true,
      reason: "",
      error: "",
      han: 13 * yakuman,
      fu: 30,
      yakuman,
      yakuList,
      scoreLabel: detail.label,
      totalPoints: detail.total,
      detail,
    };
  }

  const extraDora = Math.max(0, Math.min(40, Math.floor(Number(dora) || 0)));
  const totalHan = res.fanshu + extraDora;
  const fu = res.fu;
  const yakuList = res.hupai.map((h) => ({
    name: mahjongTerm(h.name),
    rawName: h.name,
    han: typeof h.fanshu === "number" ? h.fanshu : 1,
    yakuman: false,
  }));
  if (extraDora > 0) {
    yakuList.push({
      name: "宝牌",
      rawName: "ドラ",
      han: extraDora,
      yakuman: false,
    });
  }

  const detail = points({
    han: totalHan,
    fu,
    yakuman: 0,
    dealer,
    method,
    players: safePlayers,
    honba: 0,
    kiriage: !!kiriage,
    kazoe: kazoe !== false,
  });

  const scoreLabel = detail.label
    ? `${totalHan}番 · ${detail.label}`
    : `${totalHan}番${fu}符`;

  return {
    ok: true,
    reason: "",
    error: "",
    han: totalHan,
    fu,
    yakuman: 0,
    yakuList,
    scoreLabel,
    totalPoints: detail.total,
    detail,
  };
}
