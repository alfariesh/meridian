import { LIMITS, isValidCode, normalizeCode } from "../shared/limits.ts";
import { KINDS, type Division, type Kind, type NewSignal } from "../shared/types.ts";
import { fail } from "./http.ts";

/**
 * Collapses whitespace and removes control and direction-override characters
 * from user text. Zero-width joiners are kept so emoji sequences survive.
 */
export function cleanText(input: unknown): string {
  if (typeof input !== "string") return "";
  return (
    input
      .normalize("NFC")
      // Control characters and line/paragraph separators become spaces.
      .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
      // Invisible format characters (bidi overrides, zero-width spaces) are dropped.
      .replace(/(?!\p{Join_Control})\p{Cf}/gu, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

export function requireCode(raw: string | undefined): string {
  const code = normalizeCode(raw ?? "");
  if (!isValidCode(code)) fail(404, "That room code does not exist.", "room_not_found");
  return code;
}

export interface NewRoomInput {
  org: string;
  year: number;
  divisions: Division[];
}

export function parseNewRoom(body: Record<string, unknown>): NewRoomInput {
  const org = cleanText(body.org);
  if (org.length < 2 || org.length > LIMITS.orgMax) {
    fail(400, `Give your organization a name between 2 and ${LIMITS.orgMax} characters.`, "bad_org");
  }

  const thisYear = new Date().getUTCFullYear();
  const year = body.year === undefined ? thisYear : Number(body.year);
  if (!Number.isInteger(year) || year < 2000 || year > thisYear + 1) {
    fail(400, "Pick a year between 2000 and next year.", "bad_year");
  }

  if (!Array.isArray(body.divisions)) {
    fail(400, "List the divisions that will take part.", "bad_divisions");
  }
  const names: string[] = [];
  const seen = new Set<string>();
  for (const raw of body.divisions as unknown[]) {
    const name = cleanText(raw);
    if (!name) continue;
    if (name.length < 2 || name.length > LIMITS.divisionNameMax) {
      fail(
        400,
        `Division names need 2 to ${LIMITS.divisionNameMax} characters. Check "${name.slice(0, 40)}".`,
        "bad_divisions",
      );
    }
    const key = name.toLowerCase();
    if (seen.has(key)) fail(400, `"${name}" is listed twice.`, "bad_divisions");
    seen.add(key);
    names.push(name);
  }
  if (names.length < LIMITS.divisionsMin || names.length > LIMITS.divisionsMax) {
    fail(
      400,
      `A room needs between ${LIMITS.divisionsMin} and ${LIMITS.divisionsMax} divisions.`,
      "bad_divisions",
    );
  }

  return {
    org,
    year,
    divisions: names.map((name, i) => ({ id: `d${i + 1}`, name })),
  };
}

export function parseNewSignal(body: Record<string, unknown>, divisions: Division[]): NewSignal {
  const ids = new Set(divisions.map((d) => d.id));
  const from = typeof body.from === "string" ? body.from : "";
  const to = typeof body.to === "string" ? body.to : "";
  if (!ids.has(from)) fail(400, "Choose the division you are sending from.", "bad_from");
  if (!ids.has(to)) fail(400, "Choose the division you are sending to.", "bad_to");
  if (from === to) {
    fail(400, "A signal crosses between two different divisions.", "same_division");
  }

  const kind = body.kind as Kind;
  if (!KINDS.includes(kind)) fail(400, "Choose kudos, friction, or promise.", "bad_kind");

  const message = cleanText(body.message);
  if (message.length < LIMITS.messageMin) {
    fail(400, "Write a few words so others know what you mean.", "bad_message");
  }
  if (message.length > LIMITS.messageMax) {
    fail(400, `Keep your signal under ${LIMITS.messageMax} characters.`, "bad_message");
  }

  const author = cleanText(body.author).slice(0, LIMITS.authorMax) || null;
  return { from, to, kind, message, author };
}
