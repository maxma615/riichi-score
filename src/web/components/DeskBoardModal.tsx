import { useEffect, useState } from "react";
import { Compass, Minimize2, Moon, Plus, Sun } from "lucide-react";
import { matchInfo, roundStatus } from "../../settlement-view.js";
import { roundLabel, type Room } from "../types";
import { RiichiStickSvg, WindTile } from "./Visuals";

interface DeskBoardModalProps {
  open: boolean;
  room: Room;
  modalOpen: boolean;
  onClose: () => void;
  onOpenRecord: () => void;
  onOpenReversal: (seat: number) => void;
}

export function DeskBoardModal({
  open,
  room,
  modalOpen,
  onClose,
  onOpenRecord,
  onOpenReversal,
}: DeskBoardModalProps) {
  const [darkBoard, setDarkBoard] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !modalOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, modalOpen, onClose]);

  if (!open) return null;

  const n = room.rules.players;
  const status = roundStatus(room);
  const match = matchInfo(room);
  const settingUp = !room.finished && !room.history.length;
  const missing = room.members.filter((m) => !m).length;
  const canRecord = missing === 0 && room.dealerSelected !== false;
  const seatName = (s: number) => room.members[s]?.name ?? `座位 ${s + 1}`;

  const ranking = room.scores
    .map((score, seat) => ({ seat, score }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);
  const rankBySeat = new Map(ranking.map((r, i) => [r.seat, i + 1]));
  const leaderScore = ranking[0]?.score ?? room.rules.start;
  const maxScore = Math.max(1, ...room.scores.map((s) => Math.max(0, s)));

  const compactRule = match.target
    ? `${match.target.toLocaleString()} ${room.rules.rounds === 1 ? "南" : "西"}入 · 击飞`
    : room.rules.rounds === 1
      ? "东风场"
      : room.rules.rounds === 2
        ? "半庄"
        : "自由场";

  return (
    <div
      id="desk-board"
      className={`desk-board${darkBoard ? " is-broadcast-dark" : ""}`}
      role="region"
      aria-label="桌边大屏计分板"
    >
      <div className="desk-bar">
        <div className="desk-meta">
          <div className="desk-round-group">
            <strong className="desk-round">
              {roundLabel(room.hand, n)}
            </strong>
            <span className="desk-pill">{room.honba} 本场</span>
            <span className="desk-pill desk-pot">
              <RiichiStickSvg />
              <span>供托 {room.pot} 根</span>
            </span>
          </div>
          <span className="desk-rule">
            {compactRule} · {status.label}
          </span>
        </div>

        <div className="desk-actions">
          <button
            type="button"
            className="primary desk-btn"
            disabled={!canRecord}
            onClick={onOpenRecord}
          >
            <Plus className="vis-ico" strokeWidth={1.7} aria-hidden="true" />
            <span>记一局</span>
          </button>
          {!settingUp && (
            <button
              type="button"
              className="desk-btn"
              onClick={() => onOpenReversal(room.mySeat)}
            >
              <Compass className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
              <span>逆转条件</span>
            </button>
          )}
          <button
            type="button"
            className="desk-btn"
            aria-pressed={darkBoard}
            onClick={() => setDarkBoard((v) => !v)}
          >
            {darkBoard ? (
              <Sun className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <Moon className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            )}
            <span>深色大屏</span>
          </button>
          <button
            type="button"
            id="close-desk-board"
            className="desk-btn"
            onClick={onClose}
          >
            <Minimize2 className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>退出大屏</span>
          </button>
        </div>
      </div>

      <div className={`desk-grid desk-grid-${n}`}>
        {room.scores.map((score, seat) => {
          const rank = rankBySeat.get(seat) ?? seat + 1;
          const isDealer =
            room.dealerSelected !== false && room.dealer === seat;
          const wind = "東南西北"[(seat - room.dealer + n) % n];
          const delta = score - room.rules.start;
          const gapFromFirst = score - leaderScore;
          const pct = Math.max(
            4,
            Math.min(100, Math.round((Math.max(0, score) / maxScore) * 100)),
          );
          const interactive = !settingUp;

          return (
            <div
              key={seat}
              className={`desk-seat${isDealer ? " is-dealer" : ""}${rank === 1 && !settingUp ? " is-first" : ""}`}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              onClick={interactive ? () => onOpenReversal(seat) : undefined}
              onKeyDown={
                interactive
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onOpenReversal(seat);
                      }
                    }
                  : undefined
              }
            >
              <div className="desk-seat-head">
                <span
                  className={`desk-rank desk-rank-${rank}`}
                  aria-label={`第${rank}位`}
                >
                  {rank}位
                </span>
                {room.dealerSelected !== false && <WindTile wind={wind} />}
                <span className="desk-seat-name">{seatName(seat)}</span>
                {isDealer && <span className="badge">庄</span>}
                {seat === room.mySeat && <span className="self-sign">你</span>}
              </div>

              <div className="desk-score-value">{score.toLocaleString()}</div>

              <div className="desk-seat-sub">
                <span
                  className={
                    delta > 0 ? "positive" : delta < 0 ? "negative" : "muted"
                  }
                >
                  {delta > 0 ? "+" : ""}
                  {delta.toLocaleString()}
                </span>
                <span className="desk-gap">
                  {rank === 1
                    ? "首位"
                    : `距1位 ${gapFromFirst.toLocaleString()}`}
                </span>
              </div>

              <span className="desk-bar-track" aria-hidden="true">
                <i
                  className={delta >= 0 ? "is-pos" : "is-neg"}
                  style={{ width: `${pct}%` }}
                />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
