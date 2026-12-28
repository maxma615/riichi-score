import { useEffect, useMemo, useState } from "react";
import { Compass, Flag, Maximize2, Plus, QrCode, Receipt, Trash2 } from "lucide-react";
import {
  handRows,
  localStamp,
  scorePath,
  signed,
} from "../../score-history.js";
import { matchInfo, roundStatus } from "../../settlement-view.js";
import { roundLabel, toneClass, type Room } from "../types";
import { TrendChart, type TrendPoint } from "../components/TrendChart";
import { RiichiStickSvg, WindTile } from "../components/Visuals";

interface TableViewProps {
  room: Room;
  followRoom: boolean;
  busy: boolean;
  revealHandIndex: number | null;
  onClearRevealHand: () => void;
  onBackHistory: () => void;
  onBackHome: () => void;
  onOpenShare: () => void;
  onOpenAddPlayer: (seat: number) => void;
  onRemovePlayer: (seat: number, name: string) => void;
  onSetLength: (rounds: number) => void;
  onOpenSeatOrder: () => void;
  onOpenDealer: () => void;
  onOpenRecord: () => void;
  onOpenDeskBoard: () => void;
  onOpenReversal: (seat: number) => void;
  onOpenFinish: () => void;
  onOpenUndo: () => void;
  onOpenDelete: () => void;
  onRematch: () => void;
  onOpenNightSettle: () => void;
}

