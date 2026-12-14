import { Mark } from "../components/Icons.tsx";
import { SignalForm } from "../components/SignalForm.tsx";
import { Link } from "../lib/router.tsx";
import { useRoom } from "../lib/useRoom.ts";
import { NotFound } from "./NotFound.tsx";

/** What a participant sees after scanning the code on the shared screen. */
export function Join({ code }: { code: string }) {
  // The phone only needs the room itself, so it does not poll for signals.
  const [state, actions] = useRoom(code, { live: false });

  if (state.status === "missing") return <NotFound reason="room" />;

  return (
    <div className="join">
      <header className="join-head">
        <Link href="/" className="wordmark" aria-label="Meridian home">
          <Mark size={20} /> Meridian
        </Link>
        <span className="join-code num">{code}</span>
      </header>

      <main className="join-main">
        {state.status === "loading" && (
          <div className="join-loading" role="status">
            <span className="spinner" aria-hidden="true" /> Finding your room
          </div>
        )}

        {state.status === "error" && (
          <div className="join-problem">
            <p className="form-error" role="alert">
              {state.error}
            </p>
            <button className="btn" onClick={actions.reload}>
              Try again
            </button>
          </div>
        )}

        {state.status === "ready" && state.room && (
          <>
            <div className="join-intro">
              <p className="eyebrow">Year in review · {state.room.year}</p>
              <h1 className="display join-title">{state.room.org}</h1>
              <p className="join-lede">
                Send a signal to a team you worked with this year. It lands on the shared planet the moment
                you send it.
              </p>
            </div>
            <SignalForm room={state.room} successHint="Look at the shared screen to watch it land." />
            <p className="join-foot">
              <Link href={`/r/${code}`}>Open the planet on this device</Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
