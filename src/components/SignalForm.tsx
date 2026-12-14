import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { LIMITS } from "../../shared/limits.ts";
import { KINDS, type Kind, type Room, type Signal } from "../../shared/types.ts";
import { ApiFailure, api } from "../lib/api.ts";
import { KIND_COPY, colorOf, divisionColor, nameOf } from "../lib/palette.ts";
import { sender } from "../lib/storage.ts";
import { ArrowRight, Check, Send } from "./Icons.tsx";

interface Props {
  room: Room;
  /** Called with the stored signal once the server has accepted it. */
  onSent?: (signal: Signal) => void;
  /** Where the sender can watch the signal land, shown after sending. */
  successHint?: string;
}

/** The form people use to send a signal, on a phone or from the shared screen. */
export function SignalForm({ room, onSent, successHint }: Props) {
  const id = useId();
  const remembered = useRef(sender.get(room.code));
  const knownDivision = room.divisions.some((d) => d.id === remembered.current?.division);

  const [from, setFrom] = useState(knownDivision ? remembered.current!.division : "");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState<Kind>("kudos");
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState(remembered.current?.author ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Signal | null>(null);
  const [count, setCount] = useState(0);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  const trimmed = message.trim();
  const remaining = LIMITS.messageMax - message.length;
  const ready = Boolean(from && to && trimmed.length >= LIMITS.messageMin && remaining >= 0);

  // Changing your own division can make the chosen recipient invalid.
  useEffect(() => {
    if (to && to === from) setTo("");
  }, [from, to]);

  useEffect(() => {
    if (sent) successRef.current?.focus();
  }, [sent]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (!from) return setError("Choose the division you are in.");
    if (!to) return setError("Choose the division this signal is for.");
    if (trimmed.length < LIMITS.messageMin)
      return setError("Write a few words so others know what you mean.");
    if (remaining < 0) return setError(`Keep your signal under ${LIMITS.messageMax} characters.`);

    setSending(true);
    setError(null);
    try {
      const { signal } = await api.sendSignal(room.code, {
        from,
        to,
        kind,
        message: trimmed,
        author: author.trim() || null,
      });
      sender.set(room.code, { division: from, author: author.trim() });
      setSent(signal);
      setCount((c) => c + 1);
      onSent?.(signal);
    } catch (failure) {
      setError(
        failure instanceof ApiFailure ? failure.message : "Your signal could not be sent. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }

  function another() {
    setSent(null);
    setTo("");
    setMessage("");
    setError(null);
    requestAnimationFrame(() => messageRef.current?.focus());
  }

  if (sent) {
    return (
      <div className="sent" ref={successRef} tabIndex={-1} role="status">
        <SentArc
          from={colorOf(room.divisions, sent.from)}
          to={colorOf(room.divisions, sent.to)}
          kind={sent.kind}
        />
        <h2 className="display sent-title">
          Sent. <em>It is on the planet.</em>
        </h2>
        <SignalQuote room={room} signal={sent} />
        {successHint && <p className="sent-hint">{successHint}</p>}
        <button className="btn btn-primary sent-again" onClick={another}>
          Send another <ArrowRight />
        </button>
        <p className="sent-count">
          {count === 1 ? "Your first signal in this room." : `${count} signals from you so far.`}
        </p>
      </div>
    );
  }

  return (
    <form className="signal-form" onSubmit={submit} noValidate>
      <fieldset className="choice">
        <legend>
          <span className="step-tag">1</span> Your division
        </legend>
        <div className="chips">
          {room.divisions.map((division, index) => (
            <label
              key={division.id}
              className="chip"
              style={{ "--c": divisionColor(index) } as CSSProperties}
            >
              <input
                type="radio"
                name={`${id}-from`}
                value={division.id}
                checked={from === division.id}
                onChange={() => setFrom(division.id)}
              />
              <span className="dot" />
              {division.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice">
        <legend>
          <span className="step-tag">2</span> A division you worked with
        </legend>
        <div className="chips">
          {room.divisions.map((division, index) => (
            <label
              key={division.id}
              className={`chip ${division.id === from ? "is-self" : ""}`}
              style={{ "--c": divisionColor(index) } as CSSProperties}
            >
              <input
                type="radio"
                name={`${id}-to`}
                value={division.id}
                checked={to === division.id}
                disabled={division.id === from}
                onChange={() => setTo(division.id)}
              />
              <span className="dot" />
              {division.name}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice">
        <legend>
          <span className="step-tag">3</span> What kind of signal?
        </legend>
        <div className="kind-cards">
          {KINDS.map((option) => (
            <label key={option} className={`kind-card kind-card-${option}`}>
              <input
                type="radio"
                name={`${id}-kind`}
                value={option}
                checked={kind === option}
                onChange={() => setKind(option)}
              />
              <span className={`kind-line kind-line-${option}`} aria-hidden="true" />
              <strong>{KIND_COPY[option].label}</strong>
              <small>{KIND_COPY[option].prompt}</small>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor={`${id}-message`}>
          <span className="step-tag">4</span> In a sentence or two
        </label>
        <textarea
          id={`${id}-message`}
          ref={messageRef}
          className="input"
          rows={3}
          value={message}
          placeholder={KIND_COPY[kind].placeholder}
          aria-describedby={`${id}-count`}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="field-foot">
          <span>
            {to && from
              ? `From ${nameOf(room.divisions, from)} to ${nameOf(room.divisions, to)}. Everyone in the room will see it.`
              : "Everyone in the room will see it."}
          </span>
          <span id={`${id}-count`} className={`num ${remaining < 0 ? "is-over" : ""}`} aria-live="polite">
            {remaining < 30 ? remaining : ""}
          </span>
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${id}-author`}>
          Your name <span className="optional">optional</span>
        </label>
        <input
          id={`${id}-author`}
          className="input"
          value={author}
          maxLength={LIMITS.authorMax}
          autoComplete="given-name"
          placeholder="Leave empty to stay anonymous"
          onChange={(event) => setAuthor(event.target.value)}
        />
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button
        className="btn btn-primary signal-submit"
        type="submit"
        disabled={sending}
        aria-disabled={!ready}
      >
        {sending ? <span className="spinner" aria-hidden="true" /> : <Send />}
        {sending ? "Sending" : "Send signal"}
      </button>
    </form>
  );
}

/** A signal shown as a quotation, used in the form, the feed and the recap. */
export function SignalQuote({ room, signal, large }: { room: Room; signal: Signal; large?: boolean }) {
  return (
    <figure className={`quote quote-${signal.kind} ${large ? "quote-large" : ""}`}>
      <figcaption className="quote-route">
        <span className={`kind-tag kind-tag-${signal.kind}`}>{KIND_COPY[signal.kind].label}</span>
        <span className="route">
          <span style={{ color: colorOf(room.divisions, signal.from) }}>
            {nameOf(room.divisions, signal.from)}
          </span>
          <ArrowRight />
          <span style={{ color: colorOf(room.divisions, signal.to) }}>
            {nameOf(room.divisions, signal.to)}
          </span>
        </span>
      </figcaption>
      <blockquote>{signal.message}</blockquote>
      {signal.author && <p className="quote-author">{signal.author}</p>}
    </figure>
  );
}

/** The little drawing shown after sending: an arc leaving one dot for another. */
function SentArc({ from, to, kind }: { from: string; to: string; kind: Kind }) {
  const stroke = kind === "kudos" ? "url(#sent-gradient)" : kind === "friction" ? "#ff5468" : "#ffd166";
  return (
    <svg className="sent-arc" viewBox="0 0 240 96" aria-hidden="true">
      <defs>
        <linearGradient id="sent-gradient" x1="0" x2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <path
        className="sent-arc-path"
        d="M24 78 C 72 6, 168 6, 216 78"
        fill="none"
        stroke={stroke}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={kind === "friction" ? "9 8" : undefined}
        pathLength={kind === "friction" ? undefined : 1}
      />
      <circle cx="24" cy="78" r="7" fill={from} />
      <circle className="sent-arc-end" cx="216" cy="78" r="7" fill={to} />
      <g className="sent-arc-check" transform="translate(108 34)">
        <circle cx="12" cy="12" r="14" fill="#0b0f1a" stroke="rgba(255,255,255,0.25)" />
        <g transform="translate(2 2)" color="#f4f0e8">
          <Check />
        </g>
      </g>
    </svg>
  );
}
