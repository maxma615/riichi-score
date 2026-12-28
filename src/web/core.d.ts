import type {
  FuState,
  PastGame,
  QuickState,
  ReviewEvent,
  Room,
  RoomMember,
  RoomRules,
  ThemeMeta,
} from "./types";

declare global {
  interface Window {
    RIICHI_THEMES?: ThemeMeta[];
  }
}

declare module "../scoring.js" {
  export const FU: number[];
  export function abortOptions(players: number): string[];
  export function targetPoints(rules: RoomRules): number;
  export function points(options: {
    han: number;
    fu: number;
    method: string;
    dealer?: boolean;
    players?: number;
    honba?: number;
    yakuman?: number;
    kiriage?: boolean;
    kazoe?: boolean;
  }): {
    total: number;
    ron: number;
    child: number;
    parent: number;
    label: string;
  };
}

declare module "../lookup.js" {
  export interface LookupCell {
    fu: number;
    han: number;
    yakuman: number;
    selected: boolean;
    valid: boolean;
    main: string;
    sub: string;
    label: string;
    title?: string;
  }
  export interface LookupView {
    result: {
      total: number;
      ron: number;
      child: number;
      parent: number;
      label: string;
      totalText: string;
      selection: string;
      payment: string;
    } | null;
    error: string;
    columns: Array<{ han: number; selected: boolean }>;
    rows: Array<{ fu: number; selected: boolean; cells: LookupCell[] }>;
    limits: Array<LookupCell & { title: string; label: string }>;
    yakumans: Array<LookupCell & { title: string }>;
    legend: string;
  }
  export function lookup(quick: QuickState): LookupView;
}

declare module "../fu.js" {
  export interface FuResult {
    fu: number;
    raw: number;
    items: Array<{ label: string; value: number }>;
  }
  export function calculateFu(state?: Partial<FuState>): FuResult;
}

declare module "../yaku.js" {
  export interface YakuItem {
    name: string;
    closedLabel: string;
    open: number | null;
    openLabel: string;
    description: string;
  }
  export function searchYaku(query?: string, group?: string): YakuItem[];
}

declare module "../seat-order.js" {
  export interface SeatDraftState {
    order: number[];
    picked: number;
    changed: boolean;
    hint: string;
  }
  export function seatDraft(members: Array<RoomMember | null>): SeatDraftState;
  export function editSeat(
    draft: SeatDraftState,
    members: Array<RoomMember | null>,
    action: "pick" | "move" | "reset",
    from?: number,
    to?: number,
  ): SeatDraftState;
  export function seatDrag(
    rows: DOMRect[],
    from: number,
    delta: number,
  ): { to: number; offsets: number[] };
}

declare module "../settlement-view.js" {
  export interface MatchInfo {
    round: string;
    target: number;
    inExtra: boolean;
    phase: string;
    result: string;
    rule: string;
  }
  export interface RoundStatus {
    honba: number;
    repeats: number;
    label: string;
    dealerName: string;
  }
  export interface SettlementView {
    rows: Array<{
      seat: number;
      name: string;
      base: number;
      bonus: number;
      total: number;
      riichi: number;
      value: number;
      positive: boolean;
    }>;
    transfers: Array<{
      from: number;
      to: number;
      fromName: string;
      toName: string;
      base: number;
      bonus: number;
      total: number;
    }>;
    next: {
      round: string;
      result: string;
      extension: string;
      honba: number;
      dealerName: string;
      finished: boolean;
      label: string;
      hand: number;
    };
    winning: boolean;
    nagashi: boolean;
    penalty: boolean;
    potName: string;
    potIncome: number;
    description: string;
  }
  export function matchInfo(room: Room, end?: unknown): MatchInfo;
  export function roundStatus(room: Room): RoundStatus;
  export function settlementView(
    room: Room,
    event: Record<string, unknown>,
  ): SettlementView;
}

