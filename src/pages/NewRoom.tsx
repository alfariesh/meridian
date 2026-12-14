import { useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { LIMITS } from "../../shared/limits.ts";
import type { Division } from "../../shared/types.ts";
import { GlobeView } from "../components/GlobeView.tsx";
import { ArrowRight, Close, Mark, Plus } from "../components/Icons.tsx";
import { ApiFailure, api } from "../lib/api.ts";
import { divisionColor } from "../lib/palette.ts";
import { Link, navigate } from "../lib/router.tsx";
import { hostKeys } from "../lib/storage.ts";
import { useViewport } from "../lib/useViewport.ts";

const TEMPLATES: Array<{ label: string; divisions: string[] }> = [
  {
    label: "Product company",
    divisions: [
      "Product",
      "Engineering",
      "Design",
      "Sales",
      "Marketing",
      "Customer Success",
      "People",
      "Finance",
    ],
  },
  {
    label: "Agency or studio",
    divisions: ["Strategy", "Creative", "Production", "Client Services", "Operations", "Finance"],
  },
  {
    label: "Manufacturer",
    divisions: ["R&D", "Production", "Supply Chain", "Quality", "Sales", "IT", "People", "Finance"],
  },
];

// Shown on the preview planet before any division has been named.
const PLACEHOLDER: Division[] = [1, 2, 3, 4, 5].map((n) => ({ id: `d${n}`, name: "" }));

/** Where a host names the organization and its divisions. */
export function NewRoom() {
  const viewport = useViewport();
  const thisYear = new Date().getFullYear();
  const [org, setOrg] = useState("");
  const [year, setYear] = useState(thisYear);
  const [divisions, setDivisions] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef<HTMLInputElement>(null);

  const full = divisions.length >= LIMITS.divisionsMax;
  const enough = divisions.length >= LIMITS.divisionsMin;

  const preview: Division[] = useMemo(
    () => (divisions.length > 0 ? divisions.map((name, i) => ({ id: `d${i + 1}`, name })) : PLACEHOLDER),
    [divisions],
  );
  const framing = useMemo(
    () => (viewport.portrait ? { cx: 0.5, cy: 0.45, r: 0.32 } : { cx: 0.5, cy: 0.48, r: 0.3 }),
    [viewport.portrait],
  );

  /** Adds one or more names, typed or pasted as a comma- or line-separated list. */
  function addDivisions(raw: string) {
    const names = raw
      .split(/[,;\n]+/)
      .map((name) => name.replace(/\s+/g, " ").trim().slice(0, LIMITS.divisionNameMax))
      .filter((name) => name.length >= 2);
    if (names.length === 0) return;
    setError(null);
    setDivisions((current) => {
      const next = [...current];
      for (const name of names) {
        if (next.length >= LIMITS.divisionsMax) break;
        if (!next.some((existing) => existing.toLowerCase() === name.toLowerCase())) next.push(name);
      }
      return next;
    });
    setDraft("");
  }

  function onDraftKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addDivisions(draft);
    } else if (event.key === "Backspace" && draft === "" && divisions.length > 0) {
      setDivisions((current) => current.slice(0, -1));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (creating) return;
    // A name still sitting in the input counts.
    const pending = draft.trim();
    const all =
      pending.length >= 2 && !full && !divisions.some((d) => d.toLowerCase() === pending.toLowerCase())
        ? [...divisions, pending]
        : divisions;

    if (org.trim().length < 2) return setError("Give your organization a name.");
    if (all.length < LIMITS.divisionsMin) {
      return setError(`Add at least ${LIMITS.divisionsMin} divisions. A signal needs somewhere to go.`);
    }

    setCreating(true);
    setError(null);
    try {
      const { room, hostKey } = await api.createRoom({ org: org.trim(), year, divisions: all });
      hostKeys.set(room.code, hostKey);
      navigate(`/r/${room.code}`);
    } catch (failure) {
      setError(
        failure instanceof ApiFailure ? failure.message : "The room could not be created. Please try again.",
      );
      setCreating(false);
    }
  }

  return (
    <div className="newroom">
      <div className="newroom-form-side">
        <header className="newroom-head">
          <Link href="/" className="wordmark" aria-label="Meridian home">
            <Mark /> Meridian
          </Link>
        </header>

        <form className="newroom-form" onSubmit={submit} noValidate>
          <div>
            <p className="eyebrow">Start a room</p>
            <h1 className="display newroom-title">
              Name the planet, <em>then its continents.</em>
            </h1>
          </div>

          <div className="newroom-row">
            <div className="field">
              <label htmlFor="org">Organization</label>
              <input
                id="org"
                className="input"
                value={org}
                maxLength={LIMITS.orgMax}
                placeholder="Your company, department or community"
                autoComplete="organization"
                onChange={(event) => setOrg(event.target.value)}
              />
            </div>
            <div className="field field-year">
              <label htmlFor="year">Year in review</label>
              <select
                id="year"
                className="input"
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              >
                {[thisYear, thisYear - 1].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="division">
              Divisions{" "}
              <span className="optional">
                {divisions.length} of {LIMITS.divisionsMax} · at least {LIMITS.divisionsMin}
              </span>
            </label>
            {/* Clicking anywhere in the box focuses the input, like a text field. */}
            <div className="tag-input" onClick={() => draftRef.current?.focus()}>
              {divisions.map((name, index) => (
                <span key={name} className="tag" style={{ "--c": divisionColor(index) } as CSSProperties}>
                  <span className="dot" />
                  {name}
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDivisions((current) => current.filter((d) => d !== name));
                    }}
                  >
                    <Close />
                  </button>
                </span>
              ))}
              {!full && (
                <input
                  id="division"
                  ref={draftRef}
                  value={draft}
                  maxLength={LIMITS.divisionNameMax}
                  placeholder={divisions.length === 0 ? "Type a name and press Enter" : "Add another"}
                  autoComplete="off"
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onDraftKey}
                  onBlur={() => addDivisions(draft)}
                  onPaste={(event) => {
                    const text = event.clipboardData.getData("text");
                    if (/[,;\n]/.test(text)) {
                      event.preventDefault();
                      addDivisions(text);
                    }
                  }}
                />
              )}
            </div>
            <div className="templates">
              <span>Or start from</span>
              {TEMPLATES.map((template) => (
                <button
                  key={template.label}
                  type="button"
                  className="template"
                  onClick={() => {
                    setDivisions(template.divisions);
                    setDraft("");
                    setError(null);
                  }}
                >
                  <Plus /> {template.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="newroom-submit">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={creating}
              aria-disabled={!enough || org.trim().length < 2}
            >
              {creating ? <span className="spinner" aria-hidden="true" /> : null}
              {creating ? "Creating your room" : "Create the room"}
              {!creating && <ArrowRight />}
            </button>
            <p>
              You get a screen to share and a code for phones. Anyone with the code can send signals and read
              them, so keep it inside the group.
            </p>
          </div>
        </form>
      </div>

      <div className="newroom-preview" aria-hidden="true">
        <GlobeView
          key={viewport.portrait ? "portrait" : "wide"}
          divisions={preview}
          framing={framing}
          interactive
          labels
        />
        <p className="newroom-caption">
          {divisions.length === 0
            ? "Each division becomes a continent"
            : `${org.trim() || "Your planet"} · ${divisions.length} ${divisions.length === 1 ? "continent" : "continents"}`}
        </p>
      </div>
    </div>
  );
}
