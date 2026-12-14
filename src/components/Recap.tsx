import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { signalsBetween } from "../../shared/stats.ts";
import type { PairStat, Recap as RecapData, Room, Signal } from "../../shared/types.ts";
import type { Globe, Highlight } from "../globe/Globe.ts";
import { kindCount, plural } from "../lib/format.ts";
import { colorOf, nameOf } from "../lib/palette.ts";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Close, Copy, Pause, Play, Replay } from "./Icons.tsx";
import { SignalQuote } from "./SignalForm.tsx";

interface Props {
  room: Room;
  signals: Signal[];
  recap: RecapData;
  /** Why the story was computed rather than written, when that happened. */
  notice: string | null;
  /** True when signals changed after this story was written. */
  stale: boolean;
  globe: RefObject<Globe | null>;
  onClose: () => void;
}

interface Chapter {
  id: string;
  eyebrow: string;
  /** What the planet lights up while this chapter is on screen. */
  highlight: Highlight | null;
  /** Rough reading length, used to pace auto-advance. */
  words: number;
  body: ReactNode;
}

const wordCount = (...parts: Array<string | null | undefined>) =>
  parts.reduce((sum, part) => sum + (part ? part.trim().split(/\s+/).length : 0), 0);

/** The unwrapped story: one short chapter at a time, with the planet following along. */
export function Recap({ room, signals, recap, notice, stale, globe, onClose }: Props) {
  const chapters = useMemo(() => buildChapters(room, signals, recap), [room, signals, recap]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [copied, setCopied] = useState(false);
  const panel = useRef<HTMLElement>(null);

  const chapter = chapters[Math.min(index, chapters.length - 1)];
  const last = index >= chapters.length - 1;
  const seconds = Math.min(22, Math.max(9, 6 + chapter.words / 2.6));

  const go = useCallback(
    (next: number) => setIndex(Math.max(0, Math.min(chapters.length - 1, next))),
    [chapters.length],
  );

  useEffect(() => {
    panel.current?.focus();
  }, []);

  // The planet follows the story.
  useEffect(() => {
    globe.current?.setHighlight(chapter.highlight, { flash: true });
  }, [chapter, globe]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight" || event.key === "PageDown") go(index + 1);
      else if (event.key === "ArrowLeft" || event.key === "PageUp") go(index - 1);
      else if (event.key === " " && !(event.target as HTMLElement).closest("button, a"))
        setPlaying((p) => !p);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, onClose]);

  async function copySummary() {
    const text = summaryText(room, signals, recap);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard access can be refused; fall back to a selection the user can copy.
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  }

  return (
    <section className="recap" ref={panel} tabIndex={-1} aria-label={`${room.org} ${room.year}, unwrapped`}>
      <header className="recap-top">
        <ol className="recap-progress" aria-label="Chapters">
          {chapters.map((item, i) => (
            <li key={item.id}>
              <button
                className={`segment ${i < index ? "is-done" : ""} ${i === index ? "is-current" : ""}`}
                onClick={() => go(i)}
                aria-label={`${item.eyebrow}, chapter ${i + 1} of ${chapters.length}`}
                aria-current={i === index ? "step" : undefined}
              >
                {i === index && (
                  <span
                    // Restarting the animation is what paces the chapter.
                    key={`${index}-${seconds}`}
                    className="segment-fill"
                    style={{
                      animationDuration: `${seconds}s`,
                      animationPlayState: playing && !last ? "running" : "paused",
                    }}
                    onAnimationEnd={() => go(index + 1)}
                  />
                )}
              </button>
            </li>
          ))}
        </ol>
        <button className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close the story">
          <Close />
        </button>
      </header>

      <div className="chapter" key={chapter.id} aria-live="polite">
        <p className="eyebrow chapter-eyebrow">{chapter.eyebrow}</p>
        {chapter.body}
        {last && (
          <div className="recap-end">
            <div className="recap-actions">
              <button className="btn btn-primary" onClick={copySummary}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy the summary"}
              </button>
              <button className="btn" onClick={() => go(0)}>
                <Replay /> Watch again
              </button>
              <button className="btn btn-ghost" onClick={onClose}>
                Back to the planet
              </button>
            </div>
            <p className="recap-source">
              {recap.source === "ai"
                ? `Written by ${recap.model ?? "a model"} through Netlify AI Gateway from ${plural(recap.signalCount, "signal")}. Every number was computed from the room's data.`
                : (notice ?? "This summary was computed from the counts, without a model.")}
            </p>
            {stale && (
              <p className="recap-source">
                Signals have changed since this story was written. Close it and unwrap again for a fresh one.
              </p>
            )}
          </div>
        )}
      </div>

      <footer className="recap-controls">
        <button
          className="btn btn-icon btn-ghost"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          aria-label="Previous chapter"
        >
          <ChevronLeft />
        </button>
        <button
          className="btn btn-icon btn-ghost"
          onClick={() => setPlaying((p) => !p)}
          disabled={last}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing && !last ? <Pause /> : <Play />}
        </button>
        <button
          className="btn btn-icon btn-ghost"
          onClick={() => go(index + 1)}
          disabled={last}
          aria-label="Next chapter"
        >
          <ChevronRight />
        </button>
        <span className="num recap-count">
          {index + 1} / {chapters.length}
        </span>
      </footer>
    </section>
  );
}

