export interface User {
  name: string;
  avatar?: string;
}

export interface RoomMember {
  name: string;
  avatar?: string;
}

export interface RoomRules {
  players: number;
  start: number;
  rounds: number;
  kiriage: boolean;
  kazoe: boolean;
  match?: string;
}

export interface RoomHistoryEntry {
  kind: string;
  description: string;
  delta: number[];
  createdAt?: string;
  hand: number;
  honba: number;
  event?: Record<string, unknown>;
  end?: {
    reason: string;
    potIncome?: number;
    potSeat?: number;
  };
  before?: {
    scores: number[];
    dealer: number;
    hand: number;
    honba: number;
    pot: number;
    finished: boolean;
  };
}

export interface Room {
  id: string;
  code: string;
  createdAt?: string;
  rules: RoomRules;
  version: number;
  members: Array<RoomMember | null>;
  scores: number[];
  dealer: number;
  dealerSelected?: boolean;
  hand: number;
  honba: number;
  pot: number;
  history: RoomHistoryEntry[];
  finished: boolean;
  nextRoomId?: string;
  isOwner?: boolean;
  mySeat: number;
}

export interface ReviewEvent {
  at?: string;
  hand: number;
  honba: number;
  delta: number;
  deltas?: number[];
  role: string;
  dealer?: boolean;
  dealerSeat?: number | null;
  reach?: boolean;
  riichiSeats?: number[];
  tenpaiSeats?: number[];
  winners?: number[];
  from?: number;
  fu?: string;
  tier?: string;
  winDeltas?: number[];
  ready?: boolean;
  mangan?: boolean;
  reason?: string;
  offender?: number;
}

export interface PastGame {
  id: string;
  players: number;
  rounds: number;
  start?: number;
  hand: number;
  events?: ReviewEvent[];
  endReason?: string;
  finished: boolean;
  scores: number[];
  mySeat: number;
  net: number;
  hands: number;
  penalties: number;
  reviewCount: number;
  createdAt?: string | null;
  updatedAt: string | null;
  memberIds: string[];
  names: string[];
}

export type TabKey = "room" | "me" | "quick" | "fu" | "profile";

export interface EntryOptions {
  players: number;
  rounds: number;
  kiriage: boolean;
  kazoe: boolean;
}

export interface QuickState {
  fu: number;
  han: number;
  method: "ron" | "tsumo";
  dealer: boolean;
  players: number;
  honba: number;
  yakuman: number;
}

export type MeldType = "openTriplet" | "closedTriplet" | "openKan" | "closedKan";

export interface FuMeld {
  type: MeldType;
  terminal: boolean;
}

export interface FuState {
  closed: boolean;
  method: "ron" | "tsumo";
  special: "normal" | "chiitoitsu" | "pinfu";
  pair: 0 | 2 | 4;
  wait: 0 | 2;
  melds: FuMeld[];
}

export type RangeKey = "month" | "30d" | "90d" | "all";
export type AnalysisTab = "trend" | "combat" | "peers" | "settle";
export type PeerSort = "net" | "direct" | "hands";

export interface HistoryFilters {
  month: string;
  range: RangeKey;
  date: string;
  all: boolean;
  query: string;
  players: number;
  rounds: number;
  status: string;
  limit: number;
  byHand: boolean;
  focus: string;
  refine: boolean;
  compact: boolean;
  point: number | null;
  analysisTab: AnalysisTab;
  peerSort: PeerSort;
  initialized?: boolean;
}

export interface ThemeMeta {
  id: string;
  name: string;
  note: string;
  color: string;
  dark: boolean;
}

export type ModalKind =
  | null
  | { type: "record"; version: number }
  | { type: "reversal"; seat: number }
  | { type: "seat-order"; version: number }
  | { type: "dealer"; version: number }
  | { type: "share" }
  | { type: "add-player"; seat: number }
  | {
      type: "confirm";
      title: string;
      text: string;
      action: string | Record<string, unknown>;
      confirmLabel: string;
    }
  | { type: "delete"; target: Room }
  | { type: "edit-profile" }
  | { type: "month-picker"; months: string[] };

export function toneClass(value: number): "positive" | "negative" | "muted" {
  return value > 0 ? "positive" : value < 0 ? "negative" : "muted";
}

export function roundLabel(hand: number, n: number): string {
  return `${["东", "南", "西", "北"][Math.floor(hand / n) % 4]}${(hand % n) + 1}局${hand >= n * 4 ? `（第${Math.floor(hand / (n * 4)) + 1}场）` : ""}`;
}
