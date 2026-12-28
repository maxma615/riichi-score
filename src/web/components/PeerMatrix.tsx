import { Filter, Grid3X3, X } from "lucide-react";
import { signed } from "../../score-history.js";
import type {
  PeerMatrixResult,
  PeerProfileResult,
} from "../../stats-analytics.js";
import { toneClass } from "../types";

interface PeerMatrixProps {
  matrix: PeerMatrixResult;
  selectedPeer: string;
  profile: PeerProfileResult | null;
  onSelectPeer: (peerName: string) => void;
  onFilterPeer: (peerName: string) => void;
}

function compactNet(n: number): string {
  if (n === 0) return "0";
  const sign = n > 0 ? "+" : "-";
  const abs = Math.abs(n);
  if (abs >= 10000) {
    return `${sign}${(abs / 1000).toFixed(0)}k`;
  }
  if (abs >= 1000) {
    const k = (abs / 1000).toFixed(1).replace(/\.0$/, "");
    return `${sign}${k}k`;
  }
  return `${sign}${abs}`;
}

function cellLevel(directNet: number, maxAbs: number): number {
  if (!directNet || !maxAbs) return 0;
  const ratio = Math.abs(directNet) / maxAbs;
  const mag = ratio >= 0.66 ? 3 : ratio >= 0.3 ? 2 : 1;
  return directNet > 0 ? mag : -mag;
}

function DualTrendSvg({ profile }: { profile: PeerProfileResult }) {
  const pts = profile.sharedTrend;
  if (!pts.length) return null;

  const allVals = [0];
  for (const p of pts) {
    allVals.push(p.myCum, p.peerCum);
  }
  const peak = Math.max(...allVals);
  const low = Math.min(...allVals);
  const span = Math.max(1000, peak - low);
  const W = 300;
  const H = 104;
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xAt = (i: number) =>
    pts.length === 1
      ? padL + plotW * 0.5
      : padL + ((i + 1) / pts.length) * plotW;
  const yAt = (v: number) => padT + ((peak - v) / span) * plotH;
  const zeroY = yAt(0);

  const myPath = `M${padL} ${zeroY.toFixed(1)}${pts
    .map((p, i) => ` L${xAt(i).toFixed(1)} ${yAt(p.myCum).toFixed(1)}`)
    .join("")}`;
  const peerPath = `M${padL} ${zeroY.toFixed(1)}${pts
    .map((p, i) => ` L${xAt(i).toFixed(1)} ${yAt(p.peerCum).toFixed(1)}`)
    .join("")}`;

  const lastMyX = xAt(pts.length - 1);
  const lastMyY = yAt(pts[pts.length - 1].myCum);
  const lastPeerY = yAt(pts[pts.length - 1].peerCum);
  const startLabel = pts[0]?.label || "";
  const endLabel = pts[pts.length - 1]?.label || "";

  return (
    <div className="dual-trend-wrap">
      <div className="dual-trend-head">
        <small>同桌累计净点走势（{pts.length} 场）</small>
        <div className="dual-trend-legend">
          <span>
            <i className="dt-swatch is-self" />
            我{" "}
            <b className={toneClass(profile.myTotalNet)}>
              {signed(profile.myTotalNet)}
            </b>
          </span>
          <span>
            <i className="dt-swatch is-peer" />
            {profile.peerName}{" "}
            <b className={toneClass(profile.peerTotalNet)}>
              {signed(profile.peerTotalNet)}
            </b>
          </span>
        </div>
      </div>
      <svg
        className="dual-trend-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`我与${profile.peerName}同桌累计净点双折线对比`}
      >
        <line
          x1={padL}
          y1={padT}
          x2={W - padR}
          y2={padT}
          className="dt-grid"
        />
        <line
          x1={padL}
          y1={zeroY.toFixed(1)}
          x2={W - padR}
          y2={zeroY.toFixed(1)}
          className="dt-zero"
        />
        <line
          x1={padL}
          y1={H - padB}
          x2={W - padR}
          y2={H - padB}
          className="dt-grid"
        />
        <text
          x={padL - 5}
          y={padT + 3}
          textAnchor="end"
          stroke="none"
          className="dt-axis"
        >
          {compactNet(peak)}
        </text>
        <text
          x={padL - 5}
          y={H - padB + 3}
          textAnchor="end"
          stroke="none"
          className="dt-axis"
        >
          {compactNet(low)}
        </text>
        <path d={peerPath} className="dt-line-peer" />
        <path d={myPath} className="dt-line-self" />
        <circle
          cx={lastMyX.toFixed(1)}
          cy={lastPeerY.toFixed(1)}
          r="2.8"
          className="dt-dot-peer"
        />
        <circle
          cx={lastMyX.toFixed(1)}
          cy={lastMyY.toFixed(1)}
          r="3.2"
          className="dt-dot-self"
        />
        {startLabel && (
          <text
            x={padL}
            y={H - 4}
            textAnchor="start"
            stroke="none"
            className="dt-axis"
          >
            {startLabel}
          </text>
        )}
        {endLabel && pts.length > 1 && (
          <text
            x={W - padR}
            y={H - 4}
            textAnchor="end"
            stroke="none"
            className="dt-axis"
          >
            {endLabel}
          </text>
        )}
      </svg>
    </div>
  );
}

