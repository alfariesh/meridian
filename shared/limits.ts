/** Input limits enforced by the API and mirrored by the forms. */
export const LIMITS = {
  orgMax: 48,
  divisionNameMax: 28,
  divisionsMin: 3,
  divisionsMax: 10,
  messageMin: 3,
  messageMax: 160,
  authorMax: 32,
  /** A room stops accepting signals here; the planet stays readable below it. */
  signalsPerRoom: 600,
  /** The recap needs at least this many signals to say anything useful. */
  recapMinSignals: 6,
} as const;

/** Room codes avoid characters that are easy to misread on a projector. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;

export function normalizeCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function isValidCode(code: string): boolean {
  if (code.length !== CODE_LENGTH) return false;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return false;
  return true;
}
