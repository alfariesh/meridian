import { createHash, randomBytes, randomInt } from "node:crypto";
import { getDatabase } from "@netlify/database";
import { CODE_ALPHABET, CODE_LENGTH, LIMITS } from "../shared/limits.ts";
import type { Division, Kind, NewSignal, Recap, Room, RoomSnapshot, Signal } from "../shared/types.ts";
import { fail } from "./http.ts";

type Database = ReturnType<typeof getDatabase>;

let connection: Database | null = null;

/** One connection per function instance, created on first use. */
function db(): Database {
  connection ??= getDatabase();
  return connection;
}

interface RoomRow {
  code: string;
  org: string;
  year: number;
  divisions: Division[] | string;
  host_key_hash: string;
  is_demo: boolean;
  signal_seq: number;
  rev: number;
  recap_fingerprint: string | null;
  recap_at: Date | string | null;
  created_at: Date | string;
}

interface SignalRow {
  seq: number;
  from_div: string;
  to_div: string;
  kind: Kind;
  message: string;
  author: string | null;
  created_at: Date | string;
}

interface RecapRow {
  fingerprint: string;
  source: "ai" | "computed";
  content: Recap | string;
}

const iso = (value: Date | string) => new Date(value).toISOString();
const parse = <T>(value: T | string): T => (typeof value === "string" ? (JSON.parse(value) as T) : value);

function toRoom(row: RoomRow): Room {
  return {
    code: row.code,
    org: row.org,
    year: row.year,
    divisions: parse(row.divisions),
    demo: row.is_demo,
    createdAt: iso(row.created_at),
  };
}

function toSignal(row: SignalRow): Signal {
  return {
    seq: row.seq,
    from: row.from_div,
    to: row.to_div,
    kind: row.kind,
    message: row.message,
    author: row.author,
    createdAt: iso(row.created_at),
  };
}

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function newCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/**
 * Identifies exactly what a recap describes. Author names are left out on
 * purpose: they are never sent to the model, so they cannot change a recap.
 */
export function fingerprint(room: Room, signals: Signal[]): string {
  const payload = JSON.stringify([
    room.org,
    room.year,
    room.divisions.map((d) => [d.id, d.name]),
    signals.map((s) => [s.seq, s.from, s.to, s.kind, s.message]),
  ]);
  return createHash("sha256").update(payload).digest("hex");
}

export interface RoomRecord {
  room: Room;
  hostKeyHash: string;
  rev: number;
  recapFingerprint: string | null;
  recapAt: Date | null;
}

export async function getRoomRecord(code: string): Promise<RoomRecord> {
  const rows = await db().sql<RoomRow>`SELECT * FROM rooms WHERE code = ${code}`;
  const row = rows[0];
  if (!row) fail(404, "That room code does not exist.", "room_not_found");
  return {
    room: toRoom(row),
    hostKeyHash: row.host_key_hash,
    rev: row.rev,
    recapFingerprint: row.recap_fingerprint,
    recapAt: row.recap_at ? new Date(row.recap_at) : null,
  };
}

export async function listSignals(code: string, after = 0): Promise<Signal[]> {
  const rows = await db().sql<SignalRow>`
    SELECT seq, from_div, to_div, kind, message, author, created_at
    FROM signals
    WHERE room_code = ${code} AND seq > ${after} AND NOT hidden
    ORDER BY seq`;
  return rows.map(toSignal);
}

export async function countSignals(code: string): Promise<number> {
  const rows = await db().sql<{ n: number }>`
    SELECT COUNT(*)::int AS n FROM signals WHERE room_code = ${code} AND NOT hidden`;
  return rows[0]?.n ?? 0;
}

export interface CreateRoomInput {
  org: string;
  year: number;
  divisions: Division[];
  demo?: boolean;
}

export async function createRoom(input: CreateRoomInput): Promise<{ room: Room; hostKey: string }> {
  const hostKey = randomBytes(18).toString("base64url");
  const divisions = JSON.stringify(input.divisions);
  // Codes are random, so a collision is rare; retry a few times if one happens.
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode();
    const rows = await db().sql<RoomRow>`
      INSERT INTO rooms (code, org, year, divisions, host_key_hash, is_demo)
      VALUES (${code}, ${input.org}, ${input.year}, ${divisions}::jsonb, ${hashKey(hostKey)}, ${input.demo ?? false})
      ON CONFLICT (code) DO NOTHING
      RETURNING *`;
    if (rows[0]) return { room: toRoom(rows[0]), hostKey };
  }
  fail(503, "Could not reserve a room code. Please try again.", "code_exhausted");
}

/** Rooms created in the last day, to keep a runaway script from filling the database. */
export async function roomsCreatedToday(): Promise<number> {
  const rows = await db().sql<{ n: number }>`
    SELECT COUNT(*)::int AS n FROM rooms WHERE created_at > NOW() - INTERVAL '1 day'`;
  return rows[0]?.n ?? 0;
}

