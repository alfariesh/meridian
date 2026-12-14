import { useCallback, useMemo, useState, type FormEvent } from "react";
import { DEMO_DIVISIONS } from "../../shared/demo.ts";
import { CODE_LENGTH, isValidCode, normalizeCode } from "../../shared/limits.ts";
import { GlobeView } from "../components/GlobeView.tsx";
import { ArrowRight, Mark, Sparkle } from "../components/Icons.tsx";
import type { Globe } from "../globe/Globe.ts";
import { ApiFailure, api } from "../lib/api.ts";
import { DEMO_PLANET_SIGNALS } from "../lib/demoPlanet.ts";
import { Link, navigate } from "../lib/router.tsx";
import { hostKeys } from "../lib/storage.ts";
import { useViewport } from "../lib/useViewport.ts";

export function Landing() {
  const viewport = useViewport();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState(false);

  // Wide screens: copy on the left, the whole planet on the right.
  // Upright phones: copy on top, the planet rising from the bottom edge.
  const framing = useMemo(
    () => (viewport.portrait ? { cx: 0.5, cy: 1.15, r: 0.66 } : { cx: 0.745, cy: 0.53, r: 0.4 }),
    [viewport.portrait],
  );

  const onReady = useCallback((globe: Globe | null) => {
    if (!globe) return;
    globe.intro(2.6);
    globe.setSignals(DEMO_PLANET_SIGNALS, "timelapse");
  }, []);

  async function openDemo() {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const { room, hostKey } = await api.createDemo();
      hostKeys.set(room.code, hostKey);
      navigate(`/r/${room.code}`);
    } catch (failure) {
      setError(
        failure instanceof ApiFailure ? failure.message : "The demo could not be opened. Please try again.",
      );
      setOpening(false);
    }
  }

  function joinByCode(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeCode(code);
    if (!isValidCode(normalized)) {
      setCodeError(true);
      return;
    }
    navigate(`/r/${normalized}/join`);
  }

  return (
    <div className="landing">
      <section className="hero">
        <GlobeView
          key={viewport.portrait ? "portrait" : "wide"}
          divisions={DEMO_DIVISIONS}
          framing={framing}
          interactive
          // Upright phones show only the top of the planet, under the copy, so the names would crowd it.
          labels={!viewport.portrait}
          onReady={onReady}
        />
        <div className="hero-shade" aria-hidden="true" />

        <div className="hero-key">
          <p className="eyebrow">Sample planet · Halcyon Roasters</p>
          <p className="hero-key-text">Each continent is a team. Each arc is a signal between two of them.</p>
          <ul className="hero-key-kinds">
            {(["kudos", "friction", "promise"] as const).map((kind) => (
              <li key={kind}>
                <span className={`kind-line kind-line-${kind}`} aria-hidden="true" />
                {kind[0].toUpperCase() + kind.slice(1)}
              </li>
            ))}
          </ul>
        </div>

        <header className="topbar">
          <Link href="/" className="wordmark" aria-label="Meridian home">
            <Mark /> Meridian
          </Link>
          <form className="code-form" onSubmit={joinByCode} noValidate>
            <label htmlFor="join-code" className="sr-only">
              Room code
            </label>
            <input
              id="join-code"
              className={`input code-input ${codeError ? "is-invalid" : ""}`}
              placeholder="Room code"
              value={code}
              maxLength={CODE_LENGTH + 2}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={codeError}
              aria-describedby={codeError ? "join-code-error" : undefined}
              onChange={(event) => {
                setCode(event.target.value.toUpperCase());
                setCodeError(false);
              }}
            />
            <button className="btn btn-small" type="submit">
              Join
            </button>
            {codeError && (
              <p id="join-code-error" className="code-error" role="alert">
                Codes have {CODE_LENGTH} letters and numbers.
              </p>
            )}
          </form>
        </header>

        <div className="hero-copy">
          <p className="eyebrow">A year in review for the whole organization</p>
          <h1 className="display hero-title">
            Every team's year, <em>on one planet.</em>
          </h1>
          <p className="hero-lede">
            Meridian turns your year-end retrospective into a living planet. Everyone sends signals to the
            teams they worked with: kudos, friction, and promises for next year. Then AI unwraps the story no
            single team could see.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={openDemo} disabled={opening}>
              {opening ? <span className="spinner" aria-hidden="true" /> : <Sparkle />}
              {opening ? "Opening your demo room" : "Open the live demo"}
            </button>
            <Link href="/new" className="btn">
              Start a room for your team <ArrowRight />
            </Link>
          </div>
          {error && (
            <p className="form-error hero-error" role="alert">
              {error}
            </p>
          )}
          <p className="hero-note">
            No sign-up. The demo opens a private copy of a fictional company's year.
          </p>
        </div>
      </section>

      <main className="below">
        <section className="steps" aria-labelledby="how-title">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="display section-title">
            One screen, every phone in the room, <em>twenty minutes.</em>
          </h2>
          <ol className="step-grid">
            <li className="step">
              <span className="step-number display">1</span>
              <h3>Open a room</h3>
              <p>
                Name your organization and list its divisions. Each one becomes a continent on your planet.
              </p>
            </li>
            <li className="step">
              <span className="step-number display">2</span>
              <h3>Send signals</h3>
              <p>
                People scan the code and send a few words to a team they worked with. Each signal lands on the
                shared screen as an arc of light, the moment it is sent.
              </p>
            </li>
            <li className="step">
              <span className="step-number display">3</span>
              <h3>Unwrap the year</h3>
              <p>
                AI reads every signal and writes the story: the strongest bridge, the roughest crossing, the
                quiet side of the planet, and three promises worth making.
              </p>
            </li>
          </ol>
        </section>

        <section className="kinds" aria-labelledby="kinds-title">
          <div>
            <p className="eyebrow">Three kinds of signal</p>
            <h2 id="kinds-title" className="display section-title">
              Honest enough to be <em>useful.</em>
            </h2>
            <p className="section-text">
              A retrospective that only collects praise changes nothing. Meridian gives thanks, problems and
              commitments the same weight, and always between two teams, never about one person.
            </p>
          </div>
          <ul className="kind-list">
            <li className="kind-row">
              <span className="kind-line kind-line-kudos" aria-hidden="true" />
              <div>
                <h3>Kudos</h3>
                <p>What worked between two teams. Drawn in both teams' colors.</p>
              </div>
            </li>
            <li className="kind-row">
              <span className="kind-line kind-line-friction" aria-hidden="true" />
              <div>
                <h3>Friction</h3>
                <p>What got stuck between them. A broken red line that never quite arrives.</p>
              </div>
            </li>
            <li className="kind-row">
              <span className="kind-line kind-line-promise" aria-hidden="true" />
              <div>
                <h3>Promise</h3>
                <p>A commitment for next year. A fine gold line, lit from both ends.</p>
              </div>
            </li>
          </ul>
        </section>

        <section className="built" aria-labelledby="built-title">
          <p className="eyebrow">Under the surface</p>
          <h2 id="built-title" className="display section-title">
            Two Netlify primitives <em>do the heavy lifting.</em>
          </h2>
          <div className="built-grid">
            <article className="built-card panel">
              <h3>Netlify Database</h3>
              <p>
                Rooms, signals and stories live in Postgres. A phone at the back of the room and the screen at
                the front read the same rows, so a signal sent from one appears on the other within seconds.
              </p>
            </article>
            <article className="built-card panel">
              <h3>Netlify AI Gateway</h3>
              <p>
                The story is written by Claude through the gateway, with no API key anywhere in the project.
                Every number in it is computed from the data first, so the story can be vivid without making
                anything up.
              </p>
            </article>
          </div>
          <div className="closing-cta">
            <button className="btn btn-primary" onClick={openDemo} disabled={opening}>
              {opening ? <span className="spinner" aria-hidden="true" /> : <Sparkle />}
              {opening ? "Opening your demo room" : "Open the live demo"}
            </button>
            <Link href="/new" className="btn">
              Start a room for your team <ArrowRight />
            </Link>
          </div>
        </section>
      </main>

      <footer className="footer">
        <span className="wordmark">
          <Mark size={18} /> Meridian
        </span>
        <span>
          Built for Netlify Unwrapped 2026. Halcyon Roasters, the company in the demo, is fictional.
        </span>
      </footer>
    </div>
  );
}
