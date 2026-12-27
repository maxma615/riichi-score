// Crisp flat architectural SVG illustrations, Mahjong tile diagrams & micro-icons.
// Every SVG uses pure attributes & CSS classes (no inline style="...") to satisfy strict CSP.

const A = 'aria-hidden="true"';

export function heroTableSvg(players, rounds) {
  const start = players === 4 ? "25,000" : "35,000";
  const roundBadge = rounds === 1 ? "東" : "東南";
  const northSeat =
    players === 4
      ? `<g transform="translate(148 8)">
          <rect width="24" height="28" rx="3" class="svg-tile-face"/>
          <text x="12" y="19" text-anchor="middle" class="svg-tile-char">北</text>
        </g>`
      : "";
  const westX = players === 4 ? 76 : 92;
  const southX = players === 4 ? 220 : 204;
  return `<svg class="hero-diagram" viewBox="0 0 320 138" ${A}>
    <rect x="64" y="18" width="192" height="102" rx="6" class="svg-mat-outer"/>
    <rect x="114" y="42" width="92" height="54" rx="4" class="svg-mat-well"/>
    <rect x="140" y="54" width="40" height="6" rx="2" class="svg-stick-body"/>
    <circle cx="160" cy="57" r="1.8" class="svg-stick-dot"/>
    <text x="160" y="75" text-anchor="middle" class="svg-mat-score">${start}</text>
    <text x="160" y="88" text-anchor="middle" class="svg-mat-sub">${roundBadge} · ${players}P</text>
    ${northSeat}
    <g transform="translate(${westX} 55)">
      <rect width="24" height="28" rx="3" class="svg-tile-face"/>
      <text x="12" y="19" text-anchor="middle" class="svg-tile-char">西</text>
    </g>
    <g transform="translate(${southX} 55)">
      <rect width="24" height="28" rx="3" class="svg-tile-face"/>
      <text x="12" y="19" text-anchor="middle" class="svg-tile-char">南</text>
    </g>
    <g transform="translate(148 102)">
      <rect width="24" height="28" rx="3" class="svg-tile-east"/>
      <text x="12" y="19" text-anchor="middle" class="svg-tile-char-east">東</text>
    </g>
  </svg>`;
}

export function tableModeSvg(players) {
  return players === 4
    ? `<svg class="vis-icon vis-table" viewBox="0 0 28 24" ${A}>
        <rect x="7" y="5" width="14" height="14" rx="2" class="svg-stroke"/>
        <rect x="12" y="1" width="4" height="3" rx="0.8" class="svg-fill-muted"/>
        <rect x="12" y="20" width="4" height="3" rx="0.8" class="svg-fill-accent"/>
        <rect x="2" y="10" width="3" height="4" rx="0.8" class="svg-fill-muted"/>
        <rect x="23" y="10" width="3" height="4" rx="0.8" class="svg-fill-muted"/>
      </svg>`
    : `<svg class="vis-icon vis-table" viewBox="0 0 28 24" ${A}>
        <rect x="7" y="5" width="14" height="14" rx="2" class="svg-stroke"/>
        <rect x="12" y="20" width="4" height="3" rx="0.8" class="svg-fill-accent"/>
        <rect x="2" y="10" width="3" height="4" rx="0.8" class="svg-fill-muted"/>
        <rect x="23" y="10" width="3" height="4" rx="0.8" class="svg-fill-muted"/>
      </svg>`;
}

export function roundModeSvg(rounds) {
  return rounds === 1
    ? `<svg class="vis-icon vis-tiles" viewBox="0 0 28 24" ${A}>
        <rect x="7" y="2" width="14" height="20" rx="2.5" class="svg-tile-face"/>
        <text x="14" y="15.5" text-anchor="middle" class="svg-mini-char-accent">東</text>
      </svg>`
    : `<svg class="vis-icon vis-tiles" viewBox="0 0 32 24" ${A}>
        <rect x="2" y="2" width="13" height="20" rx="2.5" class="svg-tile-face"/>
        <text x="8.5" y="15.5" text-anchor="middle" class="svg-mini-char-accent">東</text>
        <rect x="17" y="2" width="13" height="20" rx="2.5" class="svg-tile-face"/>
        <text x="23.5" y="15.5" text-anchor="middle" class="svg-mini-char">南</text>
      </svg>`;
}

