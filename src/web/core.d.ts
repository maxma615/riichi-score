import type {
  FuState,
  PastGame,
  QuickState,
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
    finished: boolean;
    rank: number;
    date: string;
    time: string;
    state: string;
    hands: number;
    penalties: number;
    reviewCount: number;
    namesText: string;
    net: number;
    netText: string;
    updatedAt: string | null;
    events?: unknown[];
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
