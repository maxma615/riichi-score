import { useRef, useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { FU, abortOptions, points, targetPoints } from "../../scoring.js";
import {
  roundStatus,
  settlementView,
  type SettlementView,
} from "../../settlement-view.js";
import { signed } from "../../score-history.js";
import { roundLabel, type Room } from "../types";
import { OutcomeIconSvg, RiichiStickSvg } from "../components/Visuals";
import { HandEvaluator } from "../components/HandEvaluator";

type RecordKind = "win" | "tsumo" | "ron" | "draw" | "abort" | "chombo";

interface WinnerDraft {
  han: number;
  fu: number;
  yakuman: number;
}

interface RecordModalProps {
  room: Room;
  version: number;
  busy: boolean;
  stale: boolean;
  onSubmitEvent: (event: Record<string, unknown>, version: number) => void;
}

function isFuValid(han: number, fu: number, method: "tsumo" | "ron"): boolean {
  try {
    points({ han, fu, method });
    return true;
  } catch {
    return false;
  }
}

export function RecordModal({
  room,
  version,
  busy,
  stale,
  onSubmitEvent,
}: RecordModalProps) {
  const [kind, setKind] = useState<RecordKind>("win");
  const [savedWinMethod, setSavedWinMethod] = useState<"win" | "tsumo" | "ron">(
    "win",
  );
  const [winners, setWinners] = useState<Set<number>>(() => new Set());
  const [winnerStats, setWinnerStats] = useState<Record<number, WinnerDraft>>(
    () =>
      Object.fromEntries(
        room.members.map((_, s) => [s, { han: 3, fu: 30, yakuman: 0 }]),
      ),
  );
  const [loser, setLoser] = useState<number>(-1);
  const [offender, setOffender] = useState<number>(-1);
  const [riichi, setRiichi] = useState<Set<number>>(() => new Set());
  const [tenpai, setTenpai] = useState<Set<number>>(() => new Set());
  const [nagashi, setNagashi] = useState<Set<number>>(() => new Set());
  const [abortReason, setAbortReason] = useState<string>("");
  const [evalOpenSeat, setEvalOpenSeat] = useState<number | null>(null);

  const abortDetailsRef = useRef<HTMLDetailsElement>(null);
  const abortSummaryRef = useRef<HTMLElement>(null);

  const seatName = (s: number) => room.members[s]?.name ?? `座位 ${s + 1}`;
  const isWinTab = kind === "win" || kind === "tsumo" || kind === "ron";
  const ranked = !!targetPoints(room.rules);
  const status = roundStatus(room);
  const hideRiichi =
    kind === "chombo" || (kind === "abort" && abortReason === "四家立直");

  const getNormalizedWinner = (seat: number): WinnerDraft => {
    const raw = winnerStats[seat] ?? { han: 3, fu: 30, yakuman: 0 };
    if (
      (kind === "tsumo" || kind === "ron") &&
      !isFuValid(raw.han, raw.fu, kind)
    ) {
      return { ...raw, fu: 30 };
    }
    return raw;
  };

  const buildEvent = (): Record<string, unknown> => {
    const riichiList = [...riichi].sort((a, b) => a - b);
    if (kind === "chombo") {
      if (offender < 0) throw new Error("请选择违规玩家");
      return { kind: "chombo", offender };
    }
    if (kind === "draw") {
      return {
        kind: "draw",
        riichi: riichiList,
        ...(ranked ? { nagashi: [...nagashi].sort((a, b) => a - b) } : {}),
        tenpai: [...tenpai].sort((a, b) => a - b),
      };
    }
    if (kind === "abort") {
      return {
        kind: "abort",
        riichi: abortReason === "四家立直" ? [0, 1, 2, 3] : riichiList,
        ...(abortReason ? { abortReason } : {}),
      };
    }
    if (!winners.size) throw new Error("请选择和牌玩家");
    if (kind === "win") throw new Error("请选择自摸或荣和");
    if (kind === "tsumo" && winners.size !== 1)
      throw new Error("自摸只能选择一人");
    if (kind === "ron" && loser < 0) throw new Error("请选择放铳玩家");
    const winList = room.members
      .map((_, s) => s)
      .filter((s) => winners.has(s))
      .map((seat) => {
        const st = getNormalizedWinner(seat);
        return { seat, han: st.han, fu: st.fu, yakuman: st.yakuman };
      });
    return {
      kind: "win",
      method: kind,
      winners: winList,
      riichi: riichiList,
      ...(kind === "ron" ? { loser } : {}),
    };
  };

  let previewView: SettlementView | null = null;
  let previewError = "";
  let builtEvent: Record<string, unknown> | null = null;
  try {
    builtEvent = buildEvent();
    previewView = settlementView(room, builtEvent);
  } catch (e) {
    previewError = e instanceof Error ? e.message : "请完善本局信息";
  }

  const switchResultTab = (nextTab: "win" | "draw" | "abort" | "chombo") => {
    const currentTab = isWinTab ? "win" : kind;
    if (currentTab === nextTab) return;
    if (kind === "win" || kind === "tsumo" || kind === "ron") {
      setSavedWinMethod(kind);
    }
    setKind(nextTab === "win" ? savedWinMethod : nextTab);
  };

  const toggleSet = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    seat: number,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(seat)) next.delete(seat);
      else next.add(seat);
      return next;
    });
  };

  const toggleWinner = (seat: number) => {
    const next = new Set(winners);
    if (next.has(seat)) next.delete(seat);
    else next.add(seat);
    setWinners(next);
    if (next.has(loser)) setLoser(-1);
    if (next.size > 1 && kind === "tsumo") {
      setKind("ron");
    }
  };

  const updateWinnerStat = (seat: number, patch: Partial<WinnerDraft>) => {
    setWinnerStats((prev) => {
      const cur = prev[seat] ?? { han: 3, fu: 30, yakuman: 0 };
      const updated = { ...cur, ...patch };
      if (
        (kind === "tsumo" || kind === "ron") &&
        !isFuValid(updated.han, updated.fu, kind)
      ) {
        updated.fu = 30;
      }
      return { ...prev, [seat]: updated };
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!builtEvent || busy || stale) return;
    onSubmitEvent(builtEvent, version);
  };

  const maxWinners = ranked ? room.rules.players - 1 : 2;
  const num = (x: number) => x.toLocaleString();
  const topRow = previewView
    ? [...previewView.rows].sort((a, b) => b.value - a.value)[0]
    : null;
  const stickyNextText = previewView
    ? previewView.next.finished
      ? "本场结束"
      : `${roundLabel(previewView.next.hand, room.rules.players)} ${previewView.next.honba}本场`
    : "";

  return (
    <>
      <div className="record-status">
        <b>{room.honba} 本场</b>
        <span>
          {status.label} · 庄家 {status.dealerName}
        </span>
      </div>
      <form id="record-form" onSubmit={handleSubmit}>
        <div className="choice-row result-types">
          {(
            [
              ["win", "和牌"],
              ["draw", "荒牌流局"],
              ["abort", "途中流局"],
              ["chombo", "诈胡"],
            ] as const
          ).map(([resKind, label]) => {
            const selected = resKind === (isWinTab ? "win" : kind);
            return (
              <button
                key={resKind}
                type="button"
                data-result={resKind}
                className={selected ? "selected" : undefined}
                aria-pressed={selected}
                onClick={() => switchResultTab(resKind)}
              >
                <OutcomeIconSvg kind={resKind} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div id="record-fields">
          {kind === "chombo" && (
            <>
              <h2 className="record-question">谁被判诈胡？</h2>
              <p className="muted">
                仅在全桌确认本局作废时使用。反向满贯，庄家付每人 4,000
                点，闲家付庄家 4,000 点、其他闲家各 2,000 点。
              </p>
              <div className="choice-row winner-picker">
                {room.members.map((_, seat) => (
                  <button
                    key={seat}
                    type="button"
                    data-offender={seat}
                    aria-pressed={offender === seat}
                    onClick={() => setOffender(seat)}
                  >
                    {seatName(seat)}
                    {seat === room.dealer ? " · 庄" : ""}
                  </button>
                ))}
              </div>
              <p className="muted">
                未击飞则原局重打，不加本场。本局立直棒退回，保留此前供托{" "}
                {room.pot} 根。
              </p>
            </>
          )}

          {isWinTab && (
            <>
              <h2 className="record-question">谁和牌了？</h2>
              <div className="choice-row winner-picker">
                {room.members.map((_, s) => {
                  const selected = winners.has(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      data-winner-seat={s}
                      disabled={!selected && winners.size >= maxWinners}
                      className={selected ? "selected" : undefined}
                      aria-pressed={selected}
                      onClick={() => toggleWinner(s)}
                    >
                      {seatName(s)}
                    </button>
                  );
                })}
              </div>

              <div id="method-choice" hidden={!winners.size}>
                <h3>怎么和的？</h3>
                <div className="choice-row">
                  {(
                    [
                      ["tsumo", "自摸"],
                      ["ron", "荣和"],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      data-method={m}
                      disabled={m === "tsumo" && winners.size > 1}
                      className={kind === m ? "selected" : undefined}
                      aria-pressed={kind === m}
                      onClick={() => setKind(m)}
                    >
                      <OutcomeIconSvg kind={m} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div id="loser-choice" hidden={kind !== "ron" || !winners.size}>
                <h3>谁放铳了？</h3>
                <div className="choice-row winner-picker">
                  {room.members.map((_, s) => (
                    <button
                      key={s}
                      type="button"
                      data-loser-seat={s}
                      disabled={winners.has(s)}
                      className={loser === s ? "selected" : undefined}
                      aria-pressed={loser === s}
                      onClick={() => setLoser(s)}
                    >
                      {seatName(s)}
                    </button>
                  ))}
                </div>
              </div>

              <div
                id="winning-details"
                hidden={
                  !winners.size ||
                  kind === "win" ||
                  (kind === "ron" && loser < 0)
                }
              >
                {room.members.map((_, s) => {
                  const st = getNormalizedWinner(s);
                  const activeMethod: "tsumo" | "ron" =
                    kind === "tsumo" ? "tsumo" : "ron";
                  const nPlayers = room.rules.players;
                  const roundWind = (Math.floor(room.hand / nPlayers) % 4) as
                    | 0
                    | 1
                    | 2
                    | 3;
                  const seatWind = ((s - room.dealer + nPlayers) % nPlayers) as
                    | 0
                    | 1
                    | 2
                    | 3;
                  const evalExpanded = evalOpenSeat === s;
                  return (
                    <div
                      key={s}
                      className="winner divider"
                      data-seat={s}
                      data-han={st.han}
                      data-fu={st.fu}
                      hidden={!winners.has(s)}
                    >
                      <div className="between winner-head">
                        <h3>
                          {seatName(s)}
                          {kind === "tsumo" ? " · 自摸" : " · 荣和"}
                        </h3>
                        <button
                          type="button"
                          className={`he-drawer-btn${evalExpanded ? " selected" : ""}`}
                          data-toggle-hand-eval={s}
                          aria-expanded={evalExpanded}
                          onClick={() =>
                            setEvalOpenSeat(evalExpanded ? null : s)
                          }
                        >
                          <Sparkles
                            className="vis-ico"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                          <span>{evalExpanded ? "收起点牌" : "点牌自动判番"}</span>
                        </button>
                      </div>
                      {evalExpanded && (
                        <div className="he-record-drawer">
                          <HandEvaluator
                            key={`he-${s}-${riichi.has(s) ? 1 : 0}`}
                            compact
                            lockMethod
                            initialMethod={activeMethod}
                            initialRoundWind={roundWind}
                            initialSeatWind={seatWind}
                            initialRiichi={riichi.has(s) ? 1 : 0}
                            players={nPlayers === 3 ? 3 : 4}
                            kiriage={room.rules.kiriage}
                            kazoe={room.rules.kazoe}
                            applyLabel="填入此番符"
                            onApply={({ han, fu, yakuman }) => {
                              updateWinnerStat(s, {
                                han: yakuman ? st.han : han,
                                fu: yakuman ? 30 : fu,
                                yakuman,
                              });
                              setEvalOpenSeat(null);
                            }}
                          />
                        </div>
                      )}
                      <div className="record-label">番数</div>
                      <div className="counter record-counter">
                        <button
                          type="button"
                          data-han-step="-1"
                          aria-label="减少一番"
                          disabled={st.han <= 1}
                          onClick={() =>
                            updateWinnerStat(s, {
                              han: Math.max(1, st.han - 1),
                            })
                          }
                        >
                          −
                        </button>
                        <output className="han">{st.han} 番</output>
                        <button
                          type="button"
                          data-han-step="1"
                          aria-label="增加一番"
                          disabled={st.han >= 100}
                          onClick={() =>
                            updateWinnerStat(s, {
                              han: Math.min(100, st.han + 1),
                            })
                          }
                        >
                          ＋
                        </button>
                      </div>
                      <div className="record-label">符数</div>
                      <div className="fu-choices">
                        {FU.map((f) => {
                          const valid = isFuValid(st.han, f, activeMethod);
                          const selected = st.fu === f;
                          return (
                            <button
                              key={f}
                              type="button"
                              data-fu-choice={f}
                              disabled={!valid}
                              aria-pressed={selected}
                              className={selected ? "selected" : undefined}
                              onClick={() => updateWinnerStat(s, { fu: f })}
                            >
                              {f}符
                            </button>
                          );
                        })}
                      </div>
                      <div className="record-label">役满</div>
                      <div className="fu-choices">
                        {[0, 1, 2, 3, 4, 5, 6].map((n) => {
                          const selected = st.yakuman === n;
                          return (
                            <button
                              key={n}
                              type="button"
                              data-yakuman-choice={n}
                              aria-pressed={selected}
                              className={selected ? "selected" : undefined}
                              onClick={() =>
                                updateWinnerStat(s, { yakuman: n })
                              }
                            >
                              {n === 0
                                ? "普通符番"
                                : n === 1
                                  ? "役满"
                                  : `${n}倍役满`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {kind === "draw" && (
            <>
              <h2 className="record-question">谁听牌了？</h2>
              <div className="player-checks">
                {room.members.map((_, s) => {
                  const selected = tenpai.has(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`player-toggle${selected ? " selected" : ""}`}
                      data-tenpai-seat={s}
                      aria-pressed={selected}
                      onClick={() => toggleSet(setTenpai, s)}
                    >
                      {seatName(s)}
                    </button>
                  );
                })}
              </div>
              {ranked && (
                <>
                  <p className="muted">
                    不听罚符共 {room.rules.players === 3 ? "2,000" : "3,000"}{" "}
                    点，庄家听牌连庄。
                  </p>
                  <details
                    className="nagashi"
                    open={nagashi.size > 0 || undefined}
                  >
                    <summary>流局满贯 · 可多选</summary>
                    <p className="muted">
                      选成立者，按满贯自摸代替罚符。仍按听牌决定连庄。
                    </p>
                    <div className="player-checks">
                      {room.members.map((m, s) => {
                        const selected = nagashi.has(s);
                        return (
                          <button
                            key={s}
                            type="button"
                            className={`player-toggle${selected ? " selected" : ""}`}
                            data-nagashi-seat={s}
                            aria-pressed={selected}
                            onClick={() => toggleSet(setNagashi, s)}
                          >
                            {m?.name || seatName(s)}
                          </button>
                        );
                      })}
                    </div>
                  </details>
                </>
              )}
            </>
          )}

          {kind === "abort" && (
            <>
              <h2 className="record-question">途中流局</h2>
              <p>庄家连庄，本场加一，供托保留。不结算听牌罚符。</p>
              {ranked && (
                <>
                  <details ref={abortDetailsRef} className="abort-reasons">
                    <summary ref={abortSummaryRef} id="abort-summary">
                      {abortReason ? `原因 · ${abortReason}` : "标注原因（选填）"}
                    </summary>
                    <small>再点已选原因即可取消标注。</small>
                    <div className="player-checks">
                      {abortOptions(room.rules.players).map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          data-abort={reason}
                          aria-pressed={abortReason === reason}
                          onClick={() => {
                            setAbortReason((prev) =>
                              prev === reason ? "" : reason,
                            );
                            if (abortDetailsRef.current) {
                              abortDetailsRef.current.open = false;
                            }
                            abortSummaryRef.current?.focus({
                              preventScroll: true,
                            });
                          }}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  </details>
                  <p
                    className="muted"
                    id="abort-note"
                    hidden={abortReason !== "四家立直"}
                  >
                    {abortReason === "四家立直"
                      ? "自动扣除四家各 1,000 点，供托增加 4 根。"
                      : ""}
                  </p>
                </>
              )}
            </>
          )}
        </div>

        <div id="riichi-field" className="divider" hidden={hideRiichi}>
          <p className="muted stick-row">
            <RiichiStickSvg />
            <span>本局立直 · 每人1000点</span>
          </p>
          <div className="player-checks">
            {room.members.map((_, s) => {
              const selected = riichi.has(s);
              return (
                <button
                  key={s}
                  type="button"
                  className={`player-toggle${selected ? " selected" : ""}`}
                  data-riichi-seat={s}
                  aria-pressed={selected}
                  onClick={() => toggleSet(setRiichi, s)}
                >
                  {seatName(s)}
                </button>
              );
            })}
          </div>
        </div>

        <div id="preview">
          {previewView ? (
            <>
              {(previewView.penalty || previewView.nagashi) && (
                <>
                  <h3>
                    {previewView.nagashi ? "流局满贯支付" : "诈胡赔付明细"}
                  </h3>
                  {previewView.transfers.map((t, idx) => (
                    <p key={idx} className="payment-transfer">
                      {t.fromName} → {t.toName}　<b>{num(t.total)} 点</b>
                    </p>
                  ))}
                </>
              )}
              {previewView.winning && (
                <>
                  <h3>每人最终支付</h3>
                  <table className="payment-table">
                    <thead>
                      <tr>
                        <th>玩家</th>
                        <th>基础点数</th>
                        <th>本场加点</th>
                        <th>最终支付</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewView.rows.map((r) => (
                        <tr key={r.seat}>
                          <th>{r.name}</th>
                          <td>{num(r.base)}</td>
                          <td>+{num(r.bonus)}</td>
                          <td>
                            <b>{num(r.total)}</b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {previewView.transfers.map((t, idx) => (
                    <p key={idx} className="payment-transfer">
                      {t.fromName} → {t.toName}：{num(t.base)} + {num(t.bonus)}{" "}
                      = <b>{num(t.total)}</b>
                    </p>
                  ))}
                  {previewView.potIncome > 0 && (
                    <p>
                      供托收入：{previewView.potName} 领取{" "}
                      {num(previewView.potIncome)} 点
                    </p>
                  )}
                </>
              )}
              <h3>本局收支</h3>
              {previewView.rows.map((r) => (
                <div key={r.seat} className="line">
                  <span>
                    {r.name}
                    {r.riichi ? ` · 立直支出 ${num(r.riichi)}` : ""}
                  </span>
                  <b className={r.positive ? "positive" : "negative"}>
                    {r.value > 0 ? "+" : ""}
                    {num(r.value)}
                  </b>
                </div>
              ))}
              <div className="next-round">
                {previewView.next.finished ? (
                  <>本场结束 · {previewView.next.result}</>
                ) : (
                  <>
                    {previewView.next.extension
                      ? `${previewView.next.extension} · `
                      : "记分后 · "}
                    {roundLabel(previewView.next.hand, room.rules.players)} ·{" "}
                    <b>{previewView.next.honba} 本场</b>
                    <br />
                    {previewView.next.dealerName} · {previewView.next.label}
                  </>
                )}
              </div>
            </>
          ) : (
            previewError
          )}
        </div>

        <div className="record-sticky">
          <div
            id="record-sticky-summary"
            className={`record-sticky-summary${previewView ? "" : " is-error"}`}
          >
            {previewView ? (
              <>
                <strong>
                  {topRow && topRow.value
                    ? `${topRow.name} ${signed(topRow.value)}`
                    : "本局无点数变动"}
                </strong>
                <span>{stickyNextText} · 上滑可核对明细</span>
              </>
            ) : (
              <>
                <strong>{previewError}</strong>
                <span>完成后即可提交</span>
              </>
            )}
          </div>
          <button
            className="primary"
            type="submit"
            data-submit=""
            disabled={!previewView || busy || stale}
          >
            确认记分
          </button>
        </div>
      </form>
    </>
  );
}
