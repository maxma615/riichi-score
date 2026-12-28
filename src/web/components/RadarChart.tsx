import { useState, type KeyboardEvent } from "react";
import { Compass } from "lucide-react";
import type { SixAxisRadarResult } from "../../stats-analytics.js";

interface RadarChartProps {
  data: SixAxisRadarResult;
  compareTarget: string;
  onChangeCompare: (target: string) => void;
}

const CX = 160;
const CY = 136;
const MAX_R = 86;
const RINGS = [25, 50, 75, 100];

function polarPoint(index: number, count: number, ratio: number): [number, number] {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  const r = MAX_R * ratio;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

function polygonPoints(ratios: number[]): string {
  return ratios
    .map((ratio, i) => {
      const [x, y] = polarPoint(i, ratios.length, ratio);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function RadarChart({
  data,
  compareTarget,
  onChangeCompare,
}: RadarChartProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const axes = data.self.axes;
  const n = axes.length;
  const safeIdx = Math.min(n - 1, Math.max(0, selectedIdx));
  const selfAxis = axes[safeIdx];
  const baseAxis = data.baseline ? data.baseline.axes[safeIdx] : null;

  const selfPoly = polygonPoints(axes.map((a) => a.score / 100));
  const basePoly = data.baseline
    ? polygonPoints(data.baseline.axes.map((a) => a.score / 100))
    : "";

  const handleAxisKey = (idx: number, e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelectedIdx(idx);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((idx + 1) % n);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((idx - 1 + n) % n);
    }
  };

  const peerOptions = data.availablePeers.slice(0, 4);

  return (
    <div className="combat-block radar-block" data-radar-panel="">
      <div className="radar-head">
        <h3>
          <Compass className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
          <span>六维雀力雷达</span>
        </h3>
        <span className="radar-archetype" title={data.archetypeNote}>
          {data.archetype}
        </span>
      </div>

      <div className="radar-compare-bar" role="group" aria-label="对比基准切换">
        <button
          type="button"
          data-radar-compare="none"
          aria-pressed={compareTarget === "none"}
          onClick={() => onChangeCompare("none")}
        >
          不叠加
        </button>
        <button
          type="button"
          data-radar-compare="avg"
          aria-pressed={compareTarget === "avg"}
          onClick={() => onChangeCompare("avg")}
        >
          对手均值
        </button>
        {peerOptions.map((p) => (
          <button
            key={p.name}
            type="button"
            data-radar-compare={p.name}
            aria-pressed={compareTarget === p.name}
            onClick={() => onChangeCompare(p.name)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="radar-stage">
        <svg
          className="radar-svg"
          viewBox="0 0 320 272"
          role="img"
          aria-label={`六维雀力雷达图，风格标签：${data.archetype}`}
        >
          {/* Concentric 25/50/75/100% hairline hexagon rings */}
          {RINGS.map((pct) => (
            <polygon
              key={pct}
              points={polygonPoints(Array(n).fill(pct / 100))}
              className={pct === 100 ? "radar-ring-outer" : "radar-ring"}
            />
          ))}

          {/* 6 radial spokes */}
          {axes.map((ax, i) => {
            const [x, y] = polarPoint(i, n, 1);
            return (
              <line
                key={ax.id}
                x1={CX}
                y1={CY}
                x2={x.toFixed(1)}
                y2={y.toFixed(1)}
                className={
                  i === safeIdx ? "radar-spoke is-active" : "radar-spoke"
                }
              />
            );
          })}

          {/* Baseline overlay polygon (dashed muted) */}
          {data.baseline && (
            <polygon points={basePoly} className="radar-poly-base" />
          )}

          {/* Self polygon (accent translucent fill + crisp 2px stroke) */}
          <polygon points={selfPoly} className="radar-poly-self" />

          {/* Baseline vertices */}
          {data.baseline &&
            data.baseline.axes.map((ax, i) => {
              const [x, y] = polarPoint(i, n, ax.score / 100);
              return (
                <circle
                  key={`b-${ax.id}`}
                  cx={x.toFixed(1)}
                  cy={y.toFixed(1)}
                  r={i === safeIdx ? 3.5 : 2.3}
                  className="radar-dot-base"
                />
              );
            })}

          {/* Interactive self vertices + perimeter labels */}
          {axes.map((ax, i) => {
            const [vx, vy] = polarPoint(i, n, ax.score / 100);
            const [lx, ly] = polarPoint(i, n, 1.28);
            const isSelected = i === safeIdx;
            const anchor =
              Math.abs(lx - CX) < 8
                ? "middle"
                : lx > CX
                  ? "start"
                  : "end";
            const labelY = ly + (Math.abs(lx - CX) < 8 ? (ly < CY ? -4 : 8) : 0);

            return (
              <g
                key={ax.id}
                className={`radar-axis-hit${isSelected ? " is-selected" : ""}`}
                role="button"
                tabIndex={0}
                data-radar-axis={ax.id}
                aria-label={`${ax.label}：我 ${ax.raw}（${ax.score}分）`}
                onClick={() => setSelectedIdx(i)}
                onMouseEnter={() => setSelectedIdx(i)}
                onKeyDown={(e) => handleAxisKey(i, e)}
              >
                <circle
                  cx={vx.toFixed(1)}
                  cy={vy.toFixed(1)}
                  r={14}
                  fill="transparent"
                  stroke="none"
                  className="radar-hit-circle"
                />
                <circle
                  cx={vx.toFixed(1)}
                  cy={vy.toFixed(1)}
                  r={isSelected ? 4.8 : 3.2}
                  className="radar-dot-self"
                />
                <text
                  x={lx.toFixed(1)}
                  y={labelY.toFixed(1)}
                  textAnchor={anchor}
                  stroke="none"
                  className={
                    isSelected ? "radar-label is-selected" : "radar-label"
                  }
                >
                  {ax.label}
                </text>
                <text
                  x={lx.toFixed(1)}
                  y={(labelY + 13).toFixed(1)}
                  textAnchor={anchor}
                  stroke="none"
                  className="radar-score-sub"
                >
                  {ax.hasData ? ax.score : "—"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Crisp inline legend */}
      <div className="radar-legend">
        <span className="radar-leg-item">
          <i className="radar-swatch is-self" />
          <span>我（{data.self.hands} 局）</span>
        </span>
        {data.baseline && (
          <span className="radar-leg-item">
            <i className="radar-swatch is-base" />
            <span>
              {data.baseline.label}（{data.baseline.hands} 局）
            </span>
          </span>
        )}
      </div>

      {/* Interactive Axis Comparison Strip */}
      <div className="radar-inspector" role="status" aria-live="polite">
        <div className="radar-inspector-main">
          <strong>{selfAxis.label}</strong>
          <span className="radar-inspector-vals">
            我 <b>{selfAxis.raw}</b>
            {selfAxis.hasData && <small> ({selfAxis.score})</small>}
            {baseAxis && data.baseline && (
              <>
                <span className="radar-vs">vs</span>
                {data.baseline.label} <b>{baseAxis.raw}</b>
                {baseAxis.hasData && <small> ({baseAxis.score})</small>}
              </>
            )}
          </span>
        </div>
        <small className="radar-inspector-note">{selfAxis.formula}</small>
      </div>
    </div>
  );
}