export function TableView({
  room,
  followRoom,
  busy,
  revealHandIndex,
  onClearRevealHand,
  onBackHistory,
  onBackHome,
  onOpenShare,
  onOpenAddPlayer,
  onRemovePlayer,
  onSetLength,
  onOpenSeatOrder,
  onOpenDealer,
  onOpenRecord,
  onOpenDeskBoard,
  onOpenReversal,
  onOpenFinish,
  onOpenUndo,
  onOpenDelete,
  onRematch,
  onOpenNightSettle,
}: TableViewProps) {
  const hands = useMemo(() => handRows(room), [room]);
  const path = useMemo(() => scorePath(hands), [hands]);
  const [plotIndex, setPlotIndex] = useState(
    Math.max(0, path.values.length - 1),
  );

  useEffect(() => {
    setPlotIndex(Math.max(0, path.values.length - 1));
  }, [room.id, path.values.length]);

  const revealHand = (index: number) => {
    const details = document.getElementById(
      `hand-${index}`,
    ) as HTMLDetailsElement | null;
    if (!details) return;
    details.open = true;
    details.querySelector("summary")?.focus({ preventScroll: true });
    details.scrollIntoView({ block: "center" });
  };

  useEffect(() => {
    if (revealHandIndex === null) return;
    const details = document.getElementById(
      `hand-${revealHandIndex}`,
    ) as HTMLDetailsElement | null;
    if (details) {
      details.open = true;
      details.querySelector("summary")?.focus({ preventScroll: true });
      details.scrollIntoView({ block: "center" });
    }
    onClearRevealHand();
  }, [revealHandIndex, room.id, onClearRevealHand]);

  const flagged = hands.filter((h) => h.warning);
  const n = room.rules.players;
  const status = roundStatus(room);
  const match = matchInfo(room);
  const settingUp = !room.finished && !room.history.length;
  const missing = room.members.filter((m) => !m).length;
  const preparing = settingUp && (missing > 0 || room.dealerSelected === false);
  const seatName = (s: number) => room.members[s]?.name ?? `座位 ${s + 1}`;
  const ranking = room.members
    .map((m, seat) => ({
      name: m?.name || "空位",
      score: room.scores[seat],
      net: room.scores[seat] - room.rules.start,
      seat,
    }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);

  const circleData = useMemo(() => {
    const grouped = new Map<number, number[]>();
    for (const h of room.history) {
      if (h.kind === "finish") continue;
      const index = Math.floor(h.hand / room.rules.players);
      if (!grouped.has(index)) {
        grouped.set(index, Array(room.rules.players).fill(0));
      }
      const arr = grouped.get(index)!;
      h.delta.forEach((d, s) => {
        arr[s] += d;
      });
    }
    return [...grouped.entries()];
  }, [room.history, room.rules.players]);

  const maxScore = Math.max(1, ...room.scores.map((x) => Math.max(0, x)));

  const trendPoints: TrendPoint[] = useMemo(
    () =>
      path.values.map((v) => ({
        x: v.x,
        y: v.y,
        delta: v.delta,
        inspectLabel: v.label + (v.outcome ? ` · ${v.outcome}` : ""),
        inspectValue: `${v.change}（累计 ${v.text}）`,
        handIndex: v.index,
        hitLabel: `第${v.index + 1}局 ${v.label} 累计${v.text}点`,
      })),
    [path.values],
  );

  const lastTimestamp =
    room.history[room.history.length - 1]?.createdAt ?? room.createdAt ?? null;

  return (
    <>
      {!followRoom && (
        <button
          type="button"
          className="text-button"
          id="back-history"
          onClick={onBackHistory}
        >
          <span>‹ 返回战绩</span>
          <small>
            {localStamp(lastTimestamp).slice(0, 10)}　我的净点{" "}
            {signed(room.scores[room.mySeat] - room.rules.start)}
          </small>
        </button>
      )}

      <div
        className={`card scoreboard ${room.finished ? "finished-summary" : ""}`}
      >
        <div className="row">
          <div>
            <p className="eyebrow">
              {localStamp(lastTimestamp)}
              {" · "}
              {n === 4 ? "四人日麻" : "三人日麻 · 自摸损"} ·{" "}
              {room.rules.rounds === 1
                ? "东风场"
                : room.rules.rounds === 2
                  ? "半庄"
                  : "自由场"}
            </p>
            <h2>
              {room.finished
                ? "牌局已结束 · 本场结算"
                : roundLabel(room.hand, n)}
            </h2>
          </div>
          <div className="actions">
            <button type="button" id="back-home" onClick={onBackHome}>
              回到主页
            </button>
            {!room.finished && (
              <button
                type="button"
                id="open-desk-board"
                onClick={onOpenDeskBoard}
              >
                <Maximize2 className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>桌边大屏</span>
              </button>
            )}
            {!room.finished && !settingUp && (
              <button
                type="button"
                id="open-reversal"
                onClick={() => onOpenReversal(room.mySeat)}
              >
                <Compass className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>逆转条件</span>
              </button>
            )}
            {!room.finished && (
              <button type="button" id="share" onClick={onOpenShare}>
                <QrCode className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>扫码入桌</span>
              </button>
            )}
          </div>
        </div>

        {room.finished ? (
          <>
            {match.result && (
              <div className="next-round match-end">{match.result}</div>
            )}
            <div className="final-ranking">
              {ranking.map((r, i) => (
                <div key={r.seat} className="ranking-row">
                  <span className="rank-number">{i + 1}</span>
                  <b>
                    {r.name}
                    {r.seat === room.mySeat && <span className="badge">你</span>}
                  </b>
                  <span>
                    {r.score.toLocaleString()}
                    <small>总点数</small>
                  </span>
                  <strong className={r.net >= 0 ? "positive" : "negative"}>
                    {r.net > 0 ? "+" : ""}
                    {r.net.toLocaleString()}
                    <small>净点数</small>
                  </strong>
                </div>
              ))}
            </div>
            <div className="finished-actions">
              <button
                type="button"
                id="rematch"
                className="primary rematch-button"
                data-submit=""
                disabled={busy}
                onClick={onRematch}
              >
                {room.nextRoomId ? "进入下一场牌桌" : "原班人马再开一场"}
              </button>
              <button
                type="button"
                id="table-night-settle"
                className="settle-shortcut-btn"
                onClick={onOpenNightSettle}
              >
                <Receipt className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>今晚合算</span>
              </button>
            </div>
            {room.pot > 0 && <p>未领取供托 {room.pot} 根</p>}
          </>
        ) : (
          <>
            {preparing ? (
              <div className="round-status setup-progress" role="status">
                <strong>
                  {n - missing}
                  <small> / {n} 人</small>
                </strong>
                <div>
                  <b>{missing ? `还差 ${missing} 人` : "请选择起庄玩家"}</b>
                  <span>
                    {missing
                      ? "扫码入桌，或点空位填写玩家"
                      : "按出牌顺序排好座位，庄家坐东"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="round-status">
                <strong>
                  {room.honba}
                  <small> 本场</small>
                </strong>
                <div>
                  <b>{status.label}</b>
                  <span>
                    {room.dealerSelected === false
                      ? "待选择起庄玩家"
                      : `庄家 · ${status.dealerName}`}
                  </span>
                </div>
              </div>
            )}
            <p className="muted stick-row">
              <RiichiStickSvg />
              <span>
                供托 {room.pot} 根 ·{" "}
                {room.rules.kiriage ? "切上满贯" : "不切上满贯"} ·{" "}
                {room.rules.kazoe ? "累计役满" : "13番起三倍满"}
              </span>
            </p>
            {match.rule && (
              <p className={`match-rule${match.inExtra ? " extra" : ""}`}>
                {match.rule}
              </p>
            )}
            <div className="score-grid">
              {room.scores.map((score, seat) => {
                const pct = Math.max(
                  4,
                  Math.min(100, Math.round((Math.max(0, score) / maxScore) * 100)),
                );
                const isLead =
                  !settingUp &&
                  score === maxScore &&
                  room.scores.some((x) => x !== score);
                const isDealer =
                  room.dealerSelected !== false && room.dealer === seat;
                const wind = "東南西北"[(seat - room.dealer + n) % n];
                const clickableSeat = !settingUp;
                return (
                  <div
                    key={seat}
                    className={`seat ${isDealer ? "dealer" : ""}${isLead ? " leading" : ""}${clickableSeat ? " seat-clickable" : ""}`}
                    role={clickableSeat ? "button" : undefined}
                    tabIndex={clickableSeat ? 0 : undefined}
                    title={clickableSeat ? "查看逆转条件" : undefined}
                    onClick={
                      clickableSeat ? () => onOpenReversal(seat) : undefined
                    }
                    onKeyDown={
                      clickableSeat
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onOpenReversal(seat);
                            }
                          }
                        : undefined
                    }
                  >
                    <p>
                      {room.dealerSelected !== false && <WindTile wind={wind} />}
                      {seatName(seat)}
                      {isDealer && <span className="badge">庄</span>}
                      {seat === room.mySeat && (
                        <span className="self-sign">你</span>
                      )}
                    </p>
                    <strong>{score.toLocaleString()}</strong>
                    <span
                      hidden={settingUp}
                      className={`seat-delta ${score >= room.rules.start ? "positive" : "negative"}`}
                    >
                      {score >= room.rules.start ? "+" : ""}
                      {(score - room.rules.start).toLocaleString()}
                    </span>
                    {settingUp ? (
                      !room.members[seat] ? (
                        <button
                          type="button"
                          data-add={seat}
                          onClick={() => onOpenAddPlayer(seat)}
                        >
                          填写玩家
                        </button>
                      ) : seat !== room.mySeat ? (
                        <button
                          type="button"
                          className="quiet-button"
                          data-remove={seat}
                          onClick={() =>
                            onRemovePlayer(seat, room.members[seat]!.name)
                          }
                        >
                          更换玩家
                        </button>
                      ) : null
                    ) : (
                      <span className="seat-bar" aria-hidden="true">
                        <i
                          className={
                            score >= room.rules.start ? "is-pos" : "is-neg"
                          }
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {settingUp && (
              <div className="pre-game">
                <div className="choice-row">
                  {(
                    [
                      [1, "东风场"],
                      [2, "半庄 · 东南场"],
                    ] as const
                  ).map(([len, label]) => (
                    <button
                      key={len}
                      type="button"
                      data-length={len}
                      aria-pressed={room.rules.rounds === len}
                      className={room.rules.rounds === len ? "selected" : undefined}
                      onClick={() => {
                        if (len !== room.rules.rounds) onSetLength(len);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="actions">
                  <button
                    type="button"
                    id="sort-seats"
                    onClick={onOpenSeatOrder}
                  >
                    调整座位
                  </button>
                  <button
                    type="button"
                    id="pick-dealer"
                    disabled={missing > 0}
                    className={!missing && preparing ? "primary" : undefined}
                    onClick={onOpenDealer}
                  >
                    {room.dealerSelected === false
                      ? "选择起庄玩家"
                      : "更改起庄玩家"}
                  </button>
                </div>
              </div>
            )}
            <div className="actions">
              <button
                type="button"
                id="record"
                className={preparing ? undefined : "primary"}
                disabled={missing > 0 || room.dealerSelected === false}
                onClick={onOpenRecord}
              >
                <Plus className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>记一局</span>
              </button>
              <button type="button" id="finish" onClick={onOpenFinish}>
                <Flag className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>结束牌局</span>
              </button>
            </div>
          </>
        )}
      </div>

      <div className="card circles">
        {hands.length > 1 && (
          <>
            <div className="between">
              <h2>我的净点走势</h2>
              <small>滑动或点击查看该局</small>
            </div>
            <div className="room-plot-wrap" id="room-plot">
              <TrendChart
                gradientId="room-wash"
                ariaLabel="本桌净点走势"
                points={trendPoints}
                zero={path.zero}
                peak={path.peak}
                low={path.low}
                selectedIndex={plotIndex}
                onSelectIndex={(idx) => setPlotIndex(idx)}
                onInspect={(idx) => {
                  const pt = path.values[idx];
                  if (pt) revealHand(pt.index);
                }}
                inspectId="room-inspect"
                showHits
                hoverMove
              />
            </div>
            <div className="between range">
              <small>累计最低 {path.low}</small>
              <small>累计最高 {path.peak}</small>
            </div>
          </>
        )}
        <details className="round-sums" open={followRoom || undefined}>
          <summary>每圈收支</summary>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>圈</th>
                  {room.members.map((_, seat) => (
                    <th key={seat}>{seatName(seat)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {circleData.length ? (
                  circleData.map(([i, d]) => (
                    <tr key={i}>
                      <th>
                        {["东", "南", "西", "北"][i % 4]}圈
                        {i >= 4 ? ` · 第${Math.floor(i / 4) + 1}场` : ""}
                      </th>
                      {d.map((x, s) => (
                        <td
                          key={s}
                          className={x >= 0 ? "positive" : "negative"}
                        >
                          {x > 0 ? "+" : ""}
                          {x.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td>尚无记录</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <div className="card ledger">
        {flagged.map((h) => (
          <button
            key={h.index}
            type="button"
            className="warning review-jump"
            data-review-hand={h.index}
            onClick={() => revealHand(h.index)}
          >
            待核对 · {h.label} {h.honba} 本场 · 立直与听牌不一致 ›
          </button>
        ))}
        <div className="between">
          <h2>逐局记录</h2>
          <small>
            {hands.filter((h) => !h.penalty).length} 局
            {hands.some((h) => h.penalty) ? " · 含罚付" : ""} · 我的净点
          </small>
        </div>
        {hands.length ? (
          hands.map((h) => (
            <details key={h.index} className="hand" id={`hand-${h.index}`}>
              <summary>
                <span>
                  {h.label}
                  <small> {h.honba} 本场</small>
                </span>
                <span>
                  {h.outcome}
                  {h.warning && (
                    <>
                      {" "}
                      <b className="negative">!</b>
                    </>
                  )}
                  <small>{h.note}</small>
                </span>
                <strong className={toneClass(h.mine.value)}>
                  {h.mine.text}
                  <small>累计 {h.running}</small>
                </strong>
              </summary>
              <div className="hand-detail">
                <small>
                  {h.time}　庄家 · {h.dealerName}
                </small>
                {h.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                {h.warning && <p className="negative">{h.warning}</p>}
                {h.changes.map((c, i) => (
                  <div key={i} className="line">
                    <span>{c.name}</span>
                    <b className={toneClass(c.value)}>{c.text}</b>
                  </div>
                ))}
              </div>
            </details>
          ))
        ) : (
          <p className="muted">记下第一局后，这里会显示每家的收支。</p>
        )}
      </div>

      <div className="card room-management">
        <h2>牌局管理</h2>
        <div className="actions">
          {room.history.length > 0 && (
            <button type="button" id="undo" onClick={onOpenUndo}>
              撤回最近记录
            </button>
          )}
          <button
            type="button"
            id="delete-room"
            className="delete-button"
            onClick={onOpenDelete}
          >
            <Trash2 strokeWidth={1.6} aria-hidden="true" />
            删除牌局
          </button>
        </div>
      </div>
    </>
  );
}
