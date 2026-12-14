import { DEMO_SIGNALS } from "../../shared/demo.ts";
import type { Signal } from "../../shared/types.ts";

/** The demo story as signals, for planets that are drawn without a room. */
export const DEMO_PLANET_SIGNALS: Signal[] = DEMO_SIGNALS.map((signal, index) => ({
  seq: index + 1,
  from: signal.from,
  to: signal.to,
  kind: signal.kind,
  message: signal.message,
  author: signal.author ?? null,
  createdAt: new Date(0).toISOString(),
}));
