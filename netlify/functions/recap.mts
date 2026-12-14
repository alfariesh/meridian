import type { Config } from "@netlify/functions";
import { fail, handle, json } from "../../server/http.ts";
import { aiAvailable, recapModel, writeComputedRecap, writeRecapWithAI } from "../../server/recap.ts";
import {
  aiRecapsToday,
  fingerprint,
  getRecap,
  getRoomRecord,
  listSignals,
  markRoomRecap,
  saveRecap,
} from "../../server/store.ts";
import { requireCode } from "../../server/validate.ts";
import { isUntouchedDemo } from "../../shared/demo.ts";
import { LIMITS } from "../../shared/limits.ts";
import type { Recap } from "../../shared/types.ts";

const ROOM_COOLDOWN_MS = 8000;

function dailyCap(): number {
  const raw = Number.parseInt(Netlify.env.get("MERIDIAN_DAILY_AI_RECAPS") ?? "", 10);
  return Number.isInteger(raw) && raw >= 0 ? raw : 40;
}

interface RecapResponse {
  recap: Recap;
  /** True when this exact room state had already been unwrapped. */
  cached: boolean;
  /** Set when a model could not be used and the summary was computed instead. */
  notice: string | null;
}

/**
 * POST /api/rooms/:code/recap
 *
 * Unwraps the room. A recap is stored under a fingerprint of the signals it
 * describes, so asking again for an unchanged room costs nothing, and the
 * model is only called when there is something new to say.
 */
export default handle(async (req, params) => {
  if (req.method !== "POST") fail(405, "Method not allowed.", "method");
  const code = requireCode(params.code);
  const record = await getRoomRecord(code);
  const signals = await listSignals(code);

  if (signals.length < LIMITS.recapMinSignals) {
    fail(
      400,
      `The story needs at least ${LIMITS.recapMinSignals} signals. This room has ${signals.length}.`,
      "too_few",
    );
  }

  const print = fingerprint(record.room, signals);
  const canUseAI = aiAvailable();
  const stored = await getRecap(print);
  if (stored && (stored.source === "ai" || !canUseAI)) {
    await markRoomRecap(code, print);
    const body: RecapResponse = { recap: stored, cached: true, notice: null };
    return json(body);
  }

  if (record.recapAt && Date.now() - record.recapAt.getTime() < ROOM_COOLDOWN_MS) {
    fail(429, "The story is already being written. Give it a few seconds.", "cooldown");
  }
  await markRoomRecap(code, null);

  let recap: Recap | null = null;
  let notice: string | null = null;

  if (!canUseAI) {
    notice =
      "Netlify AI Gateway is not active in this environment, so this summary was computed from the counts.";
  } else if ((await aiRecapsToday()) >= dailyCap()) {
    notice = "Today's AI budget for this demo is used up, so this summary was computed from the counts.";
  } else {
    const showcase = record.room.demo && isUntouchedDemo(signals);
    const outcome = await writeRecapWithAI(record.room, signals, recapModel(showcase));
    if (outcome.ok) {
      recap = outcome.recap;
    } else {
      console.warn(`Recap for ${code} fell back to computed: ${outcome.reason} (${outcome.detail})`);
      notice =
        "The AI could not write the story just now, so this summary was computed from the counts. Try again in a moment.";
    }
  }

  recap ??= stored ?? writeComputedRecap(record.room, signals);
  await saveRecap(print, recap);
  await markRoomRecap(code, print);

  const body: RecapResponse = { recap, cached: false, notice };
  return json(body);
});

export const config: Config = {
  path: "/api/rooms/:code/recap",
  method: "POST",
  rateLimit: { windowSize: 60, windowLimit: 12, aggregateBy: ["ip", "domain"] },
};