export function riichiStickSvg() {
  return `<svg class="vis-stick" viewBox="0 0 46 10" ${A}>
    <rect x="1" y="1" width="44" height="8" rx="2" class="svg-stick-body"/>
    <circle cx="23" cy="5" r="2.2" class="svg-stick-dot"/>
  </svg>`;
}

export function honbaStickSvg() {
  return `<svg class="vis-stick" viewBox="0 0 46 10" ${A}>
    <rect x="1" y="1" width="44" height="8" rx="2" class="svg-stick-body"/>
    <circle cx="15" cy="3.7" r="0.9" class="svg-fill-ink"/>
    <circle cx="20" cy="3.7" r="0.9" class="svg-fill-ink"/>
    <circle cx="26" cy="3.7" r="0.9" class="svg-fill-ink"/>
    <circle cx="31" cy="3.7" r="0.9" class="svg-fill-ink"/>
    <circle cx="15" cy="6.3" r="0.9" class="svg-fill-ink"/>
    <circle cx="20" cy="6.3" r="0.9" class="svg-fill-ink"/>
    <circle cx="26" cy="6.3" r="0.9" class="svg-fill-ink"/>
    <circle cx="31" cy="6.3" r="0.9" class="svg-fill-ink"/>
  </svg>`;
}

export function outcomeIconSvg(kind) {
  const map = {
    win: `<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 12l2.2 2.2L15.5 9.8"/>`,
    draw: `<rect x="3" y="6" width="5" height="12" rx="1"/><rect x="9.5" y="6" width="5" height="12" rx="1"/><rect x="16" y="6" width="5" height="12" rx="1"/>`,
    abort: `<path d="M4 12h16M9 7v10M15 7v10"/>`,
    chombo: `<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.2h.01"/>`,
    tsumo: `<rect x="7" y="4" width="10" height="14" rx="2"/><path d="M12 22v-4m-2.5 2L12 18l2.5 2"/>`,
    ron: `<rect x="4" y="8" width="14" height="9" rx="2"/><path d="M18 12.5h4m-2-2 2 2-2 2"/>`,
  };
  return `<svg class="vis-ico" viewBox="0 0 24 24" ${A}>${map[kind] || ""}</svg>`;
}

export function metricIconSvg(kind) {
  const map = {
    trend: `<path d="M3 17l6-6 4 4 8-8"/><path d="M16 7h5v5"/>`,
    combat: `<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>`,
    peers: `<circle cx="9" cy="8" r="3"/><path d="M3 19a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15 19a5 5 0 0 1 6 0"/>`,
    attack: `<path d="M14.5 4.5l5 5-9.5 9.5H5v-5l9.5-9.5z"/>`,
    defense: `<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/>`,
    riichi: `<rect x="2" y="9" width="20" height="6" rx="1.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>`,
    best: `<path d="M12 19V5m-5 5 5-5 5 5"/>`,
    worst: `<path d="M12 5v14m-5-5 5 5 5-5"/>`,
    prey: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>`,
    nemesis: `<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>`,
    filter: `<path d="M4 6h16M7 12h10M10 18h4"/>`,
    qr: `<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM19 14v7M14 19h3"/>`,
    plus: `<path d="M12 5v14M5 12h14"/>`,
    flag: `<path d="M5 3v18M5 4h11l-2 4 2 4H5"/>`,
    palette: `<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>`,
    calendar: `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>`,
  };
  return `<svg class="vis-ico" viewBox="0 0 24 24" ${A}>${map[kind] || ""}</svg>`;
}

