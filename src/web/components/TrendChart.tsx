import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { toneClass } from "../types";

export interface TrendPoint {
  x: number;
  y: number;
  delta: number;
  inspectLabel: string;
  inspectValue: string;
  ariaText?: string;
  handIndex?: number;
  hitLabel?: string;
}

interface TrendChartProps {
  gradientId: string;
  ariaLabel: string;
  points: TrendPoint[];
  zero: number;
  peak: string;
  low: string;
  selectedIndex: number;
  onSelectIndex: (index: number, commit?: boolean) => void;
  onInspect: (index: number) => void;
  inspectId: string;
  inspectLive?: boolean;
  startLabel?: string;
  endLabel?: string;
  showHits?: boolean;
  onHitClick?: (index: number) => void;
  hoverMove?: boolean;
}

export function TrendChart({
  gradientId,
  ariaLabel,
  points,
  zero,
  peak,
  low,
  selectedIndex,
  onSelectIndex,
  onInspect,
  inspectId,
  inspectLive,
  startLabel,
  endLabel,
  showHits,
  onHitClick,
  hoverMove,
}: TrendChartProps) {
  const areaRef = useRef<HTMLDivElement>(null);

  if (!points.length) {
    return <p className="empty">当前筛选范围内没有可显示的走势。</p>;
  }

  const current = Math.min(points.length - 1, Math.max(0, selectedIndex));
  const active = points[current];
  const single = points.length === 1;
  const coords = single
    ? `M0 ${zero} L50 ${points[0].y}`
    : `M0 ${zero}${points.map((v) => ` L${v.x} ${v.y}`).join("")}`;

  const locate = (clientX: number) => {
    const area = areaRef.current;
    if (!area) return;
    const rect = area.getBoundingClientRect();
    if (!rect.width) return;
    const next = Math.round(((clientX - rect.left) / rect.width) * points.length) - 1;
    onSelectIndex(Math.min(points.length - 1, Math.max(0, next)), false);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (showHits) return;
    areaRef.current?.setPointerCapture(e.pointerId);
    locate(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (hoverMove) {
      if (e.buttons || e.pointerType === "mouse") locate(e.clientX);
      return;
    }
    if (areaRef.current?.hasPointerCapture(e.pointerId)) {
      locate(e.clientX);
    }
  };

  const handlePointerUp = () => {
    if (!showHits) onSelectIndex(current, true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: points.length - 1,
    };
    if (e.key in map) {
      e.preventDefault();
      const clamped = Math.min(points.length - 1, Math.max(0, map[e.key]));
      onSelectIndex(clamped, true);
    } else if (e.key === "Enter") {
      onInspect(current);
    }
  };

  const areaStyle = {
    "--x": `${active.x}%`,
    "--y": `${active.y}%`,
  } as CSSProperties;

  return (
    <>
      <div
        ref={areaRef}
        className="plot-area"
        role="slider"
        aria-label={ariaLabel}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={current + 1}
        aria-valuetext={active.ariaText}
        tabIndex={0}
        style={areaStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <svg
          stroke="none"
          className="trend-ink"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".22" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <path d="M0 25H100 M0 50H100 M0 75H100" className="plot-grid" />
          {!single && (
            <path d={`${coords} L100 100 L0 100Z`} fill={`url(#${gradientId})`} />
          )}
          <path d={`M0 ${zero}H100`} className="trend-zero" />
          <path d={coords} className="trend-line" />
        </svg>
        {showHits && (
          <div className="plot-hits" role="group" aria-label="选择一局查看明细">
            {points.map((v, idx) => (
              <button
                key={v.handIndex ?? idx}
                type="button"
                className="plot-hit"
                data-hand={v.handIndex}
                aria-label={v.hitLabel}
                onClick={() => {
                  onSelectIndex(idx, true);
                  if (onHitClick) onHitClick(idx);
                  else onInspect(idx);
                }}
              />
            ))}
          </div>
        )}
        <span className="plot-axis top">{peak}</span>
        <span className="plot-axis bottom">{peak === low ? "" : low}</span>
        <i className="plot-cursor" />
        <i className="plot-dot" />
      </div>
      {startLabel !== undefined && endLabel !== undefined && (
        <div className="plot-dates">
          <span>{startLabel}</span>
          <span>{endLabel}</span>
        </div>
      )}
      <button
        id={inspectId}
        type="button"
        aria-live={inspectLive ? "polite" : undefined}
        onClick={() => onInspect(current)}
      >
        <span>{active.inspectLabel}</span>
        <b className={toneClass(active.delta)}>{active.inspectValue}</b>
        <span className="chevron">›</span>
      </button>
    </>
  );
}