export async function addSignal(code: string, input: NewSignal): Promise<Signal> {
  // The room row hands out the next seq and the insert uses it in one
  // statement, so two people sending at the same moment never collide.
  const rows = await db().sql<SignalRow>`
    WITH next AS (
      UPDATE rooms SET signal_seq = signal_seq + 1
      WHERE code = ${code} AND signal_seq < ${LIMITS.signalsPerRoom}
      RETURNING signal_seq
    )
    INSERT INTO signals (room_code, seq, from_div, to_div, kind, message, author)
    SELECT ${code}, next.signal_seq, ${input.from}, ${input.to}, ${input.kind}, ${input.message}, ${input.author ?? null}
    FROM next
    RETURNING seq, from_div, to_div, kind, message, author, created_at`;
  if (!rows[0]) {
    fail(409, "This room is full. Ask the host to start a new one.", "room_full");
  }
  return toSignal(rows[0]);
}

/** Inserts a prepared list of signals as seq 1..n, spaced out over the past hour. */
export async function seedSignals(code: string, signals: NewSignal[]): Promise<void> {
  if (signals.length === 0) return;
  const spacingSeconds = Math.floor(3000 / signals.length);
  const values = db().sql.values(
    signals.map((s, i) => [
      code,
      i + 1,
      s.from,
      s.to,
      s.kind,
      s.message,
      s.author ?? null,
      new Date(Date.now() - (signals.length - i) * spacingSeconds * 1000).toISOString(),
    ]),
  );
  await db().sql`
    INSERT INTO signals (room_code, seq, from_div, to_div, kind, message, author, created_at)
    VALUES ${values}`;
  await db().sql`UPDATE rooms SET signal_seq = ${signals.length} WHERE code = ${code}`;
}

export async function hideSignal(code: string, seq: number): Promise<boolean> {
  const rows = await db().sql<{ seq: number }>`
    UPDATE signals SET hidden = TRUE
    WHERE room_code = ${code} AND seq = ${seq} AND NOT hidden
    RETURNING seq`;
  if (!rows[0]) return false;
  await db().sql`UPDATE rooms SET rev = rev + 1 WHERE code = ${code}`;
  return true;
}

export async function getRecap(print: string): Promise<Recap | null> {
  const rows = await db()
    .sql<RecapRow>`SELECT fingerprint, source, content FROM recaps WHERE fingerprint = ${print}`;
  return rows[0] ? parse(rows[0].content) : null;
}

export async function saveRecap(print: string, recap: Recap): Promise<void> {
  const content = JSON.stringify(recap);
  // A model-written recap replaces a computed one for the same room state,
  // never the other way round.
  await db().sql`
    INSERT INTO recaps (fingerprint, source, model, signal_count, content)
    VALUES (${print}, ${recap.source}, ${recap.model}, ${recap.signalCount}, ${content}::jsonb)
    ON CONFLICT (fingerprint) DO UPDATE
      SET source = EXCLUDED.source, model = EXCLUDED.model,
          signal_count = EXCLUDED.signal_count, content = EXCLUDED.content,
          created_at = NOW()
      WHERE recaps.source = 'computed' OR EXCLUDED.source = 'ai'`;
}

export async function markRoomRecap(code: string, print: string | null): Promise<void> {
  if (print === null) {
    await db().sql`UPDATE rooms SET recap_at = NOW() WHERE code = ${code}`;
  } else {
    await db().sql`UPDATE rooms SET recap_fingerprint = ${print}, recap_at = NOW() WHERE code = ${code}`;
  }
}

/** Model-written recaps in the last day, across all rooms. */
export async function aiRecapsToday(): Promise<number> {
  const rows = await db().sql<{ n: number }>`
    SELECT COUNT(*)::int AS n FROM recaps
    WHERE source = 'ai' AND created_at > NOW() - INTERVAL '1 day'`;
  return rows[0]?.n ?? 0;
}

/** Sandbox rooms are temporary. Old ones are cleared whenever a new one is made. */
export async function sweepOldDemoRooms(): Promise<void> {
  await db().sql`DELETE FROM rooms WHERE is_demo AND created_at < NOW() - INTERVAL '7 days'`;
}

export async function getSnapshot(code: string): Promise<RoomSnapshot> {
  const record = await getRoomRecord(code);
  const signals = await listSignals(code);
  const current = fingerprint(record.room, signals);
  let recap: Recap | null = null;
  let recapFresh = false;
  if (record.recapFingerprint) {
    recap = await getRecap(record.recapFingerprint);
    recapFresh = recap !== null && record.recapFingerprint === current;
  }
  return { room: record.room, signals, rev: record.rev, recap, recapFresh };
}
