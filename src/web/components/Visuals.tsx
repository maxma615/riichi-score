import type { RankBar } from "../../score-history.js";
import type { MeldType } from "../types";

export function BrandMarkSvg() {
  return (
    <svg className="brand-mark" viewBox="0 0 26 30" aria-hidden="true">
      <rect x="1" y="3" width="24" height="26" rx="3.5" className="mark-depth" />
      <rect x="1" y="1" width="24" height="26" rx="3.5" className="mark-face" />
      <text x="13" y="18.5" textAnchor="middle" className="mark-char">
        雀
      </text>
    </svg>
  );
}

export function WindTile({ wind }: { wind: string }) {
  return (
    <span className={`wind-tile${wind === "東" ? " east" : ""}`}>{wind}</span>
  );
}

function SculptedTile({
  x,
  y,
  ch,
  isEast = false,
}: {
  x: number;
  y: number;
  ch: string;
  isEast?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="0"
        y="2.5"
        width="26"
        height="31"
        rx="3.5"
        className={isEast ? "svg-tile-depth-east" : "svg-tile-depth"}
      />
      <rect
        x="0"
        y="0"
        width="26"
        height="31"
        rx="3.5"
        className={isEast ? "svg-tile-east" : "svg-tile-face"}
      />
      <text
        x="13"
        y="20.5"
        textAnchor="middle"
        className={isEast ? "svg-tile-char-east" : "svg-tile-char"}
      >
        {ch}
      </text>
    </g>
  );
}

export function HeroTableSvg({
  players,
  rounds,
}: {
  players: number;
  rounds: number;
}) {
  const start = players === 4 ? "25,000" : "35,000";
  const roundBadge = rounds === 1 ? "EAST · 東風" : "HANCHAN · 半荘";
  const westX = players === 4 ? 76 : 92;
  const southX = players === 4 ? 258 : 242;
  return (
    <svg className="hero-diagram" viewBox="0 0 360 156" aria-hidden="true">
      <path
        d="M52 24v-8h8M308 24v-8h-8M52 132v8h8M308 132v8h-8"
        className="svg-reg-mark"
      />
      <rect
        x="60"
        y="20"
        width="240"
        height="116"
        rx="6"
        className="svg-mat-outer"
      />
      <rect
        x="116"
        y="44"
        width="128"
        height="68"
        rx="4"
        className="svg-mat-well"
      />
      <line x1="180" y1="38" x2="180" y2="44" className="svg-reg-mark" />
      <line x1="180" y1="112" x2="180" y2="118" className="svg-reg-mark" />
      <line x1="108" y1="78" x2="116" y2="78" className="svg-reg-mark" />
      <line x1="244" y1="78" x2="252" y2="78" className="svg-reg-mark" />
      <rect
        x="156"
        y="55"
        width="48"
        height="6.5"
        rx="1.8"
        className="svg-stick-body"
      />
      <circle cx="180" cy="58.25" r="1.9" className="svg-stick-dot" />
      <text x="180" y="83" textAnchor="middle" className="svg-mat-score">
        {start}
      </text>
      <text x="180" y="99" textAnchor="middle" className="svg-mat-sub">
        {roundBadge} · {players}P
      </text>
      {players === 4 && <SculptedTile x={167} y={6} ch="北" />}
      <SculptedTile x={westX} y={61} ch="西" />
      <SculptedTile x={southX} y={61} ch="南" />
      <SculptedTile x={167} y={116} ch="東" isEast />
    </svg>
  );
}

export function TableModeSvg({ players }: { players: number }) {
  return (
    <svg className="vis-icon vis-table" viewBox="0 0 28 24" aria-hidden="true">
      <rect x="7" y="5" width="14" height="14" rx="2" className="svg-stroke" />
      {players === 4 && (
        <rect
          x="12"
          y="1"
          width="4"
          height="2.8"
          rx="0.8"
          className="svg-fill-muted"
        />
      )}
      <rect
        x="12"
        y="20.2"
        width="4"
        height="2.8"
        rx="0.8"
        className="svg-fill-accent"
      />
      <rect
        x="2"
        y="10"
        width="2.8"
        height="4"
        rx="0.8"
        className="svg-fill-muted"
      />
      <rect
        x="23.2"
        y="10"
        width="2.8"
        height="4"
        rx="0.8"
        className="svg-fill-muted"
      />
    </svg>
  );
}