declare module "../score-history.js" {
  export interface GameRow {
    id: string;
    players: number;
    rounds: number;
    mySeat: number;
    finished: boolean;
    rank: number;
    date: string;
    time: string;
    state: string;
    hands: number;
    penalties: number;
    reviewCount: number;
    namesText: string;
    names?: string[];
    memberIds?: string[];
    scores?: number[];
    start?: number;
    net: number;
    netText: string;
    createdAt?: string | null;
    updatedAt: string | null;
    events?: ReviewEvent[];
  }
  export interface HandRow {
    index: number;
    label: string;
    honba: number;
    outcome: string;
    note: string;
    warning: string;
    penalty: boolean;
    mine: { value: number; text: string };
    running: string;
    time: string;
    dealerName: string;
    lines: string[];
    changes: Array<{ name: string; value: number; text: string }>;
  }
  export interface ScorePathPoint {
    index: number;
    label: string;
    outcome: string;
    x: number;
    y: number;
    delta: number;
    change: string;
    text: string;
  }
  export interface ScorePath {
    values: ScorePathPoint[];
    zero: number;
    peak: string;
    low: string;
  }
  export interface RankBar {
    place: number;
    label: string;
    count: number;
    pct: number;
  }
  export interface RankPack {
    total: number;
    avg: string;
    firstRate: string;
    top2Rate: string;
    lastAvoidRate: string;
    bars: RankBar[];
  }
  export interface PeerRow {
    name: string;
    tables: number;
    hands: number;
    net: number;
    netText: string;
    ronWins: number;
    ronLosses: number;
    directNet: number;
    directText: string;
  }
  export interface ReviewPoint {
    id: string;
    index: number | null;
    at: string;
    label: string;
    title: string;
    note: string;
    delta: number;
    change: string;
    value: number;
    total: string;
    x: number;
    y: number;
  }
  export interface CombatMetric {
    label: string;
    value: string;
    sub: string;
  }
  export interface ReviewModel {
    points: ReviewPoint[];
    entries: ReviewPoint[];
    zero: number;
    peak: string;
    low: string;
    startLabel: string;
    endLabel: string;
    total: string;
    net: number;
    tables: number;
    count: number;
    avgNet: string;
    stats: Array<[string, string, string]>;
    rankSummary: {
      mixed: boolean;
      p4: RankPack;
      p3: RankPack;
      active: RankPack;
    };
    combat: {
      attack: CombatMetric[];
      defense: CombatMetric[];
      riichi: CombatMetric[];
      tierTotal: number;
      tiers: Array<{ label: string; count: number; pct: number }>;
      dealerVsChild: {
        hasData: boolean;
        dealer: {
          hands: number;
          maxStreak: number;
          winRate: string;
          dealinRate: string;
          avgDelta: string;
        };
        child: {
          hands: number;
          winRate: string;
          dealinRate: string;
          avgDelta: string;
        };
      };
      chomboCount: number;
      chomboNet: number;
    };
    peers: PeerRow[];
    bestPeer: PeerRow | null;
    worstPeer: PeerRow | null;
    preyPeer: PeerRow | null;
    nemesisPeer: PeerRow | null;
  }

  export function localStamp(iso?: string | number | null): string;
  export function signed(n: number): string;
  export function gameRows(
    games: PastGame[],
    filters?: Record<string, unknown>,
  ): GameRow[];
  export function handRows(room: Room): HandRow[];
  export function scorePath(rows: HandRow[]): ScorePath;
  export function groupResult(rows: GameRow[]): string;
  export function reviewModel(
    rows: GameRow[],
    byHand?: boolean,
    focus?: string,
  ): ReviewModel;
}

declare module "../reversal.js" {
  export interface ReversalRequirement {
    label: string;
    han: number;
    fu: number;
    yakuman: number;
    points: number;
    gain: number;
    oppLoss?: number;
    parent?: number;
    child?: number;
    swing?: number;
  }
  export interface ReversalTarget {
    seat: number;
    name: string;
    rank: number;
    score: number;
    gap: number;
    winsTie: boolean;
    sideRon: ReversalRequirement | null;
    directRon: ReversalRequirement | null;
    tsumo: ReversalRequirement | null;
  }
  export interface ReversalTargetGoal {
    target: number;
    deficit: number;
    ron: ReversalRequirement | null;
    tsumo: ReversalRequirement | null;
  }
  export interface ReversalResult {
    viewerSeat: number;
    viewerName: string;
    viewerScore: number;
    viewerRank: number;
    isDealer: boolean;
    honba: number;
    pot: number;
    players: number;
    leadOverSecond: number;
    targets: ReversalTarget[];
    targetGoal: ReversalTargetGoal | null;
  }
  export function computeReversalConditions(
    room: Room,
    viewerSeat: number,
  ): ReversalResult;
}