export function meldDiagramSvg(type, terminal) {
  const ch = terminal ? "中" : "五";
  const cls = terminal ? "svg-mini-char-accent" : "svg-mini-char";
  if (type === "openTriplet") {
    return `<svg class="meld-svg" viewBox="0 0 64 24" ${A}>
      <rect x="4" y="2" width="14" height="20" rx="2" class="svg-tile-face"/>
      <text x="11" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="20" y="2" width="14" height="20" rx="2" class="svg-tile-face"/>
      <text x="27" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="36" y="8" width="20" height="14" rx="2" class="svg-tile-called"/>
      <text x="46" y="18.5" text-anchor="middle" class="${cls}">${ch}</text>
    </svg>`;
  }
  if (type === "closedTriplet") {
    return `<svg class="meld-svg" viewBox="0 0 64 24" ${A}>
      <rect x="8" y="2" width="14" height="20" rx="2" class="svg-tile-face"/>
      <text x="15" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="24" y="2" width="14" height="20" rx="2" class="svg-tile-face"/>
      <text x="31" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="40" y="2" width="14" height="20" rx="2" class="svg-tile-face"/>
      <text x="47" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
    </svg>`;
  }
  if (type === "openKan") {
    return `<svg class="meld-svg" viewBox="0 0 74 24" ${A}>
      <rect x="2" y="2" width="13" height="20" rx="2" class="svg-tile-face"/>
      <text x="8.5" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="17" y="2" width="13" height="20" rx="2" class="svg-tile-face"/>
      <text x="23.5" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="32" y="2" width="13" height="20" rx="2" class="svg-tile-face"/>
      <text x="38.5" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
      <rect x="47" y="8" width="20" height="14" rx="2" class="svg-tile-called"/>
      <text x="57" y="18.5" text-anchor="middle" class="${cls}">${ch}</text>
    </svg>`;
  }
  return `<svg class="meld-svg" viewBox="0 0 74 24" ${A}>
    <rect x="6" y="2" width="13" height="20" rx="2" class="svg-tile-back"/>
    <rect x="21" y="2" width="13" height="20" rx="2" class="svg-tile-face"/>
    <text x="27.5" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
    <rect x="36" y="2" width="13" height="20" rx="2" class="svg-tile-face"/>
    <text x="42.5" y="15.5" text-anchor="middle" class="${cls}">${ch}</text>
    <rect x="51" y="2" width="13" height="20" rx="2" class="svg-tile-back"/>
  </svg>`;
}

export function waitDiagramSvg(wait) {
  return wait === 0
    ? `<svg class="meld-svg" viewBox="0 0 54 22" ${A}>
        <rect x="10" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
        <text x="16.5" y="14.5" text-anchor="middle" class="svg-mini-char">三</text>
        <rect x="25" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
        <text x="31.5" y="14.5" text-anchor="middle" class="svg-mini-char">四</text>
        <path d="M7 11H2m2-2-2 2 2 2M41 11h5m-2-2 2 2-2 2" class="svg-stroke-accent"/>
      </svg>`
    : `<svg class="meld-svg" viewBox="0 0 54 22" ${A}>
        <rect x="4" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
        <text x="10.5" y="14.5" text-anchor="middle" class="svg-mini-char">三</text>
        <rect x="20.5" y="2" width="13" height="18" rx="2" class="svg-tile-called"/>
        <text x="27" y="14.5" text-anchor="middle" class="svg-mini-char-accent">四</text>
        <rect x="37" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
        <text x="43.5" y="14.5" text-anchor="middle" class="svg-mini-char">五</text>
      </svg>`;
}

export function pairDiagramSvg(pair) {
  const ch = pair === 4 ? "東" : pair === 2 ? "發" : "五";
  const cls = pair > 0 ? "svg-mini-char-accent" : "svg-mini-char";
  return `<svg class="meld-svg" viewBox="0 0 36 22" ${A}>
    <rect x="3" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
    <text x="9.5" y="14.5" text-anchor="middle" class="${cls}">${ch}</text>
    <rect x="19" y="2" width="13" height="18" rx="2" class="svg-tile-face"/>
    <text x="25.5" y="14.5" text-anchor="middle" class="${cls}">${ch}</text>
  </svg>`;
}

