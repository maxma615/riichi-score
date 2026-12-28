import { localStamp } from "../../score-history.js";
import type { NightSettlementResult } from "../../night-settlement.js";

export type PosterStyle = "light" | "dark";

export interface NightPosterOptions {
  style: PosterStyle;
  sessionTitle?: string;
  dateLabel?: string;
}

interface PosterPalette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  line: string;
  lineStrong: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  accentBorder: string;
  positive: string;
  negative: string;
  warnBg: string;
  warnInk: string;
  tileBg: string;
  tileDepth: string;
  tileBorder: string;
}

const PALETTES: Record<PosterStyle, PosterPalette> = {
  light: {
    bg: "#ffffff",
    surface: "#f8f9fb",
    surfaceAlt: "#f1f4f8",
    line: "#e4e7ec",
    lineStrong: "#cdd3dc",
    ink: "#1a1c1e",
    muted: "#5f6368",
    accent: "#1a73e8",
    accentInk: "#ffffff",
    accentSoft: "#e8f0fe",
    accentBorder: "#a8c7fa",
    positive: "#137333",
    negative: "#c5221f",
    warnBg: "#fce8e6",
    warnInk: "#a50e0e",
    tileBg: "#ffffff",
    tileDepth: "#d4dce8",
    tileBorder: "#dadfe6",
  },
  dark: {
    bg: "#090b10",
    surface: "#11151f",
    surfaceAlt: "#171c28",
    line: "#232a3a",
    lineStrong: "#343e54",
    ink: "#f3f5f8",
    muted: "#98a2b3",
    accent: "#f5b841",
    accentInk: "#0b0d12",
    accentSoft: "#241e10",
    accentBorder: "#8c691e",
    positive: "#34d399",
    negative: "#f87171",
    warnBg: "#2e191c",
    warnInk: "#fca5a5",
    tileBg: "#171c28",
    tileDepth: "#040508",
    tileBorder: "#343e54",
  },
};

const SANS =
  '"Plus Jakarta Sans", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const SERIF = '"Noto Serif SC", "Songti SC", Georgia, serif';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxWidth) {
    s = s.slice(0, -1);
  }
  return s + "…";
}

function formatVal(
  val: number,
  isPtDefault: boolean,
  unitLabel: string,
  showSign: boolean,
): string {
  const abs = Math.abs(val);
  const body = isPtDefault
    ? abs.toFixed(1)
    : Number.isInteger(Math.round(abs * 100) / 100)
      ? String(Math.round(abs))
      : abs.toFixed(2).replace(/0$/, "");
  const sign = showSign ? (val > 0 ? "+" : val < 0 ? "-" : "") : "";
  return sign + body + (unitLabel ? ` ${unitLabel}` : "");
}

function formatPt(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return sign + Math.abs(rounded).toFixed(1);
}