declare module "../hand-eval.js" {
  export interface EvalMeldInput {
    type: "chi" | "pon" | "openKan" | "closedKan";
    tiles: string[];
  }
  export interface EvaluateHandInput {
    closed: string[];
    melds?: EvalMeldInput[];
    winTile: string;
    method?: "ron" | "tsumo";
    roundWind?: 0 | 1 | 2 | 3;
    seatWind?: 0 | 1 | 2 | 3;
    dora?: number;
    riichi?: 0 | 1 | 2;
    ippatsu?: boolean;
    haitei?: boolean;
    rinshan?: boolean;
    chankan?: boolean;
    tenhou?: boolean;
    players?: 3 | 4;
    kiriage?: boolean;
    kazoe?: boolean;
  }
  export interface EvaluatedYaku {
    name: string;
    rawName: string;
    han: number;
    yakuman: boolean;
  }
  export interface EvaluateHandResult {
    ok: boolean;
    reason: string;
    error: string;
    han: number;
    fu: number;
    yakuman: number;
    yakuList: EvaluatedYaku[];
    scoreLabel: string;
    totalPoints: number;
    detail: {
      base: number;
      label: string;
      ron: number;
      child: number;
      parent: number;
      total: number;
    } | null;
  }
  export function evaluateHand(input: EvaluateHandInput): EvaluateHandResult;
}

declare module "../stats-analytics.js" {
  import type { GameRow } from "../score-history.js";

  export type AnalyticsGameInput = PastGame | GameRow;

  export interface RadarAxis {
    id: "winRate" | "avgWin" | "riichi" | "dealerHold" | "lastAvoid" | "defense";
    label: string;
    score: number;
    raw: string;
    formula: string;
    hasData: boolean;
  }

  export interface RadarSeries {
    label: string;
    hands: number;
    games: number;
    finishedGames: number;
    axes: RadarAxis[];
  }

  export interface RadarPeerOption {
    name: string;
    games: number;
    hands: number;
  }

  export interface SixAxisRadarResult {
    self: RadarSeries;
    baseline: RadarSeries | null;
    availablePeers: RadarPeerOption[];
    archetype: string;
    archetypeNote: string;
  }

  export interface CalendarDay {
    date: string;
    dow: number;
    col: number;
    gamesCount: number;
    handsCount: number;
    net: number;
    level: -3 | -2 | -1 | 0 | 1 | 2 | 3;
    active: boolean;
    future: boolean;
  }

  export interface CalendarHighlightDay {
    date: string;
    net: number;
    gamesCount: number;
    handsCount: number;
  }

  export interface ActivityCalendarResult {
    weeks: number;
    today: string;
    columns: CalendarDay[][];
    days: CalendarDay[];
    monthLabels: Array<{ col: number; label: string }>;
    activeDays: number;
    currentStreak: number;
    longestStreak: number;
    bestDay: CalendarHighlightDay | null;
    worstDay: CalendarHighlightDay | null;
    totalNet: number;
  }

  export interface PeerMatrixCell {
    rowPlayer: string;
    colPlayer: string;
    self: boolean;
    directNet: number;
    ronWins: number;
    ronLosses: number;
    sharedGames: number;
    rankWins: number;
  }

  export interface PeerTrendPoint {
    id: string;
    date: string;
    label: string;
    myDelta: number;
    peerDelta: number;
    myCum: number;
    peerCum: number;
  }

