import { useMemo, useState } from "react";
import { Delete, RotateCcw, Sparkles } from "lucide-react";
import {
  evaluateHand,
  type EvalMeldInput,
  type EvaluateHandResult,
} from "../../hand-eval.js";
import { MahjongTile, tileLabel, type TileCode } from "./MahjongTile";

export interface HandApplyPayload {
  han: number;
  fu: number;
  yakuman: number;
  method: "ron" | "tsumo";
  result: EvaluateHandResult;
}

interface HandEvaluatorProps {
  initialMethod?: "ron" | "tsumo";
  initialRoundWind?: 0 | 1 | 2 | 3;
  initialSeatWind?: 0 | 1 | 2 | 3;
  initialRiichi?: 0 | 1 | 2;
  players?: 3 | 4;
  kiriage?: boolean;
  kazoe?: boolean;
  lockMethod?: boolean;
  applyLabel?: string;
  compact?: boolean;
  onApply: (payload: HandApplyPayload) => void;
}

type InputTarget = "closed" | "chi" | "pon" | "openKan" | "closedKan";

const SUIT_ROWS: ReadonlyArray<{ label: string; tiles: TileCode[] }> = [
  {
    label: "万",
    tiles: ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8", "m9", "m0"],
  },
  {
    label: "筒",
    tiles: ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8", "p9", "p0"],
  },
  {
    label: "索",
    tiles: ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s0"],
  },
  {
    label: "字",
    tiles: ["z1", "z2", "z3", "z4", "z5", "z6", "z7"],
  },
];

const WINDS = ["东", "南", "西", "北"] as const;

function baseKey(code: TileCode): string {
  return code[0] !== "z" && code[1] === "0" ? `${code[0]}5` : code;
}

function sortTileCode(a: TileCode, b: TileCode): number {
  const order = { m: 0, p: 1, s: 2, z: 3 };
  const sa = order[a[0] as keyof typeof order] ?? 4;
  const sb = order[b[0] as keyof typeof order] ?? 4;
  if (sa !== sb) return sa - sb;
  const na = a[1] === "0" ? 5.1 : Number(a[1]);
  const nb = b[1] === "0" ? 5.1 : Number(b[1]);
  return na - nb;
}

