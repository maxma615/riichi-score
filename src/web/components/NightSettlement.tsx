import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { localStamp, type GameRow } from "../../score-history.js";
import {
  UMA_PRESETS,
  groupNightSessions,
  settleNightGames,
  type UmaPresetId,
} from "../../night-settlement.js";
import { toneClass, type PastGame } from "../types";
import { renderNightPoster, type PosterStyle } from "../utils/nightPoster";

interface NightSettlementProps {
  allGames: PastGame[];
  filteredGames: GameRow[];
}

type SelectionMode = "session" | "filtered" | "custom";

interface RatePreset {
  id: string;
  label: string;
  rate: number;
  unitLabel: string;
}

const RATE_PRESETS: RatePreset[] = [
  { id: "pt", label: "素点 (pt)", rate: 1, unitLabel: "pt" },
  { id: "x1", label: "×1", rate: 1, unitLabel: "" },
  { id: "x2", label: "×2", rate: 2, unitLabel: "" },
  { id: "x5", label: "×5", rate: 5, unitLabel: "" },
  { id: "x10", label: "×10", rate: 10, unitLabel: "" },
];

function formatFinal(
  value: number,
  isPtDefault: boolean,
  unitLabel: string,
  showSign: boolean,
): string {
  const abs = Math.abs(value);
  const body = isPtDefault
    ? abs.toFixed(1)
    : Number.isInteger(Math.round(abs * 100) / 100)
      ? String(Math.round(abs))
      : abs.toFixed(2).replace(/0$/, "");
  const sign = showSign ? (value > 0 ? "+" : value < 0 ? "-" : "") : "";
  return sign + body + (unitLabel ? ` ${unitLabel}` : "");
}

function formatPt(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  return sign + Math.abs(rounded).toFixed(1);
}

function isCurrentThemeDark(): boolean {
  const theme = document.documentElement.dataset.theme || "gemini";
  return theme === "mleague" || theme === "linear" || theme === "supabase";
}

