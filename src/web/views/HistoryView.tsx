import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Filter,
  Receipt,
  Search,
  Shield,
  Sword,
  Target,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  gameRows,
  groupResult,
  localStamp,
  reviewModel,
  signed,
  type GameRow,
  type RankPack,
  type ReviewPoint,
} from "../../score-history.js";
import {
  buildPeerProfile,
  computeActivityCalendar,
  computePeerMatrix,
  computeSixAxisRadar,
} from "../../stats-analytics.js";
import {
  toneClass,
  type AnalysisTab,
  type HistoryFilters,
  type PastGame,
  type PeerSort,
  type RangeKey,
  type User,
} from "../types";
import { AccountNameForm } from "../components/AccountNameForm";
import { ActivityHeatmap } from "../components/ActivityHeatmap";
import { NightSettlement } from "../components/NightSettlement";
import { PeerMatrix } from "../components/PeerMatrix";
import { RadarChart } from "../components/RadarChart";
import { TrendChart, type TrendPoint } from "../components/TrendChart";
import {
  RankDonutSvg,
  RiichiStickSvg,
  TableModeSvg,
  WindTile,
} from "../components/Visuals";

const currentMonth = () => localStamp().slice(0, 7);

function parseRatePct(text: string): number | null {
  const m = String(text ?? "").match(/(\d+(?:\.\d+)?)%/);
  return m ? Math.min(100, Math.max(0, Number(m[1]))) : null;
}

