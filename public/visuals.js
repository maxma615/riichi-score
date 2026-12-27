// Crisp flat architectural SVG illustrations, Mahjong tile diagrams & micro-icons.
// Every SVG uses pure attributes & CSS classes (no inline style="...") to satisfy strict CSP.

const A = 'aria-hidden="true"';

function sculptedTile(x, y, ch, isEast = false) {
  const depthCls = isEast ? "svg-tile-depth-east" : "svg-tile-depth";
  const faceCls = isEast ? "svg-tile-east" : "svg-tile-face";
  const charCls = isEast ? "svg-tile-char-east" : "svg-tile-char";
  return `<g transform="translate(${x} ${y})">
    <rect x="0" y="2.5" width="26" height="31" rx="3.5" class="${depthCls}"/>
    <rect x="0" y="0" width="26" height="31" rx="3.5" class="${faceCls}"/>
    <text x="13" y="20.5" text-anchor="middle" class="${charCls}">${ch}</text>
  </g>`;
}

export function heroTableSvg(players, rounds) {
  const start = players === 4 ? "25,000" : "35,000";
  const roundBadge = rounds === 1 ? "EAST · 東風" : "HANCHAN · 半荘";
  const northSeat = players === 4 ? sculptedTile(167, 6, "北", false) : "";
  const westX = players === 4 ? 76 : 92;
  const southX = players === 4 ? 258 : 242;
  return `<svg class="hero-diagram" viewBox="0 0 360 156" ${A}>
    <!-- Subtle architectural corner registration hairlines -->
    <path d="M52 24v-8h8M308 24v-8h-8M52 132v8h8M308 132v8h-8" class="svg-reg-mark"/>
    <!-- Tabletop mat & recessed center well -->
    <rect x="60" y="20" width="240" height="116" rx="6" class="svg-mat-outer"/>
    <rect x="116" y="44" width="128" height="68" rx="4" class="svg-mat-well"/>
    <!-- Subtle compass guide hairlines -->
    <line x1="180" y1="38" x2="180" y2="44" class="svg-reg-mark"/>
    <line x1="180" y1="112" x2="180" y2="118" class="svg-reg-mark"/>
    <line x1="108" y1="78" x2="116" y2="78" class="svg-reg-mark"/>
    <line x1="244" y1="78" x2="252" y2="78" class="svg-reg-mark"/>
    <!-- 1000-pt Riichi stick in center well -->
    <rect x="156" y="55" width="48" height="6.5" rx="1.8" class="svg-stick-body"/>
    <circle cx="180" cy="58.25" r="1.9" class="svg-stick-dot"/>
    <!-- Sculpted tabular starting score -->
    <text x="180" y="83" text-anchor="middle" class="svg-mat-score">${start}</text>
    <text x="180" y="99" text-anchor="middle" class="svg-mat-sub">${roundBadge} · ${players}P</text>
    ${northSeat}
    ${sculptedTile(westX, 61, "西", false)}
    ${sculptedTile(southX, 61, "南", false)}
    ${sculptedTile(167, 116, "東", true)}
  </svg>`;
}

export function tableModeSvg(players) {
  return players === 4
    ? `<svg class="vis-icon vis-table" viewBox="0 0 28 24" ${A}>
        <rect x="7" y="5" width="14" height="14" rx="2" class="svg-stroke"/>
        <rect x="12" y="1" width="4" height="2.8" rx="0.8" class="svg-fill-muted"/>
        <rect x="12" y="20.2" width="4" height="2.8" rx="0.8" class="svg-fill-accent"/>
        <rect x="2" y="10" width="2.8" height="4" rx="0.8" class="svg-fill-muted"/>
        <rect x="23.2" y="10" width="2.8" height="4" rx="0.8" class="svg-fill-muted"/>
      </svg>`
    : `<svg class="vis-icon vis-table" viewBox="0 0 28 24" ${A}>
        <rect x="7" y="5" width="14" height="14" rx="2" class="svg-stroke"/>
        <rect x="12" y="20.2" width="4" height="2.8" rx="0.8" class="svg-fill-accent"/>
        <rect x="2" y="10" width="2.8" height="4" rx="0.8" class="svg-fill-muted"/>
        <rect x="23.2" y="10" width="2.8" height="4" rx="0.8" class="svg-fill-muted"/>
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
  const r = 33;
  const C = 2 * Math.PI * r;
  let offset = 0;
  const rings = bars
    .filter((b) => b.count > 0)
    .map((b) => {
      const len = (b.pct / 100) * C;
      const gap = bars.filter((x) => x.count > 0).length > 1 ? 1.8 : 0;
      const dash = `${Math.max(0.5, len - gap).toFixed(2)} ${(C - Math.max(0.5, len - gap)).toFixed(2)}`;
      const seg = `<circle cx="42" cy="42" r="${r}" class="donut-seg donut-seg-${b.place}" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
      offset += len;
      return seg;
    })
    .join("");
  return `<svg class="rank-donut" viewBox="0 0 84 84" ${A}>
    <circle cx="42" cy="42" r="${r}" class="donut-track"/>
    <g transform="rotate(-90 42 42)">${rings}</g>
    <text x="42" y="40" text-anchor="middle" class="donut-avg">${avg}</text>
    <text x="42" y="53.5" text-anchor="middle" class="donut-sub">均顺</text>
  </svg>`;
}

export function themePreviewSvg(id) {
  const palettes = {
    ink: {
      bg: "#f8f6f0",
      line: "#ddd6c8",
      ink: "#1c302b",
      muted: "#6e756e",
      accent: "#1e5645",
      seal: "#b03a28",
      tile: "#fffef9",
    },
    gemini: {
      bg: "#ffffff",
      line: "#e2e5ea",
      ink: "#1a1c1e",
      muted: "#5f6368",
      accent: "#1a73e8",
      seal: "#1a73e8",
      tile: "#f8faff",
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
  };
  const p = palettes[id] || palettes.ink;
  return `<svg class="theme-preview-svg" viewBox="0 0 144 74" stroke="none" ${A}>
    <rect x="0.5" y="0.5" width="143" height="73" rx="4" fill="${p.bg}" stroke="${p.line}" stroke-width="1"/>
    <line x1="10" y1="20" x2="134" y2="20" stroke="${p.line}" stroke-width="0.8"/>
    <rect x="10" y="8" width="28" height="4.5" rx="1.5" fill="${p.ink}" stroke="none"/>
    <rect x="114" y="7" width="20" height="6.5" rx="1.5" fill="${p.accent}" stroke="none"/>
    <polyline points="10,56 32,47 52,51 72,35 92,39 104,28" fill="none" stroke="${p.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="104" cy="28" r="2.2" fill="${p.accent}" stroke="none"/>
    <line x1="10" y1="49" x2="104" y2="49" stroke="${p.line}" stroke-width="0.8" stroke-dasharray="2 2"/>
    <rect x="113" y="29" width="21" height="27" rx="3" fill="${p.line}" stroke="none" opacity="0.45"/>
    <rect x="113" y="27" width="21" height="27" rx="3" fill="${p.tile}" stroke="${p.line}" stroke-width="1"/>
    <text x="123.5" y="44.5" text-anchor="middle" fill="${p.seal}" stroke="none" class="svg-preview-char">東</text>
    <rect x="10" y="63" width="38" height="3" rx="1" fill="${p.muted}" stroke="none" opacity="0.4"/>
    <rect x="54" y="63" width="26" height="3" rx="1" fill="${p.accent}" stroke="none" opacity="0.55"/>
  </svg>`;
}