  export interface PeerProfileResult {
    myName: string;
    peerName: string;
    sharedGames: number;
    finishedSharedGames: number;
    sharedHands: number;
    myTotalNet: number;
    peerTotalNet: number;
    myRankAhead: number;
    peerRankAhead: number;
    myAvgRank: string;
    peerAvgRank: string;
    avgRankDiff: number | null;
    directRonWon: { count: number; points: number };
    directRonLost: { count: number; points: number };
    directNet: number;
    sharedTrend: PeerTrendPoint[];
  }

  export interface PeerMatrixResult {
    myName: string;
    players: string[];
    rows: PeerMatrixCell[][];
    byName: Record<string, Record<string, PeerMatrixCell>>;
    maxAbsDirect: number;
    buildPeerProfile: (peerName: string) => PeerProfileResult;
  }

  export function computeSixAxisRadar(
    games: AnalyticsGameInput[],
    compareTarget?: string,
  ): SixAxisRadarResult;

  export function computeActivityCalendar(
    games: AnalyticsGameInput[],
    options?: { weeks?: number; now?: number },
  ): ActivityCalendarResult;

  export function computePeerMatrix(
    games: AnalyticsGameInput[],
    myName?: string,
  ): PeerMatrixResult;

  export function buildPeerProfile(
    games: AnalyticsGameInput[],
    peerName: string,
  ): PeerProfileResult;
}

declare module "../night-settlement.js" {
  import type { GameRow } from "../score-history.js";

  export type SettlementGameInput = PastGame | GameRow;
  export type UmaPresetId = "raw" | "5-15" | "10-20" | "10-30" | "custom";

  export interface UmaPreset {
    id: UmaPresetId;
    name: string;
    note: string;
    uma4: [number, number, number, number];
    uma3: [number, number, number];
    oka: boolean;
  }

  export interface NightSession<T extends SettlementGameInput = SettlementGameInput> {
    key: string;
    label: string;
    date: string;
    gameIds: string[];
    games: T[];
    playersCount: number;
    handsCount: number;
    finishedCount: number;
  }

  export interface TransferItem {
    from: string;
    to: string;
    amount: number;
  }

  export interface NightStanding {
    name: string;
    games: number;
    hands: number;
    firsts: number;
    lasts: number;
    rawPoints: number;
    rawPt: number;
    umaPt: number;
    totalPt: number;
    finalValue: number;
    bestTableScore: number;
  }

  export interface NightSettlementOptions {
    presetId?: UmaPresetId;
    customUma4?: number[];
    customUma3?: number[];
    oka?: boolean;
    rate?: number;
    unitLabel?: string;
  }

  export interface NightSettlementResult {
    rule: {
      presetId: UmaPresetId;
      presetName: string;
      ruleTag: string;
      rateTag: string;
      uma4: number[];
      uma3: number[];
      oka: boolean;
      rate: number;
      unitLabel: string;
    };
    standings: NightStanding[];
    transfers: TransferItem[];
    highlights: {
      mvp: {
        name: string;
        totalPt: number;
        finalValue: number;
        rawPoints: number;
        games: number;
        firsts: number;
      } | null;
      biggestTable: {
        name: string;
        score: number;
        delta: number;
        gameId: string;
      } | null;
      mostFirsts: {
        name: string;
        firsts: number;
        games: number;
      } | null;
      bustCount: number;
      totalGames: number;
      totalHands: number;
      uncollectedPot: number;
    };
    games: Array<{
      id: string;
      players: number;
      hands: number;
      finished: boolean;
      potDeficit: number;
      rows: Array<{
        name: string;
        rank: number;
        tied: boolean;
        score: number;
        rawPt: number;
        umaPt: number;
        totalPt: number;
      }>;
    }>;
    shareText: string;
  }

  export const UMA_PRESETS: UmaPreset[];
  export const UMA_PRESET_MAP: Record<UmaPresetId, UmaPreset>;

  export function nightKeyOf(iso?: string | number | null): string;
  export function groupNightSessions<T extends SettlementGameInput>(
    games: T[],
    now?: number,
  ): Array<NightSession<T>>;
  export function computeMinTransfers(
    balances: Array<{ name: string; amount: number }>,
  ): TransferItem[];
  export function settleNightGames(
    games: SettlementGameInput[],
    options?: NightSettlementOptions,
  ): NightSettlementResult;
}
