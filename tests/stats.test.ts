import { describe, expect, it } from "vitest";
import { DEMO_DIVISIONS, DEMO_SIGNALS, isUntouchedDemo } from "../shared/demo.ts";
import { LIMITS } from "../shared/limits.ts";
import { computeStats, signalsBetween, signalsTouching } from "../shared/stats.ts";
import type { Division, Kind, Signal } from "../shared/types.ts";

const divisions: Division[] = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
  { id: "c", name: "Gamma" },
  { id: "d", name: "Delta" },
];

let seq = 0;
function signal(from: string, to: string, kind: Kind, author: string | null = null): Signal {
  seq += 1;
  return {
    seq,
    from,
    to,
    kind,
    message: `message ${seq}`,
    author,
    createdAt: new Date(seq * 1000).toISOString(),
  };
}

describe("computeStats", () => {
  it("returns zeros and no highlights for an empty room", () => {
    const stats = computeStats(divisions, []);
    expect(stats.total).toBe(0);
    expect(stats.byKind).toEqual({ kudos: 0, friction: 0, promise: 0 });
    expect(stats.connectedPairs).toBe(0);
    expect(stats.possiblePairs).toBe(6);
    expect(stats.strongestBridge).toBeNull();
    expect(stats.roughestCrossing).toBeNull();
    expect(stats.unconnected).toHaveLength(6);
  });

  it("counts a pair once whichever direction the signals travel", () => {
    const signals = [signal("a", "b", "kudos"), signal("b", "a", "kudos"), signal("a", "c", "friction")];
    const stats = computeStats(divisions, signals);
    expect(stats.total).toBe(3);
    expect(stats.connectedPairs).toBe(2);
    expect(stats.strongestBridge).toMatchObject({ kudos: 2 });
    expect([stats.strongestBridge!.a, stats.strongestBridge!.b].sort()).toEqual(["a", "b"]);
    expect([stats.roughestCrossing!.a, stats.roughestCrossing!.b].sort()).toEqual(["a", "c"]);
  });

  it("tracks what each division sent and received", () => {
    const signals = [signal("a", "b", "kudos"), signal("a", "c", "promise"), signal("c", "a", "friction")];
    const stats = computeStats(divisions, signals);
    const alpha = stats.divisions.find((d) => d.id === "a")!;
    expect(alpha.sent).toBe(2);
    expect(alpha.received).toBe(1);
    expect(alpha.partners).toBe(2);
    const delta = stats.divisions.find((d) => d.id === "d")!;
    expect(delta.sent + delta.received).toBe(0);
    expect(stats.quietest?.id).toBe("d");
  });

  it("counts distinct named voices without regard to letter case", () => {
    const signals = [
      signal("a", "b", "kudos", "Maya"),
      signal("a", "c", "kudos", "maya"),
      signal("b", "c", "kudos", "Dev"),
      signal("b", "d", "kudos"),
    ];
    expect(computeStats(divisions, signals).voices).toBe(2);
  });

  it("ignores signals that name a division the room does not have", () => {
    const stats = computeStats(divisions, [signal("a", "zz", "kudos"), signal("a", "b", "kudos")]);
    expect(stats.total).toBe(1);
  });

  it("keeps the same order for divisions as the room does", () => {
    const stats = computeStats(divisions, [signal("c", "d", "kudos")]);
    expect(stats.divisions.map((d) => d.id)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("signal lookups", () => {
  const signals = [signal("a", "b", "kudos"), signal("b", "a", "friction"), signal("a", "c", "promise")];

  it("finds signals between two divisions in either direction", () => {
    expect(signalsBetween(signals, "a", "b")).toHaveLength(2);
    expect(signalsBetween(signals, "b", "a")).toHaveLength(2);
    expect(signalsBetween(signals, "b", "c")).toHaveLength(0);
  });

  it("finds every signal that touches a division", () => {
    expect(signalsTouching(signals, "a")).toHaveLength(3);
    expect(signalsTouching(signals, "c")).toHaveLength(1);
    expect(signalsTouching(signals, "d")).toHaveLength(0);
  });
});

describe("the demo seed", () => {
  const ids = new Set(DEMO_DIVISIONS.map((d) => d.id));

  it("only uses divisions that exist, and never sends a signal to its own division", () => {
    for (const s of DEMO_SIGNALS) {
      expect(ids.has(s.from)).toBe(true);
      expect(ids.has(s.to)).toBe(true);
      expect(s.from).not.toBe(s.to);
    }
  });

  it("keeps every message and name within the limits a participant has", () => {
    for (const s of DEMO_SIGNALS) {
      expect(s.message.length).toBeGreaterThanOrEqual(LIMITS.messageMin);
      expect(s.message.length).toBeLessThanOrEqual(LIMITS.messageMax);
      if (s.author) expect(s.author.length).toBeLessThanOrEqual(LIMITS.authorMax);
    }
    expect(DEMO_DIVISIONS.length).toBeLessThanOrEqual(LIMITS.divisionsMax);
  });

  it("is recognised as untouched until a signal is added, removed or changed", () => {
    expect(isUntouchedDemo(DEMO_SIGNALS)).toBe(true);
    expect(isUntouchedDemo(DEMO_SIGNALS.slice(1))).toBe(false);
    expect(isUntouchedDemo([...DEMO_SIGNALS, DEMO_SIGNALS[0]])).toBe(false);
    expect(
      isUntouchedDemo(DEMO_SIGNALS.map((s, i) => (i === 3 ? { ...s, message: "Something else" } : s))),
    ).toBe(false);
  });

  it("has enough signals to unwrap, a clear bridge, a clear crossing and a quiet division", () => {
    const signals: Signal[] = DEMO_SIGNALS.map((s, i) => ({
      ...s,
      seq: i + 1,
      author: s.author ?? null,
      createdAt: new Date(i * 1000).toISOString(),
    }));
    const stats = computeStats(DEMO_DIVISIONS, signals);
    expect(stats.total).toBeGreaterThanOrEqual(LIMITS.recapMinSignals);
    expect(stats.strongestBridge).not.toBeNull();
    expect(stats.roughestCrossing).not.toBeNull();
    expect(stats.quietest).not.toBeNull();
    expect(stats.unconnected.length).toBeGreaterThan(0);
  });
});
