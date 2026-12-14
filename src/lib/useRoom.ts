import { useCallback, useEffect, useRef, useState } from "react";
import type { Recap, Room, Signal } from "../../shared/types.ts";
import { ApiFailure, api } from "./api.ts";

export type RoomStatus = "loading" | "ready" | "missing" | "error";

export interface RoomState {
  status: RoomStatus;
  room: Room | null;
  signals: Signal[];
  /** The last recap written for this room, if any. */
  recap: Recap | null;
  /** True when that recap describes exactly the signals shown now. */
  recapFresh: boolean;
  /** False while the screen cannot reach the server. */
  online: boolean;
  /** True when live updates stopped after a long quiet spell. */
  paused: boolean;
  error: string | null;
}

export interface RoomActions {
  /** Adds a signal sent from this device without waiting for the next poll. */
  addSignal: (signal: Signal) => void;
  /** Drops a signal the host just removed. */
  dropSignal: (seq: number) => void;
  setRecap: (recap: Recap) => void;
  resume: () => void;
  reload: () => void;
}

const INITIAL: RoomState = {
  status: "loading",
  room: null,
  signals: [],
  recap: null,
  recapFresh: false,
  online: true,
  paused: false,
  error: null,
};

const FAST = 2500;
const QUIET_AFTER = 2 * 60_000;
const SLOW = 6000;
const IDLE_AFTER = 12 * 60_000;
const IDLE = 15_000;
/** A forgotten tab stops asking after this long with nothing new. */
const PAUSE_AFTER = 45 * 60_000;

function merge(current: Signal[], incoming: Signal[]): Signal[] {
  if (incoming.length === 0) return current;
  const known = new Set(current.map((s) => s.seq));
  const fresh = incoming.filter((s) => !known.has(s.seq));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort((a, b) => a.seq - b.seq);
}

/**
 * Loads a room and keeps its signals up to date by polling. The interval
 * stretches while the room is quiet and polling stops in hidden tabs, so an
 * open screen costs very little when nothing is happening.
 */
export function useRoom(code: string, options: { live?: boolean } = {}): [RoomState, RoomActions] {
  const live = options.live ?? true;
  const [state, setState] = useState<RoomState>(INITIAL);
  const [generation, setGeneration] = useState(0);

  const lastSeq = useRef(0);
  const rev = useRef(0);
  const lastActivity = useRef(Date.now());
  const paused = useRef(false);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let failures = 0;
    paused.current = false;
    lastActivity.current = Date.now();

    const schedule = (delay: number) => {
      if (cancelled) return;
      clearTimeout(timer);
      timer = setTimeout(poll, delay);
    };

    const interval = () => {
      const quiet = Date.now() - lastActivity.current;
      return quiet > IDLE_AFTER ? IDLE : quiet > QUIET_AFTER ? SLOW : FAST;
    };

    async function load() {
      try {
        const snapshot = await api.snapshot(code);
        if (cancelled) return;
        lastSeq.current = snapshot.signals.at(-1)?.seq ?? 0;
        rev.current = snapshot.rev;
        setState({
          status: "ready",
          room: snapshot.room,
          signals: snapshot.signals,
          recap: snapshot.recap,
          recapFresh: snapshot.recapFresh,
          online: true,
          paused: false,
          error: null,
        });
        if (live) schedule(FAST);
      } catch (failure) {
        if (cancelled) return;
        const missing = failure instanceof ApiFailure && failure.status === 404;
        setState({
          ...INITIAL,
          status: missing ? "missing" : "error",
          error: failure instanceof Error ? failure.message : "The room could not be loaded.",
        });
      }
    }

    async function poll() {
      if (cancelled) return;
      if (document.hidden) return; // resumed by the visibility listener
      if (Date.now() - lastActivity.current > PAUSE_AFTER) {
        paused.current = true;
        setState((s) => ({ ...s, paused: true }));
        return;
      }
      controller = new AbortController();
      try {
        const page = await api.feed(code, lastSeq.current, controller.signal);
        if (cancelled) return;
        failures = 0;
        if (page.rev !== rev.current) {
          // The host removed something: start again from the full list.
          await load();
          return;
        }
        if (page.signals.length > 0) {
          lastActivity.current = Date.now();
          lastSeq.current = Math.max(lastSeq.current, page.signals.at(-1)!.seq);
        }
        setState((s) => {
          const signals = merge(s.signals, page.signals);
          if (signals === s.signals && s.online) return s;
          return { ...s, signals, online: true, recapFresh: s.recapFresh && signals === s.signals };
        });
        schedule(interval());
      } catch {
        if (cancelled) return;
        failures++;
        setState((s) => (s.online ? { ...s, online: false } : s));
        schedule(Math.min(FAST * 2 ** failures, 20_000));
      }
    }

    wake.current = () => {
      if (cancelled || !live) return;
      lastActivity.current = Date.now();
      if (paused.current) {
        paused.current = false;
        setState((s) => ({ ...s, paused: false }));
      }
      schedule(0);
    };

    const onVisible = () => {
      if (!document.hidden && !paused.current && live) schedule(0);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    void load();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [code, live, generation]);

  const addSignal = useCallback((signal: Signal) => {
    lastActivity.current = Date.now();
    lastSeq.current = Math.max(lastSeq.current, signal.seq);
    setState((s) => {
      const signals = merge(s.signals, [signal]);
      return signals === s.signals ? s : { ...s, signals, recapFresh: false };
    });
  }, []);

  const dropSignal = useCallback((seq: number) => {
    // The server bumps the room's rev on removal; match it so the next poll
    // does not treat our own change as news.
    rev.current += 1;
    setState((s) => ({ ...s, signals: s.signals.filter((x) => x.seq !== seq), recapFresh: false }));
  }, []);

  const setRecap = useCallback((recap: Recap) => {
    setState((s) => ({ ...s, recap, recapFresh: true }));
  }, []);

  const resume = useCallback(() => wake.current(), []);
  const reload = useCallback(() => {
    setState(INITIAL);
    setGeneration((g) => g + 1);
  }, []);

  return [state, { addSignal, dropSignal, setRecap, resume, reload }];
}