function buildChapters(room: Room, signals: Signal[], recap: RecapData): Chapter[] {
  const { stats, story } = recap;
  const bySeq = new Map(signals.map((s) => [s.seq, s]));
  const name = (id: string) => nameOf(room.divisions, id);
  const tint = (id: string) => ({ color: colorOf(room.divisions, id) });
  const quote = (seq: number | null | undefined) => {
    const signal = seq == null ? undefined : bySeq.get(seq);
    return signal ? <SignalQuote room={room} signal={signal} large /> : null;
  };
  const pairTitle = (pair: PairStat) => (
    <h2 className="display chapter-title chapter-pair">
      <span style={tint(pair.a)}>{name(pair.a)}</span>
      <span className="pair-join" aria-hidden="true" />
      <span className="sr-only">and</span>
      <span style={tint(pair.b)}>{name(pair.b)}</span>
    </h2>
  );
  const pairHighlight = (pair: PairStat): Highlight => ({
    seqs: signalsBetween(signals, pair.a, pair.b).map((s) => s.seq),
    divisions: [pair.a, pair.b],
  });

  const chapters: Chapter[] = [];

  chapters.push({
    id: "opening",
    eyebrow: `${room.org} · ${room.year}, unwrapped`,
    highlight: null,
    words: wordCount(story.headline, story.opening) + 8,
    body: (
      <>
        <h2 className="display chapter-headline">{story.headline}</h2>
        <p className="chapter-text">{story.opening}</p>
        <dl className="chapter-figures">
          <div>
            <dd className="display">{stats.total}</dd>
            <dt>signals</dt>
          </div>
          <div>
            <dd className="display">
              {stats.connectedPairs}
              <small>/{stats.possiblePairs}</small>
            </dd>
            <dt>pairs of divisions connected</dt>
          </div>
          {stats.voices > 1 && (
            <div>
              <dd className="display">{stats.voices}</dd>
              <dt>named voices</dt>
            </div>
          )}
        </dl>
      </>
    ),
  });

  if (stats.strongestBridge && story.bridge) {
    const pair = stats.strongestBridge;
    chapters.push({
      id: "bridge",
      eyebrow: "The strongest bridge",
      highlight: pairHighlight(pair),
      words: wordCount(story.bridge.body) + 30,
      body: (
        <>
          {pairTitle(pair)}
          <p className="chapter-stat chapter-stat-kudos">
            {kindCount("kudos", pair.kudos)}, more than any other pair
          </p>
          <p className="chapter-text">{story.bridge.body}</p>
          {quote(story.bridge.quoteSeq)}
        </>
      ),
    });
  }

  if (stats.roughestCrossing && story.friction) {
    const pair = stats.roughestCrossing;
    chapters.push({
      id: "friction",
      eyebrow: "The roughest crossing",
      highlight: pairHighlight(pair),
      words: wordCount(story.friction.body) + 30,
      body: (
        <>
          {pairTitle(pair)}
          <p className="chapter-stat chapter-stat-friction">
            {kindCount("friction", pair.friction)} between them, the most of any pair
          </p>
          <p className="chapter-text">{story.friction.body}</p>
          {quote(story.friction.quoteSeq)}
        </>
      ),
    });
  }

  story.themes.forEach((theme, i) => {
    const quotes = theme.seqs
      .map((seq) => bySeq.get(seq))
      .filter((s): s is Signal => Boolean(s))
      .slice(0, 2);
    chapters.push({
      id: `theme-${i}`,
      eyebrow: `What runs through the year · ${i + 1} of ${story.themes.length}`,
      highlight: { seqs: theme.seqs },
      words: wordCount(theme.title, theme.insight) + quotes.length * 22,
      body: (
        <>
          <h2 className="display chapter-title">{theme.title}</h2>
          <p className={`chapter-stat chapter-stat-${theme.tone}`}>
            {theme.tone === "bright"
              ? "Working well"
              : theme.tone === "tense"
                ? "Needs attention"
                : "A bit of both"}{" "}
            · {plural(theme.seqs.length, "signal")}
          </p>
          <p className="chapter-text">{theme.insight}</p>
          <div className="chapter-quotes">
            {quotes.map((signal) => (
              <SignalQuote key={signal.seq} room={room} signal={signal} />
            ))}
          </div>
        </>
      ),
    });
  });

  if (stats.quietest && story.quiet) {
    const quiet = stats.quietest;
    const missing = stats.unconnected
      .filter((pair) => pair.a === quiet.id || pair.b === quiet.id)
      .map((pair) => (pair.a === quiet.id ? pair.b : pair.a));
    chapters.push({
      id: "quiet",
      eyebrow: "The quiet side of the planet",
      highlight: { divisions: [quiet.id] },
      words: wordCount(story.quiet.body) + 16,
      body: (
        <>
          <h2 className="display chapter-title" style={tint(quiet.id)}>
            {name(quiet.id)}
          </h2>
          <p className="chapter-stat">
            {plural(quiet.sent + quiet.received, "signal")} in or out · connected to {quiet.partners} of{" "}
            {room.divisions.length - 1} divisions
          </p>
          <p className="chapter-text">{story.quiet.body}</p>
          {missing.length > 0 && (
            <p className="chapter-missing">
              <span>No signal yet with</span>
              {missing.map((id) => (
                <span key={id} className="missing-chip" style={tint(id)}>
                  {name(id)}
                </span>
              ))}
            </p>
          )}
        </>
      ),
    });
  }

  if (story.commitments.length > 0) {
    const involved = [...new Set(story.commitments.flatMap((c) => [c.from, c.to]))];
    chapters.push({
      id: "commitments",
      eyebrow: `${story.commitments.length === 1 ? "A promise" : "Promises"} worth making`,
      highlight: { divisions: involved },
      words: wordCount(...story.commitments.flatMap((c) => [c.action, c.because])) + 12,
      body: (
        <>
          <h2 className="display chapter-title">
            For next year, <em>from what you said.</em>
          </h2>
          <ol className="commitments">
            {story.commitments.map((commitment, i) => (
              <li key={i} className="commitment">
                <p className="route">
                  <span style={tint(commitment.from)}>{name(commitment.from)}</span>
                  <ArrowRight />
                  <span style={tint(commitment.to)}>{name(commitment.to)}</span>
                </p>
                <p className="commitment-action">{commitment.action}</p>
                <p className="commitment-because">{commitment.because}</p>
              </li>
            ))}
          </ol>
          {stats.byKind.promise > 0 && (
            <p className="chapter-stat chapter-stat-promise">
              {plural(stats.byKind.promise, "promise")} already made in the room
            </p>
          )}
        </>
      ),
    });
  }

  chapters.push({
    id: "closing",
    eyebrow: `Until ${room.year + 1}`,
    highlight: null,
    words: wordCount(story.closing),
    body: <h2 className="display chapter-headline chapter-closing">{story.closing}</h2>,
  });

  return chapters;
}

