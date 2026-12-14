import type { Config } from "@netlify/functions";
import { fail, handle, json, readJson } from "../../server/http.ts";
import { createRoom, getSnapshot, roomsCreatedToday } from "../../server/store.ts";
import { parseNewRoom, requireCode } from "../../server/validate.ts";

const DAILY_ROOM_LIMIT = 3000;

/**
 * POST /api/rooms         create a room, returns it with the host key
 * GET  /api/rooms/:code   everything a screen or a phone needs to start
 */
export default handle(async (req, params) => {
  if (req.method === "POST" && !params.code) {
    const input = parseNewRoom(await readJson(req));
    if ((await roomsCreatedToday()) >= DAILY_ROOM_LIMIT) {
      fail(503, "Too many rooms were created today. Please try again tomorrow.", "busy");
    }
    return json(await createRoom(input), 201);
  }

  if (req.method === "GET" && params.code) {
    return json(await getSnapshot(requireCode(params.code)));
  }

  fail(405, "Method not allowed.", "method");
});

export const config: Config = {
  path: ["/api/rooms", "/api/rooms/:code"],
  method: ["GET", "POST"],
  // Generous on purpose: a whole office joins from one IP address.
  rateLimit: { windowSize: 60, windowLimit: 400, aggregateBy: ["ip", "domain"] },
};