export function PeerMatrix({
  matrix,
  selectedPeer,
  profile,
  onSelectPeer,
  onFilterPeer,
}: PeerMatrixProps) {
  const players = matrix.players;
  if (players.length < 2) return null;

  const wonPts = profile?.directRonWon.points || 0;
  const lostPts = profile?.directRonLost.points || 0;
  const totalDirectAbs = wonPts + lostPts;
  const wonPct = totalDirectAbs
    ? Math.round((wonPts / totalDirectAbs) * 100)
    : 50;

  return (
    <div className="peer-matrix-section" data-peer-matrix="">
      <div className="peer-matrix-head">
        <h3>
          <Grid3X3 className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
          <span>全员直接荣和矩阵</span>
        </h3>
        <small>行家对列家净点 · 点击牌友看档案</small>
      </div>

      <div className="peer-matrix-scroll">
        <table className="peer-matrix-table">
          <thead>
            <tr>
              <th scope="col" className="pm-corner">
                行 \ 列
              </th>
              {players.map((p, idx) => (
                <th key={p} scope="col" title={p}>
                  {idx === 0 ? (
                    <span className="pm-col-self">{p}</span>
                  ) : (
                    <button
                      type="button"
                      className={`pm-hdr-btn${selectedPeer === p ? " is-selected" : ""}`}
                      data-matrix-peer={p}
                      aria-pressed={selectedPeer === p}
                      onClick={() =>
                        onSelectPeer(selectedPeer === p ? "" : p)
                      }
                    >
                      {p}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row, rIdx) => {
              const rowPlayer = players[rIdx];
              const isSelfRow = rIdx === 0;
              const isSelectedRow = selectedPeer === rowPlayer;
              return (
                <tr
                  key={rowPlayer}
                  className={isSelectedRow ? "pm-row-selected" : undefined}
                >
                  <th scope="row" title={rowPlayer}>
                    {isSelfRow ? (
                      <span className="pm-row-self">{rowPlayer}</span>
                    ) : (
                      <button
                        type="button"
                        className={`pm-hdr-btn${isSelectedRow ? " is-selected" : ""}`}
                        data-matrix-row={rowPlayer}
                        aria-pressed={isSelectedRow}
                        onClick={() =>
                          onSelectPeer(isSelectedRow ? "" : rowPlayer)
                        }
                      >
                        {rowPlayer}
                      </button>
                    )}
                  </th>
                  {row.map((cell) => {
                    if (cell.self) {
                      return (
                        <td key={cell.colPlayer} className="pm-cell pm-diag">
                          —
                        </td>
                      );
                    }
                    const lv = cellLevel(cell.directNet, matrix.maxAbsDirect);
                    const lvClass =
                      lv > 0
                        ? `pm-pos-${lv}`
                        : lv < 0
                          ? `pm-neg-${Math.abs(lv)}`
                          : "pm-flat";
                    const hasRon = cell.ronWins > 0 || cell.ronLosses > 0;
                    const text = hasRon
                      ? compactNet(cell.directNet)
                      : cell.sharedGames > 0
                        ? "0"
                        : "·";
                    const title = `${cell.rowPlayer} 对 ${cell.colPlayer}：荣和 ${cell.ronWins} 次 / 放铳 ${cell.ronLosses} 次 · 直接净点 ${signed(cell.directNet)} · 同桌 ${cell.sharedGames} 场`;
                    const targetPeer =
                      cell.rowPlayer !== matrix.myName
                        ? cell.rowPlayer
                        : cell.colPlayer !== matrix.myName
                          ? cell.colPlayer
                          : "";

                    return (
                      <td
                        key={cell.colPlayer}
                        className={`pm-cell ${lvClass}`}
                        title={title}
                      >
                        {targetPeer ? (
                          <button
                            type="button"
                            className="pm-cell-btn"
                            onClick={() => onSelectPeer(targetPeer)}
                            aria-label={title}
                          >
                            {text}
                          </button>
                        ) : (
                          <span>{text}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {profile && profile.sharedGames > 0 && (
        <div
          className="peer-profile-card"
          data-peer-profile={profile.peerName}
        >
          <div className="peer-profile-head">
            <div>
              <small>双人交锋档案</small>
              <h4>
                我 <span className="pp-vs">vs</span> {profile.peerName}
              </h4>
            </div>
            <div className="peer-profile-actions">
              <button
                type="button"
                className="pp-filter-btn"
                data-filter-peer-tables={profile.peerName}
                onClick={() => onFilterPeer(profile.peerName)}
              >
                <Filter className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>只看与TA同桌的牌局</span>
              </button>
              <button
                type="button"
                className="pp-close-btn"
                aria-label="关闭双人交锋档案"
                onClick={() => onSelectPeer("")}
              >
                <X className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="peer-profile-kpis">
            <div>
              <small>同桌样本</small>
              <b>{profile.sharedGames} 场</b>
              <small>{profile.sharedHands} 局</small>
            </div>
            <div>
              <small>顺位胜负</small>
              <b>
                {profile.myRankAhead} : {profile.peerRankAhead}
              </b>
              <small>
                均顺 {profile.myAvgRank} / {profile.peerAvgRank}
              </small>
            </div>
            <div>
              <small>直接荣和净点</small>
              <b className={toneClass(profile.directNet)}>
                {signed(profile.directNet)}
              </b>
              <small>
                荣 {profile.directRonWon.count} · 铳 {profile.directRonLost.count}
              </small>
            </div>
          </div>

          <div className="peer-direct-compare">
            <div className="pdc-labels">
              <span>
                我荣和TA <b>{profile.directRonWon.count}次</b>{" "}
                <span className="positive">
                  +{profile.directRonWon.points.toLocaleString()}
                </span>
              </span>
              <span>
                我放铳TA <b>{profile.directRonLost.count}次</b>{" "}
                <span className="negative">
                  -{profile.directRonLost.points.toLocaleString()}
                </span>
              </span>
            </div>
            <div className="pdc-bar" aria-hidden="true">
              <span
                className="pdc-fill-pos"
                style={{ width: `${totalDirectAbs ? wonPct : 50}%` }}
              />
              <span
                className="pdc-fill-neg"
                style={{ width: `${totalDirectAbs ? 100 - wonPct : 50}%` }}
              />
            </div>
          </div>

          <DualTrendSvg profile={profile} />
        </div>
      )}
    </div>
  );
}
