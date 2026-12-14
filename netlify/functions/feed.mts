import type { Config } from "@netlify/functions";
import { handle, json } from "../../server/http.ts";
import { countSignals, getRoomRecord, listSignals } from "../../server/store.ts";
import { requireCode } from "../../server/validate.ts";
import type { FeedPage } from "../../shared/types.ts";

/**
 * GET /api/rooms/:code/feed?after=12
 *
 * Screens poll this for signals newer than the last one they drew. `rev`
 * changes when the host removes a signal, which tells screens to reload.
 */
export default handle(async (req, params) => {
  const code = requireCode(params.code);
  const after = Math.max(0, Number.parseInt(new URL(req.url).searchParams.get("after") ?? "0", 10) || 0);
  const [record, signals, total] = await Promise.all([
    getRoomRecord(code),
    listSignals(code, after),
    countSignals(code),
  ]);
  const page: FeedPage = { signals, rev: record.rev, total };
  return json(page);
});

export const config: Config = {
  path: "/api/rooms/:code/feed",
  method: "GET",
};
