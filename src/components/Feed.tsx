import { useEffect, useMemo, useState } from "react";
import { KINDS, type Kind, type Room, type Signal } from "../../shared/types.ts";
import { ApiFailure } from "../lib/api.ts";
import { timeAgo } from "../lib/format.ts";
import { KIND_COPY } from "../lib/palette.ts";
import { Trash } from "./Icons.tsx";
import { SignalQuote } from "./SignalForm.tsx";

interface Props {
  room: Room;
  signals: Signal[];
  /** Present only for the host of the room. */
  onRemove?: (seq: number) => Promise<void>;
}

/** Every signal in the room, newest first. The host can remove one. */
export function Feed({ room, signals, onRemove }: Props) {
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Keeps "4 min ago" honest while the list stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const counts = useMemo(() => {
    const result: Record<Kind, number> = { kudos: 0, friction: 0, promise: 0 };
    for (const signal of signals) result[signal.kind]++;
    return result;
  }, [signals]);

  const visible = useMemo(
    () => signals.filter((s) => filter === "all" || s.kind === filter).reverse(),
    [signals, filter],
  );

  async function remove(seq: number) {
    if (!onRemove) return;
    setRemoving(seq);
    setError(null);
    try {
      await onRemove(seq);
    } catch (failure) {
      setError(failure instanceof ApiFailure ? failure.message : "That signal could not be removed.");
    } finally {
      setRemoving(null);
      setConfirming(null);
    }
  }

  if (signals.length === 0) {
    return <p className="feed-empty">No signals yet. The first one will appear here.</p>;
  }

  return (
    <div className="feed">
      <div className="feed-filters" role="group" aria-label="Filter by kind">
        <button className="filter" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          All <span className="num">{signals.length}</span>
        </button>
        {KINDS.map((kind) => (
          <button
            key={kind}
            className={`filter filter-${kind}`}
            aria-pressed={filter === kind}
            onClick={() => setFilter(kind)}
          >
            {KIND_COPY[kind].label} <span className="num">{counts[kind]}</span>
          </button>
        ))}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="feed-empty">Nothing of this kind yet.</p>
      ) : (
        <ol className="feed-list">
          {visible.map((signal) => (
            <li key={signal.seq} className="feed-item">
              <SignalQuote room={room} signal={signal} />
              <div className="feed-meta">
                <time dateTime={signal.createdAt}>{timeAgo(signal.createdAt, now)}</time>
                {onRemove &&
                  (confirming === signal.seq ? (
                    <span className="feed-confirm">
                      Remove from the planet?
                      <button
                        className="link-danger"
                        onClick={() => remove(signal.seq)}
                        disabled={removing !== null}
                      >
                        {removing === signal.seq ? "Removing" : "Remove"}
                      </button>
                      <button
                        className="link"
                        onClick={() => setConfirming(null)}
                        disabled={removing !== null}
                      >
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button
                      className="feed-remove"
                      onClick={() => setConfirming(signal.seq)}
                      aria-label="Remove this signal"
                      title="Remove this signal"
                    >
                      <Trash />
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
