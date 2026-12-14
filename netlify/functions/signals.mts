import type { Config } from "@netlify/functions";
import { fail, handle, json, readJson } from "../../server/http.ts";
import { addSignal, getRoomRecord, hashKey, hideSignal } from "../../server/store.ts";
import { parseNewSignal, requireCode } from "../../server/validate.ts";

/**
 * POST   /api/rooms/:code/signals        send a signal
 * DELETE /api/rooms/:code/signals/:seq   host removes a signal (x-host-key)
 */
export default handle(async (req, params) => {
  const code = requireCode(params.code);
  const record = await getRoomRecord(code);

  if (req.method === "POST" && !params.seq) {
    const input = parseNewSignal(await readJson(req), record.room.divisions);
    return json({ signal: await addSignal(code, input) }, 201);
  }

  if (req.method === "DELETE" && params.seq) {
    const key = req.headers.get("x-host-key") ?? "";
    if (!key || hashKey(key) !== record.hostKeyHash) {
      fail(403, "Only the host of this room can remove signals.", "not_host");
    }
    const seq = Number.parseInt(params.seq, 10);
    if (!Number.isInteger(seq) || seq < 1) fail(400, "Unknown signal.", "bad_seq");
    const removed = await hideSignal(code, seq);
    if (!removed) fail(404, "That signal is already gone.", "signal_not_found");
    return json({ ok: true });
  }

  fail(405, "Method not allowed.", "method");
});

export const config: Config = {
  path: ["/api/rooms/:code/signals", "/api/rooms/:code/signals/:seq"],
  method: ["POST", "DELETE"],
  // A full room sending at once still shares one office IP address.
  rateLimit: { windowSize: 60, windowLimit: 300, aggregateBy: ["ip", "domain"] },
};