/** The story as plain text, for pasting into a chat or an email. */
function summaryText(room: Room, signals: Signal[], recap: RecapData): string {
  const { stats, story } = recap;
  const bySeq = new Map(signals.map((s) => [s.seq, s]));
  const name = (id: string) => nameOf(room.divisions, id);
  const quoted = (seq: number | null) => {
    const signal = seq == null ? undefined : bySeq.get(seq);
    return signal ? [`> ${signal.message}`, ""] : [];
  };

  const lines: string[] = [
    `# ${story.headline}`,
    `${room.org} · ${room.year} in review · ${plural(stats.total, "signal")} between ${room.divisions.length} divisions`,
    "",
    story.opening,
    "",
  ];
  if (stats.strongestBridge && story.bridge) {
    lines.push(
      `## The strongest bridge: ${name(stats.strongestBridge.a)} and ${name(stats.strongestBridge.b)}`,
      story.bridge.body,
      "",
      ...quoted(story.bridge.quoteSeq),
    );
  }
  if (stats.roughestCrossing && story.friction) {
    lines.push(
      `## The roughest crossing: ${name(stats.roughestCrossing.a)} and ${name(stats.roughestCrossing.b)}`,
      story.friction.body,
      "",
      ...quoted(story.friction.quoteSeq),
    );
  }
  if (story.themes.length > 0) {
    lines.push("## What runs through the year", ...story.themes.map((t) => `- ${t.title}: ${t.insight}`), "");
  }
  if (stats.quietest && story.quiet) {
    lines.push(`## The quiet side: ${name(stats.quietest.id)}`, story.quiet.body, "");
  }
  if (story.commitments.length > 0) {
    lines.push(
      "## Promises worth making",
      ...story.commitments.map(
        (c, i) => `${i + 1}. ${name(c.from)} to ${name(c.to)}: ${c.action} (${c.because})`,
      ),
      "",
    );
  }
  lines.push(story.closing);
  return lines.join("\n");
}
