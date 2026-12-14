/**
 * Types shared by the browser app and the Netlify Functions.
 *
 * A room is one organization's year in review. People send signals from their
 * own division to another one; the screen draws each signal as an arc between
 * two continents on the room's planet.
 */

export type Kind = "kudos" | "friction" | "promise";

export const KINDS: readonly Kind[] = ["kudos", "friction", "promise"];

export interface Division {
  /** Stable within a room: "d1", "d2", … in the order the host listed them. */
  id: string;
  name: string;
}

export interface Room {
  code: string;
  org: string;
  year: number;
  divisions: Division[];
  /** True for sandbox rooms created from the demo story. */
  demo: boolean;
  createdAt: string;
}

export interface Signal {
  /** 1, 2, 3 … within the room, in arrival order. */
  seq: number;
  from: string;
  to: string;
  kind: Kind;
  message: string;
  /** Optional display name of the sender. */
  author: string | null;
  createdAt: string;
}

export interface NewSignal {
  from: string;
  to: string;
  kind: Kind;
  message: string;
  author?: string | null;
}

/** A pair of divisions, stored with the lower division index first. */
export interface PairStat {
  a: string;
  b: string;
  kudos: number;
  friction: number;
  promise: number;
  total: number;
}

export interface DivisionStat {
  id: string;
  sent: number;
  received: number;
  kudosReceived: number;
  frictionInvolved: number;
  /** Number of other divisions this one exchanged at least one signal with. */
  partners: number;
}

export interface RoomStats {
  total: number;
  byKind: Record<Kind, number>;
  /** Distinct named senders. Anonymous signals are not counted. */
  voices: number;
  pairs: PairStat[];
  connectedPairs: number;
  possiblePairs: number;
  divisions: DivisionStat[];
  /** Pair with the most kudos, or null when there are no kudos. */
  strongestBridge: PairStat | null;
  /** Pair with the most friction, or null when there is no friction. */
  roughestCrossing: PairStat | null;
  /** Division that received the most kudos, or null. */
  mostThanked: DivisionStat | null;
  /** Division with the fewest signals in or out. */
  quietest: DivisionStat | null;
  /** Division pairs with no signal in either direction. */
  unconnected: Array<{ a: string; b: string }>;
}

export interface RecapTheme {
  title: string;
  insight: string;
  tone: "bright" | "tense" | "mixed";
  /** Signals that belong to this theme, by seq. */
  seqs: number[];
}

export interface RecapCommitment {
  from: string;
  to: string;
  action: string;
  because: string;
}

/** The written part of a recap. Numbers always come from RoomStats. */
export interface RecapStory {
  headline: string;
  opening: string;
  bridge: { body: string; quoteSeq: number | null } | null;
  friction: { body: string; quoteSeq: number | null } | null;
  themes: RecapTheme[];
  quiet: { body: string } | null;
  commitments: RecapCommitment[];
  closing: string;
}

export interface Recap {
  /** "ai" when written by a model through Netlify AI Gateway. */
  source: "ai" | "computed";
  model: string | null;
  signalCount: number;
  createdAt: string;
  stats: RoomStats;
  story: RecapStory;
}

export interface RoomSnapshot {
  room: Room;
  signals: Signal[];
  /** Bumped whenever a signal is removed, so screens know to reload. */
  rev: number;
  recap: Recap | null;
  /** True when the stored recap covers exactly the current signals. */
  recapFresh: boolean;
}

export interface FeedPage {
  signals: Signal[];
  rev: number;
  total: number;
}

export interface ApiError {
  error: string;
  code?: string;
}