export function RoundModeSvg({ rounds }: { rounds: number }) {
  if (rounds === 1) {
    return (
      <svg
        className="vis-icon vis-tiles"
        viewBox="0 0 28 24"
        aria-hidden="true"
      >
        <rect
          x="7"
          y="2"
          width="14"
          height="20"
          rx="2.5"
          className="svg-tile-face"
        />
        <text x="14" y="15.5" textAnchor="middle" className="svg-mini-char-accent">
          東
        </text>
      </svg>
    );
  }
  return (
    <svg className="vis-icon vis-tiles" viewBox="0 0 32 24" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="13"
        height="20"
        rx="2.5"
        className="svg-tile-face"
      />
      <text
        x="8.5"
        y="15.5"
        textAnchor="middle"
        className="svg-mini-char-accent"
      >
        東
      </text>
      <rect
        x="17"
        y="2"
        width="13"
        height="20"
        rx="2.5"
        className="svg-tile-face"
      />
      <text x="23.5" y="15.5" textAnchor="middle" className="svg-mini-char">
        南
      </text>
    </svg>
  );
}

export function RiichiStickSvg() {
  return (
    <svg className="vis-stick" viewBox="0 0 46 10" aria-hidden="true">
      <rect x="1" y="1" width="44" height="8" rx="2" className="svg-stick-body" />
      <circle cx="23" cy="5" r="2.2" className="svg-stick-dot" />
    </svg>
  );
}

export function HonbaStickSvg() {
  return (
    <svg className="vis-stick" viewBox="0 0 46 10" aria-hidden="true">
      <rect x="1" y="1" width="44" height="8" rx="2" className="svg-stick-body" />
      <circle cx="15" cy="3.7" r="0.9" className="svg-fill-ink" />
      <circle cx="20" cy="3.7" r="0.9" className="svg-fill-ink" />
      <circle cx="26" cy="3.7" r="0.9" className="svg-fill-ink" />
      <circle cx="31" cy="3.7" r="0.9" className="svg-fill-ink" />
      <circle cx="15" cy="6.3" r="0.9" className="svg-fill-ink" />
      <circle cx="20" cy="6.3" r="0.9" className="svg-fill-ink" />
      <circle cx="26" cy="6.3" r="0.9" className="svg-fill-ink" />
      <circle cx="31" cy="6.3" r="0.9" className="svg-fill-ink" />
    </svg>
  );
}

export function OutcomeIconSvg({
  kind,
}: {
  kind: "win" | "draw" | "abort" | "chombo" | "tsumo" | "ron";
}) {
  return (
    <svg className="vis-ico" viewBox="0 0 24 24" aria-hidden="true">
      {kind === "win" && (
        <>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 12l2.2 2.2L15.5 9.8" />
        </>
      )}
      {kind === "draw" && (
        <>
          <rect x="3" y="6" width="5" height="12" rx="1" />
          <rect x="9.5" y="6" width="5" height="12" rx="1" />
          <rect x="16" y="6" width="5" height="12" rx="1" />
        </>
      )}
      {kind === "abort" && <path d="M4 12h16M9 7v10M15 7v10" />}
      {kind === "chombo" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v5M12 16.2h.01" />
        </>
      )}
      {kind === "tsumo" && (
        <>
          <rect x="7" y="4" width="10" height="14" rx="2" />
          <path d="M12 22v-4m-2.5 2L12 18l2.5 2" />
        </>
      )}
      {kind === "ron" && (
        <>
          <rect x="4" y="8" width="14" height="9" rx="2" />
          <path d="M18 12.5h4m-2-2 2 2-2 2" />
        </>
      )}
    </svg>
  );
}