export function renderNightPoster(
  settlement: NightSettlementResult,
  options: NightPosterOptions,
): string {
  const palette = PALETTES[options.style] || PALETTES.light;
  const W = 750;
  const PAD = 36;
  const INNER = W - PAD * 2;
  const SCALE = 2;

  const { standings, transfers, highlights, rule } = settlement;
  const hasPotWarn = highlights.uncollectedPot > 0;
  const isPtDefault = rule.unitLabel === "pt" && rule.rate === 1;

  // Dynamic height calculation
  const headerH = 148;
  const hlH = 98;
  const potH = hasPotWarn ? 54 : 0;
  const standingsHeadH = 66;
  const rowH = 54;
  const standingsH = standingsHeadH + Math.max(1, standings.length) * rowH + 14;
  const transfersHeadH = 56;
  const transferRowH = 44;
  const transfersH =
    transfersHeadH + Math.max(1, transfers.length) * transferRowH + 20;
  const footerH = 62;
  const gaps = 22 + 20 + (hasPotWarn ? 16 : 0) + 22 + 24;
  const H = headerH + hlH + potH + standingsH + transfersH + footerH + gaps;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.scale(SCALE, SCALE);

  // 1. Flat editorial canvas background + top 4px architectural accent bar
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = palette.accent;
  ctx.fillRect(0, 0, W, 4);

  // Subtle top studio hairline rule
  let y = 30;

  // Brand emblem tile [雀]
  drawRoundRect(ctx, PAD, y + 3, 30, 34, 5);
  ctx.fillStyle = palette.tileDepth;
  ctx.fill();

  drawRoundRect(ctx, PAD, y, 30, 34, 5);
  ctx.fillStyle = palette.tileBg;
  ctx.fill();
  ctx.strokeStyle = palette.tileBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.font = `600 18px ${SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("雀", PAD + 15, y + 17.5);

  // Brand label & editorial edition tag
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.muted;
  ctx.font = `600 12px ${SANS}`;
  ctx.fillText("雀叙牌谱 · 今晚战报", PAD + 42, y + 14);

  const sessionTitle = options.sessionTitle || "今晚合算";
  const dateLabel = options.dateLabel || localStamp().slice(0, 10);
  ctx.fillStyle = palette.ink;
  ctx.font = `700 24px ${SANS}`;
  ctx.fillText(
    fitText(ctx, `${sessionTitle} · ${dateLabel}`, INNER - 230),
    PAD + 42,
    y + 42,
  );

  // Right-aligned rule pill & table summary
  const pillText =
    rule.presetId === "raw"
      ? `${rule.ruleTag} · ${rule.rateTag}`
      : `${rule.ruleTag} · ${rule.rateTag}`;
  ctx.font = `600 12px ${SANS}`;
  const pillW = Math.min(240, ctx.measureText(pillText).width + 24);
  drawRoundRect(ctx, W - PAD - pillW, y + 2, pillW, 28, 6);
  ctx.fillStyle = palette.accentSoft;
  ctx.fill();
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, pillText, pillW - 16), W - PAD - pillW / 2, y + 16);

  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.muted;
  ctx.font = `500 12.5px ${MONO}`;
  ctx.fillText(
    `${highlights.totalGames} 场 · ${highlights.totalHands} 局 · ${standings.length} 位牌友`,
    W - PAD,
    y + 50,
  );

  // Divider under header
  y += 74;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();

  // 2. Highlight Strip (3 flat editorial cells)
  y += 22;
  const colW = (INNER - 24) / 3;
  const hlItems = [
    {
      label: "今晚 MVP",
      name: highlights.mvp ? highlights.mvp.name : "—",
      metric: highlights.mvp
        ? formatVal(
            highlights.mvp.finalValue,
            isPtDefault,
            rule.unitLabel,
            true,
          )
        : "—",
      tone:
        highlights.mvp && highlights.mvp.finalValue > 0
          ? palette.positive
          : palette.ink,
    },
    {
      label: "单场最高",
      name: highlights.biggestTable ? highlights.biggestTable.name : "—",
      metric: highlights.biggestTable
        ? `${highlights.biggestTable.score.toLocaleString()} 点`
        : "—",
      tone: palette.accent,
    },
    {
      label: "最多一位",
      name: highlights.mostFirsts ? highlights.mostFirsts.name : "—",
      metric: highlights.mostFirsts
        ? `${highlights.mostFirsts.firsts} 次一位 / ${highlights.mostFirsts.games} 场`
        : "—",
      tone: palette.ink,
    },
  ];

  hlItems.forEach((item, idx) => {
    const cx = PAD + idx * (colW + 12);
    drawRoundRect(ctx, cx, y, colW, hlH, 8);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = palette.muted;
    ctx.font = `500 11.5px ${SANS}`;
    ctx.fillText(item.label, cx + 16, y + 26);

    ctx.fillStyle = palette.ink;
    ctx.font = `700 18px ${SANS}`;
    ctx.fillText(fitText(ctx, item.name, colW - 32), cx + 16, y + 55);

    ctx.fillStyle = item.tone;
    ctx.font = `600 14px ${MONO}`;
    ctx.fillText(fitText(ctx, item.metric, colW - 32), cx + 16, y + 80);
  });

  y += hlH + 20;

  // Optional uncollected pot warning
  if (hasPotWarn) {
    drawRoundRect(ctx, PAD, y, INNER, potH, 6);
    ctx.fillStyle = palette.warnBg;
    ctx.fill();
    ctx.strokeStyle = palette.negative;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.warnInk;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `500 13px ${SANS}`;
    ctx.fillText(
      `提示：本场次含未领立直供托 ${highlights.uncollectedPot.toLocaleString()} 点（${Math.round(highlights.uncollectedPot / 1000)} 根），总和存在供托差额。`,
      PAD + 16,
      y + potH / 2,
    );
    y += potH + 16;
  }

  // 3. Standings Table
  drawRoundRect(ctx, PAD, y, INNER, standingsH, 8);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.ink;
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText("总战绩排行", PAD + 18, y + 28);

  // Table column headers
  const colRankX = PAD + 20;
  const colNameX = PAD + 68;
  const colGamesX = PAD + 275;
  const colRawX = PAD + 415;
  const colUmaX = PAD + 518;
  const colNetX = W - PAD - 20;

  const headerY = y + 54;
  ctx.fillStyle = palette.muted;
  ctx.font = `500 11.5px ${SANS}`;
  ctx.textAlign = "left";
  ctx.fillText("顺位", colRankX, headerY);
  ctx.fillText("牌友", colNameX, headerY);
  ctx.textAlign = "center";
  ctx.fillText("场次 · 一位", colGamesX, headerY);
  ctx.textAlign = "right";
  ctx.fillText("素点", colRawX, headerY);
  ctx.fillText("马点", colUmaX, headerY);
  ctx.fillText("最终净值", colNetX, headerY);

  ctx.strokeStyle = palette.line;
  ctx.beginPath();
  ctx.moveTo(PAD + 14, y + standingsHeadH);
  ctx.lineTo(W - PAD - 14, y + standingsHeadH);
  ctx.stroke();

  let rowY = y + standingsHeadH;
  if (!standings.length) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.muted;
    ctx.font = `400 14px ${SANS}`;
    ctx.fillText("暂无可结算牌局", W / 2, rowY + rowH / 2);
  } else {
    standings.forEach((s, i) => {
      const midY = rowY + rowH / 2;
      if (i > 0) {
        ctx.strokeStyle = palette.line;
        ctx.beginPath();
        ctx.moveTo(PAD + 14, rowY);
        ctx.lineTo(W - PAD - 14, rowY);
        ctx.stroke();
      }

      // Rank badge
      drawRoundRect(ctx, colRankX, midY - 13, 28, 26, 5);
      if (i === 0) {
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.fillStyle = palette.accentInk;
      } else {
        ctx.fillStyle = palette.surfaceAlt;
        ctx.fill();
        ctx.strokeStyle = palette.lineStrong;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.muted;
      }
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), colRankX + 14, midY + 0.5);

      // Player name
      ctx.textAlign = "left";
      ctx.fillStyle = palette.ink;
      ctx.font = `600 15.5px ${SANS}`;
      ctx.fillText(fitText(ctx, s.name, 148), colNameX, midY + 0.5);

      // Games / firsts
      ctx.textAlign = "center";
      ctx.fillStyle = palette.muted;
      ctx.font = `500 13px ${MONO}`;
      ctx.fillText(`${s.games}场 · ${s.firsts}一`, colGamesX, midY + 0.5);

      // Raw pt
      ctx.textAlign = "right";
      ctx.fillStyle =
        s.rawPt > 0
          ? palette.positive
          : s.rawPt < 0
            ? palette.negative
            : palette.muted;
      ctx.font = `500 13.5px ${MONO}`;
      ctx.fillText(formatPt(s.rawPt), colRawX, midY + 0.5);

      // Uma pt
      ctx.fillStyle =
        s.umaPt > 0
          ? palette.positive
          : s.umaPt < 0
            ? palette.negative
            : palette.muted;
      ctx.fillText(formatPt(s.umaPt), colUmaX, midY + 0.5);

      // Final net value
      ctx.fillStyle =
        s.finalValue > 0
          ? palette.positive
          : s.finalValue < 0
            ? palette.negative
            : palette.ink;
      ctx.font = `700 16px ${MONO}`;
      ctx.fillText(
        formatVal(s.finalValue, isPtDefault, rule.unitLabel, true),
        colNetX,
        midY + 0.5,
      );

      rowY += rowH;
    });
  }

  y += standingsH + 22;

  // 4. Minimum-Transfer Settlement Box
  drawRoundRect(ctx, PAD, y, INNER, transfersH, 8);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.ink;
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText("结账方案 · 最少转账", PAD + 18, y + 32);

  ctx.textAlign = "right";
  ctx.fillStyle = palette.accent;
  ctx.font = `600 12.5px ${MONO}`;
  ctx.fillText(
    transfers.length ? `仅需 ${transfers.length} 笔` : "0 笔转账",
    W - PAD - 18,
    y + 32,
  );

  ctx.strokeStyle = palette.line;
  ctx.beginPath();
  ctx.moveTo(PAD + 14, y + transfersHeadH - 8);
  ctx.lineTo(W - PAD - 14, y + transfersHeadH - 8);
  ctx.stroke();

  let ty = y + transfersHeadH;
  if (!transfers.length) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = palette.muted;
    ctx.font = `500 14px ${SANS}`;
    ctx.fillText("全员平账，无需转账", W / 2, ty + transferRowH / 2);
  } else {
    transfers.forEach((t, i) => {
      const midY = ty + transferRowH / 2;
      if (i > 0) {
        ctx.strokeStyle = palette.line;
        ctx.beginPath();
        ctx.moveTo(PAD + 18, ty);
        ctx.lineTo(W - PAD - 18, ty);
        ctx.stroke();
      }

      // From -> To
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = palette.ink;
      ctx.font = `600 14.5px ${SANS}`;
      const fromText = fitText(ctx, t.from, 160);
      ctx.fillText(fromText, PAD + 22, midY);
      const fromW = ctx.measureText(fromText).width;

      ctx.fillStyle = palette.accent;
      ctx.font = `700 15px ${MONO}`;
      ctx.fillText("→", PAD + 22 + fromW + 14, midY);

      ctx.fillStyle = palette.ink;
      ctx.font = `600 14.5px ${SANS}`;
      ctx.fillText(fitText(ctx, t.to, 180), PAD + 22 + fromW + 38, midY);

      // Amount
      ctx.textAlign = "right";
      ctx.fillStyle = palette.accent;
      ctx.font = `700 16px ${MONO}`;
      ctx.fillText(
        formatVal(t.amount, isPtDefault, rule.unitLabel, false),
        W - PAD - 22,
        midY,
      );

      ty += transferRowH;
    });
  }

  // 5. Footer
  const footerY = H - 24;
  ctx.strokeStyle = palette.line;
  ctx.beginPath();
  ctx.moveTo(PAD, footerY - 26);
  ctx.lineTo(W - PAD, footerY - 26);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.muted;
  ctx.font = `500 11.5px ${SANS}`;
  ctx.fillText("雀叙牌谱 · 线下立直麻将记分与复盘", PAD, footerY);

  ctx.textAlign = "right";
  ctx.font = `500 11.5px ${MONO}`;
  ctx.fillText(`生成于 ${localStamp()}`, W - PAD, footerY);

  return canvas.toDataURL("image/png");
}