export function rankDonutSvg(bars, avg) {
  const r = 30;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const rings = bars
    .filter((b) => b.count > 0)
    .map((b) => {
      const len = (b.pct / 100) * C;
      const dash = `${Math.max(0.5, len - 1.5).toFixed(2)} ${(C - Math.max(0.5, len - 1.5)).toFixed(2)}`;
      const seg = `<circle cx="40" cy="40" r="${r}" class="donut-seg donut-seg-${b.place}" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
      offset += len;
      return seg;
    })
    .join("");
  return `<svg class="rank-donut" viewBox="0 0 80 80" ${A}>
    <circle cx="40" cy="40" r="${r}" class="donut-track"/>
    <g transform="rotate(-90 40 40)">${rings}</g>
    <text x="40" y="38" text-anchor="middle" class="donut-avg">${avg}</text>
    <text x="40" y="51" text-anchor="middle" class="donut-sub">均顺</text>
  </svg>`;
}

export function themePreviewSvg(id) {
  const palettes = {
    ink: {
      bg: "#f8f6f0",
      line: "#ddd6c8",
      ink: "#1c302b",
      muted: "#6e756e",
      accent: "#205444",
      seal: "#a83523",
      tile: "#fffef9",
    },
    gemini: {
      bg: "#ffffff",
      line: "#dadce0",
      ink: "#202124",
      muted: "#5f6368",
      accent: "#1a73e8",
      seal: "#1a73e8",
      tile: "#f8f9fa",
    },
    claude: {
      bg: "#faf9f5",
      line: "#e5dfd5",
      ink: "#141413",
      muted: "#6c6a64",
      accent: "#cc785c",
      seal: "#cc785c",
      tile: "#f2ede3",
    },
    linear: {
      bg: "#0c0d0f",
      line: "#262830",
      ink: "#f7f8f8",
      muted: "#8a8f98",
      accent: "#5e6ad2",
      seal: "#828fff",
      tile: "#16171c",
    },
    supabase: {
      bg: "#121212",
      line: "#2c2c2c",
      ink: "#ededed",
      muted: "#9a9a9a",
      accent: "#3ecf8e",
      seal: "#3ecf8e",
      tile: "#1c1c1c",
    },
  };
  const p = palettes[id] || palettes.ink;
  return `<svg class="theme-preview-svg" viewBox="0 0 144 72" stroke="none" ${A}>
    <rect x="0.5" y="0.5" width="143" height="71" rx="4" fill="${p.bg}" stroke="${p.line}" stroke-width="1"/>
    <line x1="10" y1="20" x2="134" y2="20" stroke="${p.line}" stroke-width="1"/>
    <rect x="10" y="7" width="32" height="6" rx="2" fill="${p.ink}" stroke="none"/>
    <rect x="114" y="6" width="20" height="8" rx="2" fill="${p.accent}" stroke="none"/>
    <polyline points="10,56 32,48 52,52 72,36 92,40 106,29" fill="none" stroke="${p.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="10" y1="49" x2="106" y2="49" stroke="${p.line}" stroke-width="1" stroke-dasharray="2 2"/>
    <rect x="114" y="28" width="20" height="26" rx="3" fill="${p.tile}" stroke="${p.line}" stroke-width="1"/>
    <text x="124" y="45" text-anchor="middle" fill="${p.seal}" stroke="none" font-size="11" font-weight="700">東</text>
    <rect x="10" y="61" width="44" height="4" rx="1" fill="${p.muted}" stroke="none" opacity="0.45"/>
    <rect x="60" y="61" width="28" height="4" rx="1" fill="${p.accent}" stroke="none" opacity="0.55"/>
  </svg>`;
}