export function MeldDiagramSvg({
  type,
  terminal,
}: {
  type: MeldType;
  terminal: boolean;
}) {
  const ch = terminal ? "中" : "五";
  const cls = terminal ? "svg-mini-char-accent" : "svg-mini-char";
  if (type === "openTriplet") {
    return (
      <svg className="meld-svg" viewBox="0 0 64 24" aria-hidden="true">
        <rect x="4" y="2" width="14" height="20" rx="2" className="svg-tile-face" />
        <text x="11" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="20"
          y="2"
          width="14"
          height="20"
          rx="2"
          className="svg-tile-face"
        />
        <text x="27" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="36"
          y="8"
          width="20"
          height="14"
          rx="2"
          className="svg-tile-called"
        />
        <text x="46" y="18.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
      </svg>
    );
  }
  if (type === "closedTriplet") {
    return (
      <svg className="meld-svg" viewBox="0 0 64 24" aria-hidden="true">
        <rect x="8" y="2" width="14" height="20" rx="2" className="svg-tile-face" />
        <text x="15" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="24"
          y="2"
          width="14"
          height="20"
          rx="2"
          className="svg-tile-face"
        />
        <text x="31" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="40"
          y="2"
          width="14"
          height="20"
          rx="2"
          className="svg-tile-face"
        />
        <text x="47" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
      </svg>
    );
  }
  if (type === "openKan") {
    return (
      <svg className="meld-svg" viewBox="0 0 74 24" aria-hidden="true">
        <rect x="2" y="2" width="13" height="20" rx="2" className="svg-tile-face" />
        <text x="8.5" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="17"
          y="2"
          width="13"
          height="20"
          rx="2"
          className="svg-tile-face"
        />
        <text x="23.5" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="32"
          y="2"
          width="13"
          height="20"
          rx="2"
          className="svg-tile-face"
        />
        <text x="38.5" y="15.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
        <rect
          x="47"
          y="8"
          width="20"
          height="14"
          rx="2"
          className="svg-tile-called"
        />
        <text x="57" y="18.5" textAnchor="middle" className={cls}>
          {ch}
        </text>
      </svg>
    );
  }
  return (
    <svg className="meld-svg" viewBox="0 0 74 24" aria-hidden="true">
      <rect x="6" y="2" width="13" height="20" rx="2" className="svg-tile-back" />
      <rect x="21" y="2" width="13" height="20" rx="2" className="svg-tile-face" />
      <text x="27.5" y="15.5" textAnchor="middle" className={cls}>
        {ch}
      </text>
      <rect x="36" y="2" width="13" height="20" rx="2" className="svg-tile-face" />
      <text x="42.5" y="15.5" textAnchor="middle" className={cls}>
        {ch}
      </text>
      <rect x="51" y="2" width="13" height="20" rx="2" className="svg-tile-back" />
    </svg>
  );
}

export function WaitDiagramSvg({ wait }: { wait: number }) {
  if (wait === 0) {
    return (
      <svg className="meld-svg" viewBox="0 0 54 22" aria-hidden="true">
        <rect
          x="10"
          y="2"
          width="13"
          height="18"
          rx="2"
          className="svg-tile-face"
        />
        <text x="16.5" y="14.5" textAnchor="middle" className="svg-mini-char">
          三
        </text>
        <rect
          x="25"
          y="2"
          width="13"
          height="18"
          rx="2"
          className="svg-tile-face"
        />
        <text x="31.5" y="14.5" textAnchor="middle" className="svg-mini-char">
          四
        </text>
        <path
          d="M7 11H2m2-2-2 2 2 2M41 11h5m-2-2 2 2-2 2"
          className="svg-stroke-accent"
        />
      </svg>
    );
  }
  return (
    <svg className="meld-svg" viewBox="0 0 54 22" aria-hidden="true">
      <rect x="4" y="2" width="13" height="18" rx="2" className="svg-tile-face" />
      <text x="10.5" y="14.5" textAnchor="middle" className="svg-mini-char">
        三
      </text>
      <rect
        x="20.5"
        y="2"
        width="13"
        height="18"
        rx="2"
        className="svg-tile-called"
      />
      <text
        x="27"
        y="14.5"
        textAnchor="middle"
        className="svg-mini-char-accent"
      >
        四
      </text>
      <rect
        x="37"
        y="2"
        width="13"
        height="18"
        rx="2"
        className="svg-tile-face"
      />
      <text x="43.5" y="14.5" textAnchor="middle" className="svg-mini-char">
        五
      </text>
    </svg>
  );
}

export function PairDiagramSvg({ pair }: { pair: number }) {
  const ch = pair === 4 ? "東" : pair === 2 ? "發" : "五";
  const cls = pair > 0 ? "svg-mini-char-accent" : "svg-mini-char";
  return (
    <svg className="meld-svg" viewBox="0 0 36 22" aria-hidden="true">
      <rect x="3" y="2" width="13" height="18" rx="2" className="svg-tile-face" />
      <text x="9.5" y="14.5" textAnchor="middle" className={cls}>
        {ch}
      </text>
      <rect
        x="19"
        y="2"
        width="13"
        height="18"
        rx="2"
        className="svg-tile-face"
      />
      <text x="25.5" y="14.5" textAnchor="middle" className={cls}>
        {ch}
      </text>
    </svg>
  );
}