export function NightSettlement({
  allGames,
  filteredGames,
}: NightSettlementProps) {
  const sessions = useMemo(() => groupNightSessions(allGames), [allGames]);

  const [mode, setMode] = useState<SelectionMode>("session");
  const [selectedSessionKey, setSelectedSessionKey] = useState<string>("");
  const [customIds, setCustomIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Rule preset (default: "raw" — 纯素点)
  const [presetId, setPresetId] = useState<UmaPresetId>("raw");
  const [customU1, setCustomU1] = useState<number>(15);
  const [customU2, setCustomU2] = useState<number>(5);
  const [customOka, setCustomOka] = useState<boolean>(false);

  // Rate multiplier
  const [rateId, setRateId] = useState<string>("pt");

  // Copy & Poster UI state
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [posterOpen, setPosterOpen] = useState<boolean>(false);
  const [posterStyle, setPosterStyle] = useState<PosterStyle>(() =>
    isCurrentThemeDark() ? "dark" : "light",
  );
  const [posterUrl, setPosterUrl] = useState<string>("");

  const activeSession = useMemo(() => {
    if (!sessions.length) return null;
    if (selectedSessionKey) {
      const found = sessions.find((s) => s.key === selectedSessionKey);
      if (found) return found;
    }
    return sessions[0];
  }, [sessions, selectedSessionKey]);

  const activeGames = useMemo(() => {
    if (mode === "filtered") return filteredGames;
    if (mode === "custom") {
      const idSet = new Set(customIds);
      return allGames.filter((g) => idSet.has(g.id));
    }
    return activeSession ? activeSession.games : [];
  }, [mode, filteredGames, customIds, allGames, activeSession]);

  const activeRate = useMemo(
    () => RATE_PRESETS.find((r) => r.id === rateId) || RATE_PRESETS[0],
    [rateId],
  );

  const settlement = useMemo(
    () =>
      settleNightGames(activeGames, {
        presetId,
        customUma4: [customU1, customU2, -customU2, -customU1],
        customUma3: [customU1, 0, -customU1],
        oka: presetId === "custom" ? customOka : undefined,
        rate: activeRate.rate,
        unitLabel: activeRate.unitLabel,
      }),
    [activeGames, presetId, customU1, customU2, customOka, activeRate],
  );

  const sessionMeta = useMemo(() => {
    if (mode === "filtered") {
      return {
        title: "筛选场次合算",
        dateLabel: localStamp().slice(0, 10),
      };
    }
    if (mode === "custom") {
      return {
        title: `自选 ${activeGames.length} 场合算`,
        dateLabel: localStamp().slice(0, 10),
      };
    }
    return {
      title: activeSession?.label || "今晚合算",
      dateLabel: activeSession?.date || localStamp().slice(0, 10),
    };
  }, [mode, activeGames.length, activeSession]);

  useEffect(() => {
    if (!posterOpen) return;
    const url = renderNightPoster(settlement, {
      style: posterStyle,
      sessionTitle: sessionMeta.title,
      dateLabel: sessionMeta.dateLabel,
    });
    setPosterUrl(url);
  }, [posterOpen, posterStyle, settlement, sessionMeta]);

  useEffect(() => {
    if (!posterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPosterOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [posterOpen]);

  const isPtDefault =
    settlement.rule.unitLabel === "pt" && settlement.rule.rate === 1;

  const openCustomPicker = () => {
    if (!pickerOpen && mode !== "custom") {
      setCustomIds(activeGames.map((g) => g.id));
    }
    setPickerOpen((v) => !v);
  };

  const toggleCustomGame = (id: string) => {
    setMode("custom");
    setCustomIds((prev) => {
      const base = mode === "custom" ? prev : activeGames.map((g) => g.id);
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  };

  const handleCopy = async () => {
    if (!settlement.shareText) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(settlement.shareText);
        setCopyStatus("已复制账单，可直接粘贴到微信群");
      } else {
        setCopyStatus("当前浏览器不支持一键复制，可生成战报长图保存");
      }
    } catch {
      setCopyStatus("复制受限，可点击「生成战报长图」保存图片");
    }
  };

  const handleOpenPoster = () => {
    setPosterStyle(isCurrentThemeDark() ? "dark" : "light");
    setPosterOpen(true);
  };

  const selectedIdSet = useMemo(
    () => new Set(activeGames.map((g) => g.id)),
    [activeGames],
  );

  if (!allGames.length) {
    return (
      <p className="empty">
        还没有牌桌记录。开桌记完几场后，这里可一键合算全晚战绩与最少转账方案。
      </p>
    );
  }

  const { standings, transfers, highlights } = settlement;
  const posterFilename = `雀叙战报-${sessionMeta.dateLabel}-${posterStyle === "dark" ? "黑金" : "浅白"}.png`;

  return (
    <div className="night-settle">
      {/* 1. Night Session Selector */}
      <div className="ns-section">
        <div className="ns-head">
          <span className="ns-label">选择晚场</span>
          <small className="ns-meta">按凌晨 05:00 自动归组同晚牌桌</small>
        </div>
        <div className="ns-pills" role="group" aria-label="晚场快捷选择">
          {sessions.slice(0, 6).map((s) => {
            const pressed = mode === "session" && activeSession?.key === s.key;
            return (
              <button
                key={s.key}
                type="button"
                className="ns-pill"
                data-night-session={s.key}
                aria-pressed={pressed}
                onClick={() => {
                  setMode("session");
                  setSelectedSessionKey(s.key);
                  setPickerOpen(false);
                }}
              >
                <span>{s.label}</span>
                <small>{s.games.length}场</small>
              </button>
            );
          })}
          <button
            type="button"
            className="ns-pill"
            data-night-session="filtered"
            aria-pressed={mode === "filtered"}
            onClick={() => {
              setMode("filtered");
              setPickerOpen(false);
            }}
          >
            <span>当前筛选全部</span>
            <small>{filteredGames.length}场</small>
          </button>
          <button
            type="button"
            className="ns-pill ns-pill-toggle"
            data-night-custom-toggle=""
            aria-expanded={pickerOpen}
            aria-pressed={mode === "custom"}
            onClick={openCustomPicker}
          >
            <Layers className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>自选场次 (已选 {activeGames.length} 场)</span>
            {pickerOpen ? (
              <ChevronUp className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <ChevronDown
                className="vis-ico"
                strokeWidth={1.6}
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {pickerOpen && (
          <div className="ns-game-picker" aria-label="自选牌桌列表">
            <div className="ns-picker-bar">
              <small>点击切换计入合算的场次（已选 {activeGames.length} 场）</small>
              <div className="ns-picker-actions">
                <button
                  type="button"
                  className="ns-mini-btn"
                  onClick={() => {
                    setMode("custom");
                    setCustomIds(allGames.slice(0, 12).map((g) => g.id));
                  }}
                >
                  全选近12场
                </button>
                <button
                  type="button"
                  className="ns-mini-btn"
                  onClick={() => {
                    setMode("custom");
                    setCustomIds([]);
                  }}
                >
                  清空
                </button>
              </div>
            </div>
            <div className="ns-picker-list">
              {allGames.slice(0, 20).map((g) => {
                const picked = selectedIdSet.has(g.id);
                const stamp = localStamp(g.updatedAt ?? g.createdAt ?? null);
                const label = stamp ? stamp.slice(5) : "时间未知";
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`ns-pick-row${picked ? " is-picked" : ""}`}
                    aria-pressed={picked}
                    onClick={() => toggleCustomGame(g.id)}
                  >
                    <span className="ns-check-mark" aria-hidden="true">
                      {picked ? <Check strokeWidth={2.2} /> : null}
                    </span>
                    <span className="ns-pick-info">
                      <b>
                        {label} · {g.players === 3 ? "三麻" : "四麻"} · {g.hands}局
                      </b>
                      <small>{(g.names || []).join(" / ")}</small>
                    </span>
                    <span className="ns-pick-state">
                      {g.finished ? "已结" : "进行中"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Rule Preset Bar & Rate Chips */}
      <div className="ns-section">
        <div className="ns-head">
          <span className="ns-label">马点规则</span>
          <small className="ns-meta">
            {settlement.rule.oka ? "含返点（四麻3万/三麻4万）" : "无返点"}
          </small>
        </div>
        <div className="ns-presets" role="group" aria-label="马点规则预设">
          {UMA_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ns-preset-btn"
              data-uma-preset={p.id}
              aria-pressed={presetId === p.id}
              onClick={() => setPresetId(p.id as UmaPresetId)}
            >
              <span>{p.name}</span>
              <small>{p.note}</small>
            </button>
          ))}
        </div>

        {presetId === "custom" && (
          <div className="ns-custom-uma" aria-label="自定义马点与返点">
            <div className="ns-stepper">
              <span className="ns-stepper-label">
                1位 / 末位
                <small>
                  +{customU1} / -{customU1}
                </small>
              </span>
              <div className="ns-stepper-controls">
                <button
                  type="button"
                  aria-label="减少一位马点"
                  disabled={customU1 <= 0}
                  onClick={() => {
                    const next = Math.max(0, customU1 - 5);
                    setCustomU1(next);
                    if (customU2 > next) setCustomU2(next);
                  }}
                >
                  <Minus className="vis-ico" strokeWidth={1.8} />
                </button>
                <b>{customU1}</b>
                <button
                  type="button"
                  aria-label="增加一位马点"
                  disabled={customU1 >= 100}
                  onClick={() => setCustomU1((v) => Math.min(100, v + 5))}
                >
                  <Plus className="vis-ico" strokeWidth={1.8} />
                </button>
              </div>
            </div>

            <div className="ns-stepper">
              <span className="ns-stepper-label">
                2位 / 3位（四麻）
                <small>
                  +{customU2} / -{customU2}
                </small>
              </span>
              <div className="ns-stepper-controls">
                <button
                  type="button"
                  aria-label="减少二位马点"
                  disabled={customU2 <= 0}
                  onClick={() => setCustomU2((v) => Math.max(0, v - 5))}
                >
                  <Minus className="vis-ico" strokeWidth={1.8} />
                </button>
                <b>{customU2}</b>
                <button
                  type="button"
                  aria-label="增加二位马点"
                  disabled={customU2 >= customU1}
                  onClick={() =>
                    setCustomU2((v) => Math.min(customU1, v + 5))
                  }
                >
                  <Plus className="vis-ico" strokeWidth={1.8} />
                </button>
              </div>
            </div>

            <button
              type="button"
              className="ns-oka-toggle"
              aria-pressed={customOka}
              onClick={() => setCustomOka((v) => !v)}
            >
              <span>返点 Oka</span>
              <b>{customOka ? "开启 (+20/+15)" : "关闭"}</b>
            </button>
          </div>
        )}

        <div className="ns-rate-row">
          <span className="ns-label">倍率</span>
          <div className="ns-rate-chips" role="group" aria-label="结算倍率">
            {RATE_PRESETS.map((r) => (
              <button
                key={r.id}
                type="button"
                className="ns-rate-chip"
                data-rate-chip={r.id}
                aria-pressed={rateId === r.id}
                onClick={() => setRateId(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Settlement Result */}
      {!standings.length ? (
        <p className="empty">
          所选范围内暂无已动点的牌局。可切换其他晚场或点击「当前筛选全部」。
        </p>
      ) : (
        <>
          {/* Highlights Strip */}
          <div className="ns-highlights">
            <div className="ns-hl-cell">
              <small>
                <Trophy className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>今晚 MVP</span>
              </small>
              <b>{highlights.mvp?.name || "—"}</b>
              <span className={toneClass(highlights.mvp?.finalValue || 0)}>
                {highlights.mvp
                  ? formatFinal(
                      highlights.mvp.finalValue,
                      isPtDefault,
                      settlement.rule.unitLabel,
                      true,
                    )
                  : "—"}
              </span>
            </div>
            <div className="ns-hl-cell">
              <small>单场最高</small>
              <b>{highlights.biggestTable?.name || "—"}</b>
              <span className="ns-accent-val">
                {highlights.biggestTable
                  ? `${highlights.biggestTable.score.toLocaleString()} 点`
                  : "—"}
              </span>
            </div>
            <div className="ns-hl-cell">
              <small>最多一位</small>
              <b>{highlights.mostFirsts?.name || "—"}</b>
              <span className="muted">
                {highlights.mostFirsts
                  ? `${highlights.mostFirsts.firsts} 次 / ${highlights.mostFirsts.games} 场`
                  : "—"}
              </span>
            </div>
          </div>

          {highlights.uncollectedPot > 0 && (
            <div className="ns-pot-warning" role="status">
              <AlertTriangle
                className="vis-ico"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <span>
                含未领立直供托{" "}
                <b>{highlights.uncollectedPot.toLocaleString()} 点</b>（
                {Math.round(highlights.uncollectedPot / 1000)} 根），桌内总和存在供托差额。
              </span>
            </div>
          )}

          {/* Standings Table */}
          <div className="ns-table-wrap">
            <div className="ns-head">
              <span className="ns-label">
                总战绩排行 · {highlights.totalGames} 场 {highlights.totalHands} 局
              </span>
              {highlights.bustCount > 0 && (
                <small className="ns-meta">含击飞 {highlights.bustCount} 人次</small>
              )}
            </div>
            <div className="ns-table-scroll">
              <table className="ns-table">
                <thead>
                  <tr>
                    <th>顺位</th>
                    <th>牌友</th>
                    <th>场/一</th>
                    <th>素点</th>
                    <th>马点</th>
                    <th>最终净值</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((s, idx) => (
                    <tr key={s.name}>
                      <td>
                        <span className={`ns-rank${idx === 0 ? " is-first" : ""}`}>
                          {idx + 1}
                        </span>
                      </td>
                      <td className="ns-name">{s.name}</td>
                      <td className="ns-mono muted">
                        {s.games}/{s.firsts}
                      </td>
                      <td className={`ns-mono ${toneClass(s.rawPt)}`}>
                        {formatPt(s.rawPt)}
                      </td>
                      <td className={`ns-mono ${toneClass(s.umaPt)}`}>
                        {formatPt(s.umaPt)}
                      </td>
                      <td className={`ns-mono ns-final ${toneClass(s.finalValue)}`}>
                        {formatFinal(
                          s.finalValue,
                          isPtDefault,
                          settlement.rule.unitLabel,
                          true,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Minimum Transfers */}
          <div className="ns-transfers">
            <div className="ns-head">
              <span className="ns-label">结账方案 · 最少转账</span>
              <small className="ns-meta">
                {transfers.length ? `共 ${transfers.length} 笔` : "无需转账"}
              </small>
            </div>
            {transfers.length ? (
              <div className="ns-transfer-list">
                {transfers.map((t, i) => (
                  <div key={`${t.from}-${t.to}-${i}`} className="ns-transfer-row">
                    <span className="ns-transfer-pair">
                      <b>{t.from}</b>
                      <ArrowRight
                        className="vis-ico ns-arrow"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <b>{t.to}</b>
                    </span>
                    <strong className="ns-transfer-amt">
                      {formatFinal(
                        t.amount,
                        isPtDefault,
                        settlement.rule.unitLabel,
                        false,
                      )}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="ns-even-note">全员平账，无需转账。</p>
            )}

            <div className="ns-actions">
              <button
                type="button"
                id="copy-night-bill"
                onClick={() => void handleCopy()}
              >
                <Copy className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                <span>复制账单</span>
              </button>
              <button
                type="button"
                id="generate-night-poster"
                className="primary"
                onClick={handleOpenPoster}
              >
                <ImageIcon
                  className="vis-ico"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span>生成战报长图</span>
              </button>
            </div>
            {copyStatus && (
              <p className="ns-copy-status" role="status">
                {copyStatus}
              </p>
            )}
          </div>
        </>
      )}

      {/* Poster Preview Modal Overlay */}
      {posterOpen && (
        <div
          className="ns-poster-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="今晚战报长图预览"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPosterOpen(false);
          }}
        >
          <div className="ns-poster-dialog">
            <div className="ns-poster-head">
              <h3>战报长图预览</h3>
              <button
                type="button"
                className="ns-poster-close"
                aria-label="关闭预览"
                onClick={() => setPosterOpen(false)}
              >
                <X strokeWidth={1.8} />
              </button>
            </div>

            <div className="ns-poster-styles" role="group" aria-label="战报风格">
              <button
                type="button"
                data-poster-style="light"
                aria-pressed={posterStyle === "light"}
                onClick={() => setPosterStyle("light")}
              >
                浅白战报
              </button>
              <button
                type="button"
                data-poster-style="dark"
                aria-pressed={posterStyle === "dark"}
                onClick={() => setPosterStyle("dark")}
              >
                M-League 黑金
              </button>
            </div>

            <div className="ns-poster-stage">
              {posterUrl ? (
                <img
                  src={posterUrl}
                  alt="今晚战报长图预览"
                  className="ns-poster-img"
                />
              ) : (
                <p className="muted">正在绘制战报长图…</p>
              )}
            </div>

            <div className="ns-poster-footer">
              <button type="button" onClick={() => setPosterOpen(false)}>
                关闭
              </button>
              <a
                href={posterUrl || "#"}
                download={posterFilename}
                className="primary ns-download-link"
                id="download-night-poster"
              >
                <Download
                  className="vis-ico"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <span>下载 PNG 长图</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
