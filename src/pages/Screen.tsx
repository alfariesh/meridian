import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LIMITS } from "../../shared/limits.ts";
import { computeStats } from "../../shared/stats.ts";
import type { Room, Signal } from "../../shared/types.ts";
import { Feed } from "../components/Feed.tsx";
import { GlobeView } from "../components/GlobeView.tsx";
import { Close, Expand, List, Mark, Replay, Send, Sparkle } from "../components/Icons.tsx";
import { JoinCard } from "../components/JoinCard.tsx";
import { Recap } from "../components/Recap.tsx";
import { SignalForm, SignalQuote } from "../components/SignalForm.tsx";
import type { Framing, Globe } from "../globe/Globe.ts";
import { ApiFailure, api } from "../lib/api.ts";
import { KIND_COPY, divisionColor } from "../lib/palette.ts";
import { Link } from "../lib/router.tsx";
import { hostKeys } from "../lib/storage.ts";
import { useRoom, type RoomActions, type RoomState } from "../lib/useRoom.ts";
import { useViewport } from "../lib/useViewport.ts";
import { NotFound } from "./NotFound.tsx";

/** The shared screen: the planet, live, for a projector or a laptop. */
export function Screen({ code }: { code: string }) {
  const [state, actions] = useRoom(code);

  if (state.status === "missing") return <NotFound reason="room" />;

  if (state.status === "ready" && state.room) {
    return <RoomScreen code={code} room={state.room} state={state} actions={actions} />;
  }

  return (
    <main className="room-splash">
      <Mark size={34} />
      {state.status === "loading" ? (
        <p role="status">Finding room {code}</p>
      ) : (
        <>
          <p className="form-error" role="alert">
            {state.error}
          </p>
          <button className="btn" onClick={actions.reload}>
            Try again
          </button>
        </>
      )}
    </main>
  );
}

type Sheet = "none" | "send" | "feed";
type RecapMode = "closed" | "loading" | "open";

const READING_LINES = [
  "Reading every signal",
  "Tracing the bridges",
  "Looking for what repeats",
  "Writing the story",
];

interface RoomScreenProps {
  code: string;
  room: Room;
  state: RoomState;
  actions: RoomActions;
}