export function RankDonutSvg({ bars, avg }: { bars: RankBar[]; avg: string }) {
  const r = 33;
  const C = 2 * Math.PI * r;
  const active = bars.filter((b) => b.count > 0);
  let offset = 0;
  return (
    <svg className="rank-donut" viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r={r} className="donut-track" />
      <g transform="rotate(-90 42 42)">
        {active.map((b) => {
          const len = (b.pct / 100) * C;
          const gap = active.length > 1 ? 1.8 : 0;
          const dashLen = Math.max(0.5, len - gap);
          const dash = `${dashLen.toFixed(2)} ${(C - dashLen).toFixed(2)}`;
          const dashOffset = (-offset).toFixed(2);
          offset += len;
          return (
            <circle
              key={b.place}
              cx="42"
              cy="42"
              r={r}
              className={`donut-seg donut-seg-${b.place}`}
              strokeDasharray={dash}
              strokeDashoffset={dashOffset}
            />
          );
        })}
      </g>
      <text x="42" y="40" textAnchor="middle" className="donut-avg">
        {avg}
      </text>
      <text x="42" y="53.5" textAnchor="middle" className="donut-sub">
        均顺
      </text>
    </svg>
  );
}

const THEME_PALETTES: Record<
  string,
  {
    bg: string;
    line: string;
    ink: string;
    muted: string;
    accent: string;
    seal: string;
    tile: string;
  }
> = {
  gemini: {
    bg: "#ffffff",
    line: "#e2e5ea",
    ink: "#1a1c1e",
    muted: "#5f6368",
    accent: "#1a73e8",
    seal: "#1a73e8",
    tile: "#f8faff",
  },
  ink: {
    bg: "#f8f6f0",
    line: "#ddd6c8",
    ink: "#1c302b",
    muted: "#6e756e",
    accent: "#1e5645",
    seal: "#b03a28",
    tile: "#fffef9",
  },
  claude: {
    bg: "#faf8f4",
    line: "#e5dfd5",
    ink: "#181715",
    muted: "#6c6a64",
    accent: "#c46c4e",
    seal: "#c46c4e",
    tile: "#ffffff",
  },
  linear: {
    bg: "#0b0c0e",
    line: "#23252f",
    ink: "#f5f6f8",
    muted: "#8a8f98",
    accent: "#6c78e0",
    seal: "#9fa8ff",
    tile: "#161820",
  },
  supabase: {
    bg: "#111212",
    line: "#272b29",
    ink: "#ededed",
    muted: "#969c99",
    accent: "#3ecf8e",
    seal: "#3ecf8e",
    tile: "#191e1c",
  },
  mleague: {
    bg: "#090b10",
    line: "#232a3a",
    ink: "#f3f5f8",
    muted: "#98a2b3",
    accent: "#f5b841",
    seal: "#f5b841",
    tile: "#171c28",
  },
};

export function ThemePreviewSvg({ id }: { id: string }) {
  const p = THEME_PALETTES[id] || THEME_PALETTES.gemini;
  return (
    <svg
      className="theme-preview-svg"
      viewBox="0 0 144 74"
      stroke="none"
      aria-hidden="true"
    >
      <rect
        x="0.5"
        y="0.5"
        width="143"
        height="73"
        rx="4"
        fill={p.bg}
        stroke={p.line}
        strokeWidth="1"
      />
      <line x1="10" y1="20" x2="134" y2="20" stroke={p.line} strokeWidth="0.8" />
      <rect x="10" y="8" width="28" height="4.5" rx="1.5" fill={p.ink} stroke="none" />
      <rect
        x="114"
        y="7"
        width="20"
        height="6.5"
        rx="1.5"
        fill={p.accent}
        stroke="none"
      />
      <polyline
        points="10,56 32,47 52,51 72,35 92,39 104,28"
        fill="none"
        stroke={p.accent}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="104" cy="28" r="2.2" fill={p.accent} stroke="none" />
      <line
        x1="10"
        y1="49"
        x2="104"
        y2="49"
        stroke={p.line}
        strokeWidth="0.8"
        strokeDasharray="2 2"
      />
      <rect
        x="113"
        y="29"
        width="21"
        height="27"
        rx="3"
        fill={p.line}
        stroke="none"
        opacity="0.45"
      />
      <rect
        x="113"
        y="27"
        width="21"
        height="27"
        rx="3"
        fill={p.tile}
        stroke={p.line}
        strokeWidth="1"
      />
      <text
        x="123.5"
        y="44.5"
        textAnchor="middle"
        fill={p.seal}
        stroke="none"
        className="svg-preview-char"
      >
        東
      </text>
      <rect
        x="10"
        y="63"
        width="38"
        height="3"
        rx="1"
        fill={p.muted}
        stroke="none"
        opacity="0.4"
      />
      <rect
        x="54"
        y="63"
        width="26"
        height="3"
        rx="1"
        fill={p.accent}
        stroke="none"
        opacity="0.55"
      />
    </svg>
  );
}
