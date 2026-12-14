import type { Division, DivisionStat, Kind, PairStat, RoomStats, Signal } from "./types.ts";

/**
 * Every number shown in the app comes from here, on the server and in the
 * browser alike. The AI recap is given these numbers and only writes the
 * words around them, so a recap can never invent a count.
 */
export function computeStats(divisions: Division[], signals: Signal[]): RoomStats {
  const index = new Map(divisions.map((d, i) => [d.id, i]));
  const byKind: Record<Kind, number> = { kudos: 0, friction: 0, promise: 0 };
  const pairMap = new Map<string, PairStat>();
  const partnerSets = new Map<string, Set<string>>(divisions.map((d) => [d.id, new Set()]));
  const divStats = new Map<string, DivisionStat>(
    divisions.map((d) => [
      d.id,
      { id: d.id, sent: 0, received: 0, kudosReceived: 0, frictionInvolved: 0, partners: 0 },
    ]),
  );
  const voices = new Set<string>();
  let total = 0;

  for (const s of signals) {
    const ia = index.get(s.from);
    const ib = index.get(s.to);
    if (ia === undefined || ib === undefined || ia === ib) continue;
    total++;
    byKind[s.kind]++;
    if (s.author) voices.add(s.author.trim().toLowerCase());

    const [a, b] = ia < ib ? [s.from, s.to] : [s.to, s.from];
    const key = `${a}|${b}`;
    let pair = pairMap.get(key);
    if (!pair) {
      pair = { a, b, kudos: 0, friction: 0, promise: 0, total: 0 };
      pairMap.set(key, pair);
    }
    pair[s.kind]++;
    pair.total++;

    const from = divStats.get(s.from)!;
    const to = divStats.get(s.to)!;
    from.sent++;
    to.received++;
    if (s.kind === "kudos") to.kudosReceived++;
    if (s.kind === "friction") {
      from.frictionInvolved++;
      to.frictionInvolved++;
    }
    partnerSets.get(s.from)!.add(s.to);
    partnerSets.get(s.to)!.add(s.from);
  }

  for (const d of divStats.values()) d.partners = partnerSets.get(d.id)!.size;

  const order = (id: string) => index.get(id) ?? 0;
  const pairs = [...pairMap.values()].sort(
    (x, y) => y.total - x.total || order(x.a) - order(y.a) || order(x.b) - order(y.b),
  );
  const divisionStats = divisions.map((d) => divStats.get(d.id)!);

  const best = <T>(items: T[], score: (t: T) => number, tie: (t: T) => number): T | null => {
    let winner: T | null = null;
    for (const item of items) {
      if (score(item) <= 0) continue;
      if (
        !winner ||
        score(item) > score(winner) ||
        (score(item) === score(winner) && tie(item) > tie(winner))
      ) {
        winner = item;
      }
    }
    return winner;
  };

  const strongestBridge = best(
    pairs,
    (p) => p.kudos,
    (p) => p.total,
  );
  const roughestCrossing = best(
    pairs,
    (p) => p.friction,
    (p) => p.total,
  );
  const mostThanked = best(
    divisionStats,
    (d) => d.kudosReceived,
    (d) => d.received,
  );

  let quietest: DivisionStat | null = null;
  if (total > 0) {
    for (const d of divisionStats) {
      const load = d.sent + d.received;
      const current = quietest ? quietest.sent + quietest.received : Infinity;
      if (load < current || (load === current && quietest && d.partners < quietest.partners)) {
        quietest = d;
      }
    }
  }

  const unconnected: Array<{ a: string; b: string }> = [];
  for (let i = 0; i < divisions.length; i++) {
    for (let j = i + 1; j < divisions.length; j++) {
      if (!pairMap.has(`${divisions[i].id}|${divisions[j].id}`)) {
        unconnected.push({ a: divisions[i].id, b: divisions[j].id });
      }
    }
  }
  const possiblePairs = (divisions.length * (divisions.length - 1)) / 2;

  return {
    total,
    byKind,
    voices: voices.size,
    pairs,
    connectedPairs: pairMap.size,
    possiblePairs,
    divisions: divisionStats,
    strongestBridge,
    roughestCrossing,
    mostThanked,
    quietest,
    unconnected,
  };
}

/** Signals exchanged between two divisions, in either direction. */
export function signalsBetween(signals: Signal[], a: string, b: string): Signal[] {
  return signals.filter((s) => (s.from === a && s.to === b) || (s.from === b && s.to === a));
}

/** Signals a division sent or received. */
export function signalsTouching(signals: Signal[], id: string): Signal[] {
  return signals.filter((s) => s.from === id || s.to === id);
}