export function HandEvaluator({
  initialMethod = "ron",
  initialRoundWind = 0,
  initialSeatWind = 1,
  initialRiichi = 0,
  players = 4,
  kiriage = false,
  kazoe = true,
  lockMethod = false,
  applyLabel = "应用此番符",
  compact = false,
  onApply,
}: HandEvaluatorProps) {
  const [tiles, setTiles] = useState<TileCode[]>([]);
  const [melds, setMelds] = useState<EvalMeldInput[]>([]);
  const [target, setTarget] = useState<InputTarget>("closed");
  const [meldError, setMeldError] = useState("");

  const [method, setMethod] = useState<"ron" | "tsumo">(initialMethod);
  const [roundWind, setRoundWind] = useState<0 | 1 | 2 | 3>(initialRoundWind);
  const [seatWind, setSeatWind] = useState<0 | 1 | 2 | 3>(initialSeatWind);
  const [riichi, setRiichi] = useState<0 | 1 | 2>(initialRiichi);
  const [ippatsu, setIppatsu] = useState(false);
  const [dora, setDora] = useState(0);
  const [showMore, setShowMore] = useState(false);
  const [haitei, setHaitei] = useState(false);
  const [rinshan, setRinshan] = useState(false);
  const [chankan, setChankan] = useState(false);
  const [tenhou, setTenhou] = useState(false);

  const hasOpenMeld = melds.some((m) => m.type !== "closedKan");
  const maxHandTiles = 14 - melds.length * 3;
  const remaining = Math.max(0, maxHandTiles - tiles.length);

  // Count physical pool (red 5 shares pool with 5; max 1 red 5 per suit)
  const poolCounts = useMemo(() => {
    const map = new Map<string, number>();
    const add = (t: string) => {
      const k = baseKey(t as TileCode);
      map.set(k, (map.get(k) || 0) + 1);
      if (t[1] === "0") {
        map.set(t, (map.get(t) || 0) + 1);
      }
    };
    tiles.forEach(add);
    melds.forEach((m) => m.tiles.forEach(add));
    return map;
  }, [tiles, melds]);

  const canAddTile = (code: TileCode, copies = 1): boolean => {
    const k = baseKey(code);
    if ((poolCounts.get(k) || 0) + copies > 4) return false;
    if (code[1] === "0" && (poolCounts.get(code) || 0) >= 1) return false;
    return true;
  };

  const handlePickTile = (code: TileCode) => {
    setMeldError("");
    if (target === "closed") {
      if (tiles.length >= maxHandTiles) return;
      if (!canAddTile(code, 1)) return;
      setTiles((prev) => [...prev, code]);
      return;
    }

    if (melds.length >= 4 || tiles.length > 14 - (melds.length + 1) * 3) {
      setMeldError("手牌张数已满，请先删去部分门前牌再添加副露");
      return;
    }

    if (target === "chi") {
      if (code[0] === "z") {
        setMeldError("字牌不能吃");
        return;
      }
      const suit = code[0];
      const num = code[1] === "0" ? 5 : Number(code[1]);
      if (num > 7) {
        setMeldError("请点顺子的最小牌（1~7）");
        return;
      }
      const seq: TileCode[] = [
        code,
        `${suit}${num + 1}` as TileCode,
        `${suit}${num + 2}` as TileCode,
      ];
      if (!seq.every((t) => canAddTile(t, 1))) {
        setMeldError("剩余牌张不足，无法组成顺子");
        return;
      }
      setMelds((prev) => [...prev, { type: "chi", tiles: seq }]);
      setRiichi(0);
      setIppatsu(false);
      setTarget("closed");
      return;
    }

    const need = target === "pon" ? 3 : 4;
    const normalCode = (
      code[0] !== "z" && code[1] === "0" ? `${code[0]}5` : code
    ) as TileCode;
    if (!canAddTile(normalCode, need)) {
      setMeldError(`剩余 ${tileLabel(normalCode)} 不足 ${need} 张`);
      return;
    }
    const meldTiles: TileCode[] =
      code[1] === "0"
        ? [code, ...Array(need - 1).fill(normalCode)]
        : Array(need).fill(code);
    setMelds((prev) => [...prev, { type: target, tiles: meldTiles }]);
    if (target !== "closedKan") {
      setRiichi(0);
      setIppatsu(false);
    }
    setTarget("closed");
  };

  const removeClosedAt = (index: number) => {
    setTiles((prev) => prev.filter((_, i) => i !== index));
  };

  const removeMeldAt = (index: number) => {
    setMelds((prev) => prev.filter((_, i) => i !== index));
  };

  const sortClosed = () => {
    if (tiles.length <= 1) return;
    setTiles((prev) => {
      const win = prev[prev.length - 1];
      const rest = [...prev.slice(0, -1)].sort(sortTileCode);
      return [...rest, win];
    });
  };

  const resetAll = () => {
    setTiles([]);
    setMelds([]);
    setTarget("closed");
    setMeldError("");
    setDora(0);
    setHaitei(false);
    setRinshan(false);
    setChankan(false);
    setTenhou(false);
  };

  const effectiveMethod = lockMethod ? initialMethod : method;

  // Closed tiles except last (which is the winning tile when complete)
  const isComplete = tiles.length === maxHandTiles;
  const closedPart = isComplete ? tiles.slice(0, -1) : tiles;
  const winTile = isComplete ? tiles[tiles.length - 1] : "";

  const evalResult = useMemo<EvaluateHandResult | null>(() => {
    if (!isComplete || !winTile) return null;
    return evaluateHand({
      closed: closedPart,
      melds,
      winTile,
      method: effectiveMethod,
      roundWind,
      seatWind,
      dora,
      riichi: hasOpenMeld ? 0 : riichi,
      ippatsu: !hasOpenMeld && riichi > 0 && ippatsu,
      haitei,
      rinshan: effectiveMethod === "tsumo" && rinshan,
      chankan: effectiveMethod === "ron" && chankan,
      tenhou:
        !hasOpenMeld &&
        melds.length === 0 &&
        effectiveMethod === "tsumo" &&
        tenhou,
      players,
      kiriage,
      kazoe,
    });
  }, [
    isComplete,
    closedPart,
    melds,
    winTile,
    effectiveMethod,
    roundWind,
    seatWind,
    dora,
    riichi,
    ippatsu,
    haitei,
    rinshan,
    chankan,
    tenhou,
    hasOpenMeld,
    players,
    kiriage,
    kazoe,
  ]);

  return (
    <div className={`hand-eval${compact ? " is-compact" : ""}`}>
      {/* 14-Tile Hand Tray */}
      <div className="he-tray-head">
        <span className="he-status">
          {isComplete ? "已凑齐 14 张（点牌可移除）" : `还差 ${remaining} 张`}
        </span>
        <div className="he-tray-tools">
          <button
            type="button"
            className="he-mini-btn"
            disabled={tiles.length < 2}
            onClick={sortClosed}
          >
            理牌
          </button>
          <button
            type="button"
            className="he-mini-btn"
            aria-label="退格删牌"
            disabled={!tiles.length && !melds.length}
            onClick={() => {
              if (tiles.length) setTiles((prev) => prev.slice(0, -1));
              else if (melds.length) setMelds((prev) => prev.slice(0, -1));
            }}
          >
            <Delete className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>退格</span>
          </button>
          <button
            type="button"
            className="he-mini-btn"
            disabled={!tiles.length && !melds.length}
            onClick={resetAll}
          >
            <RotateCcw className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>清空</span>
          </button>
        </div>
      </div>

      <div className="he-hand-tray" aria-label="已选手牌">
        {tiles.length === 0 && melds.length === 0 ? (
          <span className="he-placeholder">点下方麻将牌录入 14 张手牌（最后一张为和牌张）</span>
        ) : (
          <div className="mj-hand-strip">
            <div className="mj-closed-group">
              {closedPart.map((t, i) => (
                <button
                  key={`${t}-${i}`}
                  type="button"
                  className="he-tray-tile"
                  aria-label={`移除 ${tileLabel(t)}`}
                  onClick={() => removeClosedAt(i)}
                >
                  <MahjongTile code={t} size={compact ? "xs" : "sm"} decorative />
                </button>
              ))}
            </div>
            {winTile && (
              <button
                type="button"
                className="he-tray-tile he-tray-win"
                aria-label={`移除和牌张 ${tileLabel(winTile)}`}
                onClick={() => removeClosedAt(tiles.length - 1)}
              >
                <MahjongTile
                  code={winTile}
                  size={compact ? "xs" : "sm"}
                  winning
                  decorative
                />
              </button>
            )}
            {melds.length > 0 && (
              <div className="mj-melds-group">
                {melds.map((m, mi) => (
                  <button
                    key={mi}
                    type="button"
                    className="he-meld-chip"
                    aria-label={`移除第${mi + 1}组副露`}
                    onClick={() => removeMeldAt(mi)}
                  >
                    {m.tiles.map((t, ti) => {
                      const isBack =
                        m.type === "closedKan" && (ti === 0 || ti === 3);
                      const isCalled =
                        m.type !== "closedKan" && ti === 0;
                      return (
                        <MahjongTile
                          key={ti}
                          code={(isBack ? "back" : t) as TileCode}
                          size={compact ? "xs" : "sm"}
                          sideways={isCalled}
                          decorative
                        />
                      );
                    })}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Evaluation Banner */}
      {evalResult && (
        <div
          className={`he-result${evalResult.ok ? " is-ok" : " is-err"}`}
          aria-live="polite"
        >
          {evalResult.ok ? (
            <>
              <div className="he-result-main">
                <div>
                  <strong>{evalResult.scoreLabel}</strong>
                  <span className="he-result-pts">
                    {evalResult.totalPoints.toLocaleString()} 点
                  </span>
                </div>
                <button
                  type="button"
                  className="primary he-apply-btn"
                  data-he-apply=""
                  onClick={() =>
                    onApply({
                      han: evalResult.han,
                      fu: evalResult.fu,
                      yakuman: evalResult.yakuman,
                      method: effectiveMethod,
                      result: evalResult,
                    })
                  }
                >
                  <Sparkles className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                  <span>{applyLabel}</span>
                </button>
              </div>
              <div className="he-yaku-pills">
                {evalResult.yakuList.map((y, idx) => (
                  <span
                    key={`${y.name}-${idx}`}
                    className={`he-yaku-pill${y.yakuman ? " is-yakuman" : ""}`}
                  >
                    {y.name}
                    <small>
                      {y.yakuman
                        ? y.han > 1
                          ? "双倍役满"
                          : "役满"
                        : `${y.han}番`}
                    </small>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="he-result-err">{evalResult.error}</div>
          )}
        </div>
      )}

      {/* Target Mode: Closed vs Melds */}
      <div className="he-mode-bar" role="group" aria-label="录入目标">
        {(
          [
            ["closed", "手牌"],
            ["chi", "吃(点首张)"],
            ["pon", "碰"],
            ["openKan", "明杠"],
            ["closedKan", "暗杠"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            className={target === mode ? "selected" : undefined}
            aria-pressed={target === mode}
            onClick={() => {
              setMeldError("");
              setTarget(mode);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {meldError && <p className="he-meld-err">{meldError}</p>}

      {/* 34-Tile Visual Keyboard */}
      <div className="he-keyboard" role="group" aria-label="麻将牌键盘">
        {SUIT_ROWS.map((row) => (
          <div key={row.label} className="he-key-row">
            {row.tiles.map((code) => {
              const disabled =
                target === "closed"
                  ? tiles.length >= maxHandTiles || !canAddTile(code, 1)
                  : target === "chi"
                    ? code[0] === "z" ||
                      (code[1] !== "0" && Number(code[1]) > 7) ||
                      !canAddTile(code, 1)
                    : !canAddTile(
                        (code[0] !== "z" && code[1] === "0"
                          ? `${code[0]}5`
                          : code) as TileCode,
                        target === "pon" ? 3 : 4,
                      );
              return (
                <button
                  key={code}
                  type="button"
                  className="he-key-btn"
                  data-key-tile={code}
                  aria-label={tileLabel(code)}
                  disabled={disabled}
                  onClick={() => handlePickTile(code)}
                >
                  <MahjongTile code={code} size="xs" decorative />
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Situation Bar (Button-Only, Zero native selects/checkboxes) */}
      <div className="he-situations">
        {!lockMethod && (
          <div className="he-sit-row">
            <span className="he-sit-label">方式</span>
            <div className="he-sit-pills">
              {(
                [
                  ["ron", "荣和"],
                  ["tsumo", "自摸"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  className={method === m ? "selected" : undefined}
                  aria-pressed={method === m}
                  onClick={() => setMethod(m)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="he-sit-row">
          <span className="he-sit-label">立直</span>
          <div className="he-sit-pills">
            {(
              [
                [0, "无"],
                [1, "立直"],
                [2, "双立直"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                disabled={val > 0 && hasOpenMeld}
                className={
                  (!hasOpenMeld ? riichi : 0) === val ? "selected" : undefined
                }
                aria-pressed={(!hasOpenMeld ? riichi : 0) === val}
                onClick={() => {
                  setRiichi(val);
                  if (val === 0) setIppatsu(false);
                }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              disabled={hasOpenMeld || riichi === 0}
              className={
                !hasOpenMeld && riichi > 0 && ippatsu ? "selected" : undefined
              }
              aria-pressed={!hasOpenMeld && riichi > 0 && ippatsu}
              onClick={() => setIppatsu((v) => !v)}
            >
              一发
            </button>
          </div>
        </div>

        <div className="he-sit-row">
          <span className="he-sit-label">场风</span>
          <div className="he-sit-pills">
            {([0, 1] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={roundWind === w ? "selected" : undefined}
                aria-pressed={roundWind === w}
                onClick={() => setRoundWind(w)}
              >
                {WINDS[w]}
              </button>
            ))}
          </div>
          <span className="he-sit-label">自风</span>
          <div className="he-sit-pills">
            {([0, 1, 2, 3] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={seatWind === w ? "selected" : undefined}
                aria-pressed={seatWind === w}
                onClick={() => setSeatWind(w)}
              >
                {WINDS[w]}
              </button>
            ))}
          </div>
        </div>

        <div className="he-sit-row">
          <span className="he-sit-label">宝牌</span>
          <div className="he-dora-step">
            <button
              type="button"
              aria-label="减少宝牌"
              disabled={dora <= 0}
              onClick={() => setDora((d) => Math.max(0, d - 1))}
            >
              −
            </button>
            <strong>{dora}</strong>
            <button
              type="button"
              aria-label="增加宝牌"
              disabled={dora >= 20}
              onClick={() => setDora((d) => Math.min(20, d + 1))}
            >
              ＋
            </button>
          </div>
          <button
            type="button"
            className={`he-more-toggle${showMore ? " selected" : ""}`}
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
          >
            更多条件
          </button>
        </div>

        {showMore && (
          <div className="he-sit-row he-more-row">
            <div className="he-sit-pills">
              <button
                type="button"
                className={haitei ? "selected" : undefined}
                aria-pressed={haitei}
                onClick={() => setHaitei((v) => !v)}
              >
                {effectiveMethod === "tsumo" ? "海底摸月" : "河底捞鱼"}
              </button>
              <button
                type="button"
                disabled={effectiveMethod !== "tsumo"}
                className={
                  effectiveMethod === "tsumo" && rinshan
                    ? "selected"
                    : undefined
                }
                aria-pressed={effectiveMethod === "tsumo" && rinshan}
                onClick={() => setRinshan((v) => !v)}
              >
                岭上开花
              </button>
              <button
                type="button"
                disabled={effectiveMethod !== "ron"}
                className={
                  effectiveMethod === "ron" && chankan ? "selected" : undefined
                }
                aria-pressed={effectiveMethod === "ron" && chankan}
                onClick={() => setChankan((v) => !v)}
              >
                抢杠
              </button>
              <button
                type="button"
                disabled={
                  effectiveMethod !== "tsumo" || hasOpenMeld || melds.length > 0
                }
                className={
                  effectiveMethod === "tsumo" &&
                  !hasOpenMeld &&
                  melds.length === 0 &&
                  tenhou
                    ? "selected"
                    : undefined
                }
                aria-pressed={
                  effectiveMethod === "tsumo" &&
                  !hasOpenMeld &&
                  melds.length === 0 &&
                  tenhou
                }
                onClick={() => setTenhou((v) => !v)}
              >
                {seatWind === 0 ? "天和" : "地和"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
