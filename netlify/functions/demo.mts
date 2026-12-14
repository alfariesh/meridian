import type { Config } from "@netlify/functions";
import { fail, handle, json } from "../../server/http.ts";
import { createRoom, roomsCreatedToday, seedSignals, sweepOldDemoRooms } from "../../server/store.ts";
import { DEMO_DIVISIONS, DEMO_ORG, DEMO_SIGNALS, DEMO_YEAR } from "../../shared/demo.ts";

const DAILY_ROOM_LIMIT = 3000;

/**
 * POST /api/demo
 *
 * Gives each visitor a private copy of the demo room. Nobody else can see or
 * write to it, so the demo stays clean however many people try it, and a phone
 * that scans its QR code lands in the same room as the screen that opened it.
 */
export default handle(async () => {
  if ((await roomsCreatedToday()) >= DAILY_ROOM_LIMIT) {
    fail(503, "The demo is very busy right now. Please try again later.", "busy");
  }
  await sweepOldDemoRooms();
  const created = await createRoom({
    org: DEMO_ORG,
    year: DEMO_YEAR,
    divisions: DEMO_DIVISIONS,
    demo: true,
  });
  await seedSignals(created.room.code, DEMO_SIGNALS);
  return json(created, 201);
});

export const config: Config = {
  path: "/api/demo",
  method: "POST",
  rateLimit: { windowSize: 60, windowLimit: 20, aggregateBy: ["ip", "domain"] },
};