function RankBlock({ title, pack }: { title: string; pack: RankPack }) {
  if (!pack.total) return null;
  return (
    <div className="rank-section">
      <div className="rank-visual-row">
        <RankDonutSvg bars={pack.bars} avg={pack.avg} />
        <div className="rank-detail-col">
          <div className="rank-head">
            <span>
              {title}（{pack.total} 场）
            </span>
            <span>
              一位 <b>{pack.firstRate}</b> · 连对 <b>{pack.top2Rate}</b> · 避末{" "}
              <b>{pack.lastAvoidRate}</b>
            </span>
          </div>
          <div className="rank-bar-track">
            {pack.bars.map((b) =>
              b.count ? (
                <span
                  key={b.place}
                  className={`rank-seg-${b.place}`}
                  style={{ width: `${b.pct}%` }}
                  title={`${b.label} ${b.count}场 (${b.pct}%)`}
                />
              ) : null,
            )}
          </div>
          <div className="rank-legend">
            {pack.bars.map((b) => (
              <span key={b.place}>
                <i className={`rank-seg-${b.place}`} />
                {b.label} <b>{b.count}</b> ({b.pct}%)
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function HistoryGameButton({
  g,
  onClick,
}: {
  g: GameRow;
  onClick: () => void;
}) {
  const lengthLabel = g.rounds === 1 ? "东风" : g.rounds === 2 ? "半庄" : "";
  const curYear = currentMonth().slice(0, 4);
  const dateLabel = g.date.startsWith(curYear) ? g.date.slice(5) : g.date;
  return (
    <button
      type="button"
      className="history-game"
      data-history-room={g.id}
      data-live={String(!g.finished)}
      onClick={onClick}
    >
      <span className={`place ${g.rank === 1 ? "first" : ""}`}>
        {g.rank ? `${g.rank}位` : g.finished ? "结束" : "查看"}
      </span>
      <span className="game-copy">
        <span className="game-time" title={g.state}>
          {`${dateLabel} ${g.time}　${g.players === 3 ? "三麻" : "四麻"}${lengthLabel ? "·" + lengthLabel : ""} · ${g.hands}局${g.penalties ? " · 罚付" + g.penalties + "次" : ""} · ${g.state.split(" · ")[0]}`}
          {g.reviewCount > 0 && (
            <b className="negative"> · 待核对 {g.reviewCount} 局</b>
          )}
        </span>
        <span className="names" title={g.namesText}>
          {g.namesText}
        </span>
      </span>
      <strong className={toneClass(g.net)}>{g.netText}</strong>
      <span className="chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

function PlayLineButton({
  v,
  range,
  onClick,
}: {
  v: ReviewPoint;
  range: RangeKey;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="play-line"
      data-history-room={v.id}
      data-index={v.index ?? undefined}
      onClick={onClick}
    >
      <span>
        {v.label}
        <small>{range === "all" ? v.at.slice(0, 10) : v.at.slice(5)}</small>
      </span>
      <span>
        <b>{v.title}</b>
        <small>{v.note}</small>
      </span>
      <span>
        <b className={toneClass(v.delta)}>{v.change}</b>
        <small>累计 {v.total}</small>
      </span>
    </button>
  );
}

interface HistoryViewProps {
  active: boolean;
  user: User | null;
  games: PastGame[];
  filters: HistoryFilters;
  onUpdateFilters: (patch: Partial<HistoryFilters>, resetLimit?: boolean) => void;
  onOpenMonthPicker: (months: string[]) => void;
  onOpenReview: (roomId: string, handIndex?: number | null) => void;
  onGoHome: () => void;
  onAccountChanged: (profile: User) => Promise<void>;
}

export function HistoryView({
  active,
  user,
  games,
  filters,
  onUpdateFilters,
  onOpenMonthPicker,
  onOpenReview,
  onGoHome,
  onAccountChanged,
}: HistoryViewProps) {
  const [radarCompare, setRadarCompare] = useState<string>("avg");
  const [selectedPeer, setSelectedPeer] = useState<string>("");

  const topPeers = useMemo(() => {
    const freq = new Map<string, number>();
    for (const g of games) {
      (g.names || []).forEach((name, idx) => {
        if (idx === g.mySeat || !name || name === "空位") return;
        freq.set(name, (freq.get(name) || 0) + 1);
      });
    }
    return [...freq.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([name]) => name);
  }, [games]);

  const rows = useMemo(() => {
    const days =
      filters.range === "30d" ? 30 : filters.range === "90d" ? 90 : 0;
    return gameRows(games, {
      ...filters,
      month: filters.range === "month" ? filters.month : "",
      days,
      date: filters.date,
    });
  }, [games, filters]);

  const calendarGames = useMemo(
    () =>
      gameRows(games, {
        query: filters.query,
        players: filters.players,
        rounds: filters.rounds,
        status: filters.status,
        month: "",
        days: 0,
        date: "",
      }),
    [games, filters.query, filters.players, filters.rounds, filters.status],
  );

  const activityCalendar = useMemo(
    () => computeActivityCalendar(calendarGames, { weeks: 20 }),
    [calendarGames],
  );

  const model = useMemo(
    () => reviewModel(rows, filters.byHand, filters.focus),
    [rows, filters.byHand, filters.focus],
  );

  const activeRadarCompare = useMemo(() => {
    if (radarCompare === "none" || radarCompare === "avg") return radarCompare;
    const hasPeer = model.peers.some((p) => p.name === radarCompare);
    return hasPeer ? radarCompare : "avg";
  }, [radarCompare, model.peers]);

  const radarData = useMemo(
    () => computeSixAxisRadar(rows, activeRadarCompare),
    [rows, activeRadarCompare],
  );

  const peerMatrix = useMemo(
    () => computePeerMatrix(rows, user?.name || ""),
    [rows, user?.name],
  );

  const activeSelectedPeer = useMemo(() => {
    if (!selectedPeer) return "";
    return model.peers.some((p) => p.name === selectedPeer) ? selectedPeer : "";
  }, [selectedPeer, model.peers]);

  const peerProfile = useMemo(
    () =>
      activeSelectedPeer ? buildPeerProfile(rows, activeSelectedPeer) : null,
    [rows, activeSelectedPeer],
  );

  const curMonth = currentMonth();
  const curYear = curMonth.slice(0, 4);

  const trendPoints: TrendPoint[] = useMemo(
    () =>
      model.points.map((v) => ({
        x: v.x,
        y: v.y,
        delta: v.delta,
        inspectLabel: `${v.at.startsWith(curYear) ? v.at.slice(5, 10) : v.at.slice(0, 10)}  ${v.label} · ${v.title}`,
        inspectValue: v.change,
        ariaText: `${v.at} ${v.label} ${v.title} 累计${v.total}`,
      })),
    [model.points, curYear],
  );

  if (!user) {
    return (
      <>
        <div className="between page-heading guest-heading">
          <h1 className="ledger-title">战绩</h1>
        </div>
        <p className="muted guest-prompt">
          登录后查看过去的牌桌、走势与多维分析。
        </p>
        <div id="login">
          {active && <AccountNameForm onChanged={onAccountChanged} />}
        </div>
      </>
    );
  }

  const [y, m] = filters.month.split("-");
  const extras =
    (filters.query.trim() ? 1 : 0) +
    (filters.rounds ? 1 : 0) +
    (filters.status ? 1 : 0);
  const terms = filters.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const hasFilter = !!(
    filters.date ||
    filters.query.trim() ||
    filters.players ||
    filters.rounds ||
    filters.status
  );
  const summaryText = groupResult(rows);

  const selectedPointIdx = model.points.length
    ? Math.min(
        model.points.length - 1,
        Math.max(0, filters.point ?? model.points.length - 1),
      )
    : 0;
  const selectedPoint =
    !filters.compact && model.points.length
      ? model.points[selectedPointIdx]
      : null;

  const trendTotalText = selectedPoint ? selectedPoint.total : model.total;
  const trendTotalClass = toneClass(
    selectedPoint ? selectedPoint.value : model.net,
  );
  const trendScopeText = filters.compact
    ? "展开走势"
    : selectedPoint && selectedPointIdx !== model.points.length - 1
      ? `第 ${selectedPointIdx + 1}${filters.byHand ? " 笔" : " 场"} · 累计`
      : "累计净点数";

  const stepMonth = (delta: number) => {
    const nextMonth = new Date(Date.UTC(+y, +m - 1 + delta, 1))
      .toISOString()
      .slice(0, 7);
    onUpdateFilters(
      { month: nextMonth, range: "month", date: "", all: false },
      true,
    );
  };

  const openMonthDialog = () => {
    const months = [
      ...new Set([
        curMonth,
        ...games
          .map((g) => localStamp(g.updatedAt ?? null).slice(0, 7))
          .filter(Boolean),
      ]),
    ]
      .sort()
      .reverse();
    onOpenMonthPicker(months);
  };

  const rs = model.rankSummary;
  const cb = model.combat;
  const dc = cb.dealerVsChild;
  const dWin = parseRatePct(dc.dealer.winRate) ?? 0;
  const cWin = parseRatePct(dc.child.winRate) ?? 0;
  const dDeal = parseRatePct(dc.dealer.dealinRate) ?? 0;
  const cDeal = parseRatePct(dc.child.dealinRate) ?? 0;

  const sortedPeers = [...model.peers].sort((a, b) =>
    filters.peerSort === "direct"
      ? b.directNet - a.directNet || b.net - a.net
      : filters.peerSort === "hands"
        ? b.hands - a.hands || b.net - a.net
        : b.net - a.net || a.name.localeCompare(b.name),
  );
  const maxPeerAbs = Math.max(
    1,
    ...sortedPeers.map((p) => Math.abs(p.net || 0)),
  );

  const visibleEntries = filters.byHand ? model.entries : rows;
  const scopeLabel = filters.date
    ? filters.date
    : filters.range === "all"
      ? "全部"
      : filters.range === "30d"
        ? "近30天"
        : filters.range === "90d"
          ? "近90天"
          : filters.month;
  const reviewCountTables = games.filter((g) => g.reviewCount).length;

  return (
    <>
      <div className="between page-heading me-header">
        <h1 className="ledger-title">战绩</h1>
      </div>

      <section className="filter-dock" aria-label="战绩筛选">
        <div className="filter-toolbar">
          <div className="seg-group time-pills">
            {(
              [
                ["month", "按月"],
                ["30d", "近30天"],
                ["90d", "近90天"],
                ["all", "全部"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-range={val}
                aria-pressed={!filters.date && filters.range === val}
                onClick={() =>
                  onUpdateFilters(
                    { range: val, date: "", all: val === "all" },
                    true,
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className="month-nav-inline"
            id="month-nav"
            hidden={filters.range !== "month"}
          >
            <button
              type="button"
              data-step="-1"
              aria-label="上个月"
              onClick={() => stepMonth(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              id="stats-month"
              aria-label="选择月份"
              onClick={openMonthDialog}
            >
              {y}年{Number(m)}月 ⌄
            </button>
            <button
              type="button"
              data-step="1"
              aria-label="下个月"
              disabled={filters.month >= curMonth}
              onClick={() => stepMonth(1)}
            >
              ›
            </button>
          </div>
          <span className="filter-sep" aria-hidden="true" />
          <div className="seg-group players-pills">
            <button
              type="button"
              data-players="0"
              aria-pressed={filters.players === 0}
              onClick={() => onUpdateFilters({ players: 0 }, true)}
            >
              全部桌型
            </button>
            <button
              type="button"
              data-players="4"
              aria-pressed={filters.players === 4}
              onClick={() => onUpdateFilters({ players: 4 }, true)}
            >
              <TableModeSvg players={4} />
              <span>四麻</span>
            </button>
            <button
              type="button"
              data-players="3"
              aria-pressed={filters.players === 3}
              onClick={() => onUpdateFilters({ players: 3 }, true)}
            >
              <TableModeSvg players={3} />
              <span>三麻</span>
            </button>
          </div>
          <button
            type="button"
            id="refine"
            className={`filter-refine-btn${extras > 0 ? " active" : ""}`}
            aria-controls="search-tools"
            aria-expanded={filters.refine}
            onClick={() => onUpdateFilters({ refine: !filters.refine }, false)}
          >
            <Filter className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
            <span>
              {filters.refine
                ? "收起"
                : extras
                  ? `筛选 (${extras})`
                  : "更多筛选"}
            </span>
          </button>
        </div>

        <div id="search-tools" hidden={!filters.refine}>
          <div className="search-field">
            <Search strokeWidth={1.6} aria-hidden="true" />
            <input
              id="search"
              type="search"
              aria-label="搜索牌友"
              placeholder="搜牌友，多人用空格分隔"
              value={filters.query}
              onChange={(e) =>
                onUpdateFilters({ query: e.target.value }, true)
              }
            />
          </div>
          {topPeers.length > 0 && (
            <div className="peer-quick-chips">
              <small>常打牌友</small>
              {topPeers.map((name) => (
                <button
                  key={name}
                  type="button"
                  data-quick-peer={name}
                  aria-pressed={terms.includes(name.toLowerCase())}
                  onClick={() => {
                    const cur = filters.query
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean);
                    const idx = cur.findIndex(
                      (t) => t.toLowerCase() === name.toLowerCase(),
                    );
                    if (idx >= 0) cur.splice(idx, 1);
                    else cur.push(name);
                    onUpdateFilters({ query: cur.join(" ") }, true);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className="filters">
            <div className="choice-row">
              {(
                [
                  [0, "全部场长"],
                  [2, "半庄"],
                  [1, "东风"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  data-rounds={val}
                  aria-pressed={filters.rounds === val}
                  onClick={() => onUpdateFilters({ rounds: val }, true)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="choice-row">
              {(
                [
                  ["active", "未结束"],
                  ["finished", "已结束"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  data-status={val}
                  aria-pressed={filters.status === val}
                  onClick={() =>
                    onUpdateFilters(
                      { status: filters.status === val ? "" : val },
                      true,
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          id="active-filter-bar"
          className="filter-summary-bar"
          hidden={!hasFilter}
        >
          <span className="filter-summary-main">
            {filters.date && (
              <button
                type="button"
                className="date-filter-chip"
                data-clear-date=""
                onClick={() => onUpdateFilters({ date: "" }, true)}
              >
                <span>已按日期筛选：{filters.date}</span>
                <X className="vis-ico" strokeWidth={1.8} aria-hidden="true" />
              </button>
            )}
            <span id="group-result" role="status">
              {summaryText || `已筛选 · 命中 ${rows.length} 场`}
            </span>
          </span>
          <button
            type="button"
            id="clear"
            onClick={() =>
              onUpdateFilters(
                { date: "", query: "", players: 0, rounds: 0, status: "" },
                true,
              )
            }
          >
            清除筛选
          </button>
        </div>
      </section>

      <div className="review-grid">
        <aside>
          <div className="card performance">
            <div
              className="analysis-tabs"
              role="tablist"
              aria-label="战绩分析维度"
            >
              {(
                [
                  ["trend", "走势与顺位", TrendingUp],
                  ["combat", "攻防与打点", Zap],
                  ["peers", "牌友交锋", Users],
                  ["settle", "今晚合算", Receipt],
                ] as ReadonlyArray<[AnalysisTab, string, typeof TrendingUp]>
              ).map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  type="button"
                  data-atab={tabKey}
                  aria-pressed={filters.analysisTab === tabKey}
                  onClick={() =>
                    onUpdateFilters({ analysisTab: tabKey }, false)
                  }
                >
                  <Icon className="vis-ico" strokeWidth={1.6} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div id="panel-trend" hidden={filters.analysisTab !== "trend"}>
              <div className="between">
                <button
                  type="button"
                  className="trend-figure"
                  id="collapse-trend"
                  aria-controls="review-plot"
                  aria-expanded={!filters.compact}
                  onClick={() =>
                    onUpdateFilters(
                      { compact: !filters.compact, point: null },
                      false,
                    )
                  }
                >
                  <small id="trend-scope">{trendScopeText}</small>
                  <div className="trend-meta-row">
                    <strong id="trend-total" className={trendTotalClass}>
                      {trendTotalText}
                    </strong>
                    <span id="trend-avg" className="trend-sub-badge">
                      {model.tables
                        ? `${model.tables} 场 ${model.count} 局 · 场均 ${model.avgNet}`
                        : ""}
                    </span>
                  </div>
                </button>
                <div className="switch-view">
                  <button
                    type="button"
                    data-view="table"
                    aria-pressed={!filters.byHand}
                    onClick={() =>
                      onUpdateFilters({ byHand: false, focus: "" }, true)
                    }
                  >
                    逐场
                  </button>
                  <button
                    type="button"
                    data-view="hand"
                    aria-pressed={filters.byHand}
                    onClick={() =>
                      onUpdateFilters({ byHand: true, focus: "" }, true)
                    }
                  >
                    逐局
                  </button>
                </div>
              </div>

              <div id="review-plot" hidden={filters.compact}>
                {!filters.compact && (
                  <TrendChart
                    gradientId="wash"
                    ariaLabel="累计净点走势，左右方向键选取记录"
                    points={trendPoints}
                    zero={model.zero}
                    peak={model.peak}
                    low={model.low}
                    selectedIndex={selectedPointIdx}
                    onSelectIndex={(idx) =>
                      onUpdateFilters({ point: idx }, false)
                    }
                    onInspect={(idx) => {
                      const pt = model.points[idx];
                      if (pt) onOpenReview(pt.id, pt.index);
                    }}
                    inspectId="inspect-point"
                    inspectLive
                    startLabel={model.startLabel}
                    endLabel={model.endLabel}
                  />
                )}
              </div>

              <div id="rates" hidden={filters.compact}>
                {model.stats.map(([title, value, caption]) => {
                  const pct = parseRatePct(value);
                  return (
                    <div key={title}>
                      <small>{title}</small>
                      <b>{value}</b>
                      {pct !== null && (
                        <span className="micro-track">
                          <i
                            className="micro-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                      )}
                      <small>{caption}</small>
                    </div>
                  );
                })}
              </div>

              <div id="rank-bars">
                {rs.mixed ? (
                  <>
                    <RankBlock title="四麻顺位" pack={rs.p4} />
                    <RankBlock title="三麻顺位" pack={rs.p3} />
                  </>
                ) : (
                  <RankBlock
                    title={
                      rs.p3.total && !rs.p4.total ? "三麻顺位分布" : "顺位分布"
                    }
                    pack={rs.active}
                  />
                )}
              </div>

              {games.length > 0 && (
                <ActivityHeatmap
                  calendar={activityCalendar}
                  selectedDate={filters.date}
                  onSelectDate={(date) => onUpdateFilters({ date }, true)}
                />
              )}
            </div>

            <div id="panel-combat" hidden={filters.analysisTab !== "combat"}>
              {model.count ? (
                <>
                  <RadarChart
                    data={radarData}
                    compareTarget={activeRadarCompare}
                    onChangeCompare={setRadarCompare}
                  />
                  <div className="combat-block">
                    <h3>
                      <Sword
                        className="vis-ico"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      <span>进攻效率</span>
                    </h3>
                    <div className="combat-grid">
                      {cb.attack.map((x) => {
                        const pct = parseRatePct(x.value);
                        return (
                          <div key={x.label} className="combat-cell">
                            <small>{x.label}</small>
                            <b>{x.value}</b>
                            {pct !== null && (
                              <span className="micro-track">
                                <i
                                  className="micro-fill"
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            )}
                            <small>{x.sub}</small>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="combat-block">
                    <h3>
                      <Shield
                        className="vis-ico"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      <span>防守与控场</span>
                    </h3>
                    <div className="combat-grid">
                      {cb.defense.map((x) => {
                        const pct = parseRatePct(x.value);
                        return (
                          <div key={x.label} className="combat-cell">
                            <small>{x.label}</small>
                            <b>{x.value}</b>
                            {pct !== null && (
                              <span className="micro-track">
                                <i
                                  className="micro-fill"
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            )}
                            <small>{x.sub}</small>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="combat-block">
                    <h3>
                      <RiichiStickSvg />
                      <span>立直专项</span>
                    </h3>
                    <div className="combat-grid">
                      {cb.riichi.map((x) => {
                        const pct = parseRatePct(x.value);
                        return (
                          <div key={x.label} className="combat-cell">
                            <small>{x.label}</small>
                            <b>{x.value}</b>
                            {pct !== null && (
                              <span className="micro-track">
                                <i
                                  className="micro-fill"
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            )}
                            <small>{x.sub}</small>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {cb.tierTotal > 0 && (
                    <div className="combat-block">
                      <h3>和牌打点分布（{cb.tierTotal} 次）</h3>
                      <div className="tier-list">
                        {cb.tiers.map((t) => (
                          <div key={t.label} className="tier-row">
                            <span>{t.label}</span>
                            <div className="tier-track">
                              <div
                                className="tier-fill"
                                style={{ width: `${t.pct}%` }}
                              />
                            </div>
                            <span className="tier-val">
                              {t.count} ({t.pct}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {dc.hasData && (
                    <div className="combat-block">
                      <h3>庄闲表现对比</h3>
                      <div className="dealer-compare">
                        <div className="dealer-col">
                          <div className="dealer-head">
                            <WindTile wind="東" />
                            <strong>坐庄</strong>
                            <small>
                              {dc.dealer.hands} 局 · 最长 {dc.dealer.maxStreak}{" "}
                              连
                            </small>
                          </div>
                          <div className="cmp-row">
                            <span>和牌率</span>
                            <b>{dc.dealer.winRate}</b>
                            <div className="micro-track">
                              <i
                                className="micro-fill"
                                style={{ width: `${dWin}%` }}
                              />
                            </div>
                          </div>
                          <div className="cmp-row">
                            <span>放铳率</span>
                            <b>{dc.dealer.dealinRate}</b>
                            <div className="micro-track">
                              <i
                                className="micro-fill is-neg"
                                style={{ width: `${dDeal}%` }}
                              />
                            </div>
                          </div>
                          <div className="cmp-row">
                            <span>局均收支</span>
                            <b>{dc.dealer.avgDelta}</b>
                          </div>
                        </div>
                        <div className="dealer-col">
                          <div className="dealer-head">
                            <WindTile wind="南" />
                            <strong>闲家</strong>
                            <small>{dc.child.hands} 局</small>
                          </div>
                          <div className="cmp-row">
                            <span>和牌率</span>
                            <b>{dc.child.winRate}</b>
                            <div className="micro-track">
                              <i
                                className="micro-fill"
                                style={{ width: `${cWin}%` }}
                              />
                            </div>
                          </div>
                          <div className="cmp-row">
                            <span>放铳率</span>
                            <b>{dc.child.dealinRate}</b>
                            <div className="micro-track">
                              <i
                                className="micro-fill is-neg"
                                style={{ width: `${cDeal}%` }}
                              />
                            </div>
                          </div>
                          <div className="cmp-row">
                            <span>局均收支</span>
                            <b>{dc.child.avgDelta}</b>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {cb.chomboCount > 0 && (
                    <small>
                      含诈胡罚付 {cb.chomboCount} 次（净变动{" "}
                      {signed(cb.chomboNet)} 点），计入净点不计局数。
                    </small>
                  )}
                </>
              ) : (
                <p className="empty">当前筛选范围内暂无对局数据。</p>
              )}
            </div>

            <div id="panel-peers" hidden={filters.analysisTab !== "peers"}>
              {model.peers.length ? (
                <>
                  <div className="peer-highlights">
                    {(
                      [
                        [ArrowUp, "同桌带福之人", model.bestPeer, "net"],
                        [ArrowDown, "同桌带负之人", model.worstPeer, "net"],
                        [Target, "直接荣和净赚", model.preyPeer, "directNet"],
                        [Zap, "直接放铳克星", model.nemesisPeer, "directNet"],
                      ] as const
                    ).map(([Icon, label, item, field]) => (
                      <div key={label} className="peer-hl-cell">
                        <small className="hl-label">
                          <Icon
                            className="vis-ico"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                          <span>{label}</span>
                        </small>
                        {item ? (
                          <>
                            <b>{item.name}</b>
                            <span className={toneClass(item[field])}>
                              {signed(item[field])}
                            </span>
                          </>
                        ) : (
                          <>
                            <b>暂无</b>
                            <span className="muted">—</span>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="peer-sort-bar">
                    {(
                      [
                        ["net", "按同桌净点"],
                        ["direct", "按直接荣和"],
                        ["hands", "按同桌局数"],
                      ] as ReadonlyArray<[PeerSort, string]>
                    ).map(([sortKey, label]) => (
                      <button
                        key={sortKey}
                        type="button"
                        data-peer-sort={sortKey}
                        aria-pressed={filters.peerSort === sortKey}
                        onClick={() =>
                          onUpdateFilters({ peerSort: sortKey }, false)
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <small className="muted">
                    点击任意牌友查看双人交锋档案，或一键筛选共同牌桌。
                  </small>
                  <div>
                    {sortedPeers.map((p) => {
                      const barPct = Math.max(
                        4,
                        Math.round((Math.abs(p.net) / maxPeerAbs) * 100),
                      );
                      const isSelected = activeSelectedPeer === p.name;
                      return (
                        <button
                          key={p.name}
                          type="button"
                          className={`peer-row-btn${isSelected ? " is-selected" : ""}`}
                          data-filter-peer={p.name}
                          aria-pressed={isSelected}
                          onClick={() =>
                            setSelectedPeer(isSelected ? "" : p.name)
                          }
                        >
                          <span>
                            <b>{p.name}</b>
                            <small>
                              {p.tables} 场 · {p.hands} 局
                            </small>
                          </span>
                          <span className="peer-direct">
                            <span>
                              荣 {p.ronWins} : 铳 {p.ronLosses}
                            </span>
                            <span className="peer-bar-track">
                              <i
                                className={`peer-bar-fill ${p.net >= 0 ? "is-pos" : "is-neg"}`}
                                style={{ width: `${barPct}%` }}
                              />
                            </span>
                            <small className={toneClass(p.directNet)}>
                              直击 {p.directText}
                            </small>
                          </span>
                          <span className={`peer-net ${toneClass(p.net)}`}>
                            {p.netText}
                            <small>同桌净点</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <PeerMatrix
                    matrix={peerMatrix}
                    selectedPeer={activeSelectedPeer}
                    profile={peerProfile}
                    onSelectPeer={setSelectedPeer}
                    onFilterPeer={(name) =>
                      onUpdateFilters(
                        {
                          query: name,
                          date: "",
                          refine: true,
                          analysisTab: "trend",
                        },
                        true,
                      )
                    }
                  />
                </>
              ) : (
                <p className="empty">当前筛选范围内暂无同桌牌友数据。</p>
              )}
            </div>

            <div id="panel-settle" hidden={filters.analysisTab !== "settle"}>
              <NightSettlement allGames={games} filteredGames={rows} />
            </div>
          </div>
        </aside>

        <section className="card game-history">
          <div className="between log-tools">
            <h2 id="list-heading">
              {filters.byHand ? "逐局记录" : "对局历史记录"}
            </h2>
            <small id="count" role="status">
              {filters.byHand
                ? `${scopeLabel} · ${visibleEntries.length} 条`
                : `${scopeLabel} · ${rows.length} 场`}
            </small>
          </div>

          <div id="focus-plays" hidden={!filters.byHand}>
            {(
              [
                ["", "全部"],
                ["win", "和牌"],
                ["loss", "放铳"],
                ["paid", "被自摸"],
                ["reach", "立直"],
                ["mangan", "满贯+"],
                ["draw", "流局"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-focus={val}
                aria-pressed={filters.focus === val}
                onClick={() => onUpdateFilters({ focus: val }, true)}
              >
                {label}
              </button>
            ))}
          </div>

          {reviewCountTables > 0 && (
            <button
              type="button"
              id="review"
              className="warning"
              data-status="review"
              aria-pressed={filters.status === "review"}
              onClick={() => {
                if (filters.status !== "review") {
                  onUpdateFilters(
                    {
                      range: "all",
                      date: "",
                      all: true,
                      query: "",
                      players: 0,
                      rounds: 0,
                      status: "review",
                    },
                    true,
                  );
                } else {
                  onUpdateFilters({ status: "" }, true);
                }
              }}
            >
              立直与听牌不一致 · 查看全部 {reviewCountTables} 桌待核对记录
            </button>
          )}

          <div id="games">
            {visibleEntries.length ? (
              <>
                {visibleEntries
                  .slice(0, filters.limit)
                  .map((item, idx) =>
                    filters.byHand ? (
                      <PlayLineButton
                        key={`${(item as ReviewPoint).id}-${(item as ReviewPoint).index ?? idx}`}
                        v={item as ReviewPoint}
                        range={filters.range}
                        onClick={() =>
                          onOpenReview(
                            (item as ReviewPoint).id,
                            (item as ReviewPoint).index,
                          )
                        }
                      />
                    ) : (
                      <HistoryGameButton
                        key={(item as GameRow).id}
                        g={item as GameRow}
                        onClick={() => onOpenReview((item as GameRow).id, null)}
                      />
                    ),
                  )}
                {visibleEntries.length > filters.limit && (
                  <button
                    type="button"
                    className="more"
                    onClick={() =>
                      onUpdateFilters({ limit: filters.limit + 16 }, false)
                    }
                  >
                    再看 {Math.min(16, visibleEntries.length - filters.limit)}{" "}
                    {filters.byHand ? "条" : "场"} · 还剩{" "}
                    {visibleEntries.length - filters.limit}{" "}
                    {filters.byHand ? "条" : "场"}
                  </button>
                )}
              </>
            ) : games.length ? (
              <div className="empty">
                {filters.byHand
                  ? "没有符合条件的记录。"
                  : "没有符合条件的牌桌。"}
                {(filters.range !== "all" || filters.date) && (
                  <button
                    type="button"
                    className="text-button"
                    id="widen"
                    onClick={() =>
                      onUpdateFilters(
                        { range: "all", date: "", all: true },
                        true,
                      )
                    }
                  >
                    跨月查找
                  </button>
                )}
              </div>
            ) : (
              <div className="empty">
                还没有牌桌。
                <button
                  type="button"
                  className="text-button"
                  id="first-game"
                  onClick={onGoHome}
                >
                  去开桌
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
