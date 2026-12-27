import { useMemo, useState } from "react";
import {
  computeReversalConditions,
  type ReversalRequirement,
} from "../../reversal.js";
import { signed } from "../../score-history.js";
import type { Room } from "../types";
import { RiichiStickSvg, WindTile } from "./Visuals";

interface ReversalModalProps {
  room: Room;
  initialSeat: number;
}

function formatReqSub(
  req: ReversalRequirement | null,
  mode: "side" | "direct" | "tsumo",
  isDealer: boolean,
): string {
  if (!req) return "单局难反超";
  if (mode === "tsumo") {
    if (isDealer) return `${(req.child ?? 0).toLocaleString()} ALL`;
    return `${(req.child ?? 0).toLocaleString()} / ${(req.parent ?? 0).toLocaleString()}`;
  }
  return `${req.points.toLocaleString()} 点`;
}

export function ReversalModal({ room, initialSeat }: ReversalModalProps) {
  const n = room.rules.players;
  const safeInitial =
    initialSeat >= 0 && initialSeat < n ? initialSeat : room.mySeat;
  const [viewerSeat, setViewerSeat] = useState<number>(safeInitial);

  const result = useMemo(
    () => computeReversalConditions(room, viewerSeat),
    [room, viewerSeat],
  );

  const seatName = (s: number) => room.members[s]?.name ?? `座位 ${s + 1}`;
  const windOf = (s: number) => "東南西北"[(s - room.dealer + n) % n];

  const rankBySeat = useMemo(() => {
    const sorted = room.scores
      .map((score, seat) => ({ seat, score }))
      .sort((a, b) => b.score - a.score || a.seat - b.seat);
    return new Map(sorted.map((r, i) => [r.seat, i + 1]));
  }, [room.scores]);

  const viewerDelta = result.viewerScore - room.rules.start;

  return (
    <div className="reversal-modal" id="reversal-panel">
      <div className="choice-row reversal-seats" role="group" aria-label="选择视角玩家">
        {room.members.map((_, seat) => {
          const selected = seat === viewerSeat;
          return (
            <button
              key={seat}
              type="button"
              data-reversal-seat={seat}
              className={selected ? "selected" : undefined}
              aria-pressed={selected}
              onClick={() => setViewerSeat(seat)}
            >
              <WindTile wind={windOf(seat)} />
              <span className="reversal-seat-label">{seatName(seat)}</span>
              <small>{rankBySeat.get(seat)}位</small>
            </button>
          );
        })}
      </div>

      <div className="reversal-summary">
        <div>
          <span className="reversal-rank-pill">第 {result.viewerRank} 位</span>
          <strong>{result.viewerScore.toLocaleString()}</strong>
          <small className={viewerDelta >= 0 ? "positive" : "negative"}>
            {signed(viewerDelta)}
          </small>
        </div>
        <div className="reversal-context muted">
          <span>{result.isDealer ? "当前庄家" : "当前闲家"}</span>
          <span>·</span>
          <span>{result.honba} 本场</span>
          <span>·</span>
          <span className="stick-inline">
            <RiichiStickSvg /> 供托 {result.pot} 根
          </span>
        </div>
      </div>

      {result.targetGoal && (
        <div className="reversal-goal">
          <div className="reversal-goal-head">
            <b>达标线 {result.targetGoal.target.toLocaleString()}</b>
            <span>还差 {result.targetGoal.deficit.toLocaleString()} 点</span>
          </div>
          <div className="reversal-goal-reqs">
            <span>
              荣和：
              <b>{result.targetGoal.ron ? result.targetGoal.ron.label : "单局难达标"}</b>
            </span>
            <span>
              自摸：
              <b>{result.targetGoal.tsumo ? result.targetGoal.tsumo.label : "单局难达标"}</b>
            </span>
          </div>
        </div>
      )}

      {result.targets.length === 0 ? (
        <div className="reversal-leading">
          <strong>当前暂居一位</strong>
          <p className="muted">
            领先二位 {result.leadOverSecond.toLocaleString()} 点，点击上方其他玩家可查看对手反超你的条件。
          </p>
        </div>
      ) : (
        <div className="reversal-list">
          {result.targets.map((opp) => (
            <article key={opp.seat} className="reversal-card">
              <div className="reversal-card-head">
                <div className="reversal-opp">
                  <span className="reversal-opp-rank">{opp.rank}位</span>
                  <WindTile wind={windOf(opp.seat)} />
                  <b>{opp.name}</b>
                  {opp.seat === room.dealer && <span className="badge">庄</span>}
                </div>
                <div className="reversal-gap">
                  <strong className="negative">
                    -{opp.gap.toLocaleString()}
                  </strong>
                  <small>{opp.winsTie ? "平点即反超" : "须超过"}</small>
                </div>
              </div>

              <div className="reversal-routes">
                <div className="reversal-route">
                  <span className="reversal-route-label">旁家荣和</span>
                  <strong className={opp.sideRon ? "" : "muted"}>
                    {opp.sideRon ? opp.sideRon.label : "—"}
                  </strong>
                  <small>{formatReqSub(opp.sideRon, "side", result.isDealer)}</small>
                </div>
                <div className="reversal-route">
                  <span className="reversal-route-label">直击</span>
                  <strong className={opp.directRon ? "" : "muted"}>
                    {opp.directRon ? opp.directRon.label : "—"}
                  </strong>
                  <small>{formatReqSub(opp.directRon, "direct", result.isDealer)}</small>
                </div>
                <div className="reversal-route">
                  <span className="reversal-route-label">自摸</span>
                  <strong className={opp.tsumo ? "" : "muted"}>
                    {opp.tsumo ? opp.tsumo.label : "—"}
                  </strong>
                  <small>{formatReqSub(opp.tsumo, "tsumo", result.isDealer)}</small>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