function RoomScreen({ code, room, state, actions }: RoomScreenProps) {
  const viewport = useViewport();
  const signals = state.signals;
  const stats = useMemo(() => computeStats(room.divisions, signals), [room.divisions, signals]);
  const hostKey = useMemo(() => hostKeys.get(code), [code]);

  const globe = useRef<Globe | null>(null);
  const [globeVersion, setGlobeVersion] = useState(0);
  /** Signals the current planet has drawn; null until its first paint. */
  const drawn = useRef<Set<number> | null>(null);

  const [sheet, setSheet] = useState<Sheet>("none");
  const [focused, setFocused] = useState<string | null>(null);
  const [toast, setToast] = useState<Signal | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [recapMode, setRecapMode] = useState<RecapMode>("closed");
  const [recapNotice, setRecapNotice] = useState<string | null>(null);
  const [recapError, setRecapError] = useState<string | null>(null);
  const [readingLine, setReadingLine] = useState(0);

  const canUnwrap = signals.length >= LIMITS.recapMinSignals;

  // ---------------------------------------------------------------- planet

  const framing: Framing = useMemo(() => {
    if (viewport.portrait) {
      return recapMode === "closed" ? { cx: 0.5, cy: 0.42, r: 0.4 } : { cx: 0.5, cy: 0.2, r: 0.36 };
    }
    if (recapMode !== "closed") return { cx: 0.72, cy: 0.5, r: 0.36 };
    if (sheet !== "none") return { cx: 0.4, cy: 0.5, r: 0.36 };
    return { cx: 0.5, cy: 0.47, r: 0.36 };
  }, [viewport.portrait, recapMode, sheet]);

  const onReady = useCallback((instance: Globe | null) => {
    globe.current = instance;
    drawn.current = null;
    setGlobeVersion((v) => v + 1);
  }, []);

  // Keeps the planet in step with the room: a time-lapse on first paint, then
  // one arrival per new signal and a fade for each one the host removes.
  useEffect(() => {
    const planet = globe.current;
    if (!planet) return;
    if (drawn.current === null) {
      planet.intro();
      planet.setSignals(signals, "timelapse");
      drawn.current = new Set(signals.map((s) => s.seq));
      return;
    }
    const current = new Set(signals.map((s) => s.seq));
    for (const seq of drawn.current) if (!current.has(seq)) planet.removeSignal(seq);
    for (const signal of signals) if (!drawn.current.has(signal.seq)) planet.pushSignal(signal);
    drawn.current = current;
  }, [signals, globeVersion]);

  const onArrival = useCallback((signal: Signal) => {
    setToast(signal);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 7000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Legend focus. The recap drives the highlight itself while it is open.
  useEffect(() => {
    if (recapMode !== "closed") return;
    globe.current?.setHighlight(focused ? { divisions: [focused] } : null, { flash: Boolean(focused) });
  }, [focused, recapMode, globeVersion]);

  const toggleFocus = useCallback((id: string) => setFocused((current) => (current === id ? null : id)), []);

  // ------------------------------------------------------------------ recap

  const unwrap = useCallback(async () => {
    if (!canUnwrap || recapMode !== "closed") return;
    setSheet("none");
    setFocused(null);
    setRecapError(null);
    if (state.recap && state.recapFresh) {
      setRecapMode("open");
      return;
    }
    setRecapMode("loading");
    try {
      const result = await api.recap(code);
      actions.setRecap(result.recap);
      setRecapNotice(result.notice);
      setRecapMode("open");
    } catch (failure) {
      setRecapError(
        failure instanceof ApiFailure ? failure.message : "The story could not be written. Try again.",
      );
      setRecapMode("closed");
    }
  }, [actions, canUnwrap, code, recapMode, state.recap, state.recapFresh]);

  // While the story is being written, each continent lights up in turn.
  useEffect(() => {
    if (recapMode !== "loading") return;
    let step = 0;
    const scan = () => {
      globe.current?.setHighlight(
        { divisions: [room.divisions[step % room.divisions.length].id] },
        { face: false, flash: true },
      );
      setReadingLine(Math.min(Math.floor(step / 3), READING_LINES.length - 1));
      step++;
    };
    scan();
    const timer = setInterval(scan, 1100);
    return () => {
      clearInterval(timer);
      globe.current?.setHighlight(null);
    };
  }, [recapMode, room.divisions]);

  const closeRecap = useCallback(() => {
    setRecapMode("closed");
    globe.current?.setHighlight(null);
  }, []);

  // ---------------------------------------------------------------- actions

  const replay = useCallback(() => {
    setFocused(null);
    globe.current?.setSignals(signals, "timelapse");
  }, [signals]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  const removeSignal = useCallback(
    async (seq: number) => {
      if (!hostKey) return;
      await api.removeSignal(code, seq, hostKey);
      actions.dropSignal(seq);
    },
    [actions, code, hostKey],
  );

  // Keyboard shortcuts, for a host standing next to a projector.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        if (recapMode === "closed") setSheet("none");
        return;
      }
      if (recapMode !== "closed") return;
      const key = event.key.toLowerCase();
      if (key === "u") void unwrap();
      else if (key === "s") setSheet((current) => (current === "send" ? "none" : "send"));
      else if (key === "l") setSheet((current) => (current === "feed" ? "none" : "feed"));
      else if (key === "r") replay();
      else if (key === "f") toggleFullscreen();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recapMode, replay, toggleFullscreen, unwrap]);

  const missing = LIMITS.recapMinSignals - signals.length;
  const quiet = recapMode !== "closed";

  return (
    <div
      className={`room ${quiet ? "is-recap" : ""} ${sheet !== "none" ? "has-sheet" : ""}`}
      data-mode={recapMode}
    >
      <GlobeView
        divisions={room.divisions}
        framing={framing}
        interactive
        labels
        onReady={onReady}
        onArrival={onArrival}
        onSelectDivision={toggleFocus}
      />
      <div className="room-vignette" aria-hidden="true" />

      <header className="room-head">
        <Link href="/" className="wordmark room-mark" aria-label="Meridian home">
          <Mark size={20} /> Meridian
        </Link>
        <p className="eyebrow">Year in review · {room.year}</p>
        <h1 className="display room-org">{room.org}</h1>
        <div className="room-flags">
          {room.demo && <span className="flag">Sandbox demo · private to this link</span>}
          {!state.online && (
            <span className="flag flag-warn" role="status">
              Reconnecting
            </span>
          )}
          {state.paused && (
            <button className="flag flag-warn" onClick={actions.resume}>
              Live updates paused · Resume
            </button>
          )}
        </div>
      </header>

      <section className="room-stats" aria-label="Room totals">
        <dl className="figures">
          <div className="figure">
            <dt>Signals</dt>
            <dd className="display" key={stats.total}>
              {stats.total}
            </dd>
          </div>
          <div className="figure">
            <dt>Bridges</dt>
            <dd className="display" key={stats.connectedPairs}>
              {stats.connectedPairs}
              <small>/{stats.possiblePairs}</small>
            </dd>
          </div>
        </dl>
        <KindMeter
          kudos={stats.byKind.kudos}
          friction={stats.byKind.friction}
          promise={stats.byKind.promise}
        />
      </section>

      <nav className="room-legend" aria-label="Divisions">
        <p className="eyebrow">Divisions</p>
        <ul>
          {room.divisions.map((division, index) => {
            const stat = stats.divisions[index];
            return (
              <li key={division.id}>
                <button
                  className={`legend-row ${focused === division.id ? "is-on" : ""} ${focused && focused !== division.id ? "is-off" : ""}`}
                  style={{ "--c": divisionColor(index) } as CSSProperties}
                  aria-pressed={focused === division.id}
                  onClick={() => toggleFocus(division.id)}
                >
                  <span className="dot" />
                  <span className="legend-name">{division.name}</span>
                  <span className="num legend-count">{stat.sent + stat.received}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="legend-kinds">
          {(["kudos", "friction", "promise"] as const).map((kind) => (
            <li key={kind}>
              <span className={`kind-line kind-line-${kind}`} aria-hidden="true" />
              <span>
                <strong>{KIND_COPY[kind].label}</strong> {KIND_COPY[kind].meaning.toLowerCase()}
              </span>
            </li>
          ))}
        </ul>
      </nav>

      <JoinCard code={code} />

      {signals.length === 0 && recapMode === "closed" && (
        <div className="room-empty">
          <p className="display">
            A quiet planet, <em>for now.</em>
          </p>
          <p>Scan the code to send the first signal, or send one from this device.</p>
        </div>
      )}

      <div className="room-bottom">
        <div className="toast-slot" aria-live="polite">
          {toast && recapMode === "closed" && (
            <div className="toast panel" key={toast.seq}>
              <SignalQuote room={room} signal={toast} />
            </div>
          )}
          {recapError && (
            <p className="form-error" role="alert">
              {recapError}
            </p>
          )}
        </div>

        <div className="dock panel" role="toolbar" aria-label="Room actions">
          <button
            className="btn"
            onClick={() => setSheet(sheet === "send" ? "none" : "send")}
            aria-pressed={sheet === "send"}
            aria-keyshortcuts="s"
            title="Send a signal from this device (S)"
          >
            <Send /> <span className="dock-label">Send a signal</span>
          </button>
          <button
            className="btn btn-gold"
            onClick={unwrap}
            disabled={!canUnwrap}
            aria-keyshortcuts="u"
            title={
              canUnwrap
                ? "Unwrap the year (U)"
                : `Needs ${missing} more ${missing === 1 ? "signal" : "signals"}`
            }
          >
            <Sparkle /> Unwrap the year
          </button>
          <span className="dock-divider" aria-hidden="true" />
          <button
            className="btn btn-icon btn-ghost"
            onClick={() => setSheet(sheet === "feed" ? "none" : "feed")}
            aria-pressed={sheet === "feed"}
            aria-label="All signals"
            aria-keyshortcuts="l"
            title="All signals (L)"
          >
            <List />
          </button>
          <button
            className="btn btn-icon btn-ghost"
            onClick={replay}
            disabled={signals.length === 0}
            aria-label="Replay the session"
            aria-keyshortcuts="r"
            title="Replay the session (R)"
          >
            <Replay />
          </button>
          <button
            className="btn btn-icon btn-ghost dock-fullscreen"
            onClick={toggleFullscreen}
            aria-label="Full screen"
            aria-keyshortcuts="f"
            title="Full screen (F)"
          >
            <Expand />
          </button>
        </div>
        {!canUnwrap && signals.length > 0 && (
          <p className="dock-hint">
            {missing} more {missing === 1 ? "signal" : "signals"} and the year can be unwrapped.
          </p>
        )}
      </div>

      {sheet !== "none" && (
        <aside className="sheet panel" aria-label={sheet === "send" ? "Send a signal" : "All signals"}>
          <header className="sheet-head">
            <h2 className="display">{sheet === "send" ? "Send a signal" : "All signals"}</h2>
            <button className="btn btn-icon btn-ghost" onClick={() => setSheet("none")} aria-label="Close">
              <Close />
            </button>
          </header>
          <div className="sheet-body">
            {sheet === "send" ? (
              <SignalForm room={room} onSent={actions.addSignal} successHint="Watch it land on the planet." />
            ) : (
              <Feed room={room} signals={signals} onRemove={hostKey ? removeSignal : undefined} />
            )}
          </div>
        </aside>
      )}

      {recapMode === "loading" && (
        <div className="reading" role="status">
          <p className="eyebrow">Unwrapping {room.year}</p>
          <p className="display reading-line" key={readingLine}>
            {READING_LINES[readingLine]}
            <span className="reading-dots" aria-hidden="true" />
          </p>
          <p className="reading-note">
            {signals.length} signals between {room.divisions.length} divisions
          </p>
        </div>
      )}

      {recapMode === "open" && state.recap && (
        <Recap
          room={room}
          signals={signals}
          recap={state.recap}
          notice={recapNotice}
          stale={!state.recapFresh}
          globe={globe}
          onClose={closeRecap}
        />
      )}
    </div>
  );
}

function KindMeter({ kudos, friction, promise }: { kudos: number; friction: number; promise: number }) {
  const total = kudos + friction + promise;
  if (total === 0) return null;
  const parts = [
    { kind: "kudos", count: kudos, label: "kudos" },
    { kind: "friction", count: friction, label: "friction" },
    { kind: "promise", count: promise, label: promise === 1 ? "promise" : "promises" },
  ] as const;
  return (
    <div className="meter">
      <div className="meter-bar" aria-hidden="true">
        {parts.map((part) => (
          <span key={part.kind} className={`meter-${part.kind}`} style={{ flexGrow: part.count }} />
        ))}
      </div>
      <ul className="meter-legend">
        {parts.map((part) => (
          <li key={part.kind} className={`meter-text-${part.kind}`}>
            <span className="num">{part.count}</span> {part.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
