import { describe, expect, it } from "vitest";
import { computedStory, toStory, type ModelStory } from "../server/recap.ts";
import { computeStats } from "../shared/stats.ts";
import type { Kind, Room, Signal } from "../shared/types.ts";

const room: Room = {
  code: "ABCDE",
  org: "Northwind",
  year: 2026,
  divisions: [
    { id: "d1", name: "Design" },
    { id: "d2", name: "Sales" },
    { id: "d3", name: "Finance" },
    { id: "d4", name: "People" },
  ],
  demo: false,
  createdAt: new Date(0).toISOString(),
};

const rows: Array<[string, string, Kind]> = [
  ["d1", "d2", "kudos"],
  ["d2", "d1", "kudos"],
  ["d1", "d3", "friction"],
  ["d3", "d1", "friction"],
  ["d2", "d3", "promise"],
  ["d2", "d3", "kudos"],
  ["d4", "d1", "kudos"],
];
const signals: Signal[] = rows.map(([from, to, kind], i) => ({
  seq: i + 1,
  from,
  to,
  kind,
  message: `Signal number ${i + 1}`,
  author: null,
  createdAt: new Date(i * 1000).toISOString(),
}));
const stats = computeStats(room.divisions, signals);

const model: ModelStory = {
  headline: "A year of handoffs",
  opening: "Design and Sales found a rhythm while Finance waited on numbers.",
  bridge: { body: "They shipped together.", quote_seq: 2 },
  friction: { body: "Budgets arrived late.", quote_seq: 4 },
  themes: [
    {
      title: "Shared launches",
      insight: "Launches went well when both sides planned.",
      tone: "bright",
      seqs: [1, 2, 6],
    },
    { title: "Late numbers", insight: "Numbers came after decisions.", tone: "tense", seqs: [3, 4] },
  ],
  quiet: { body: "People joined one conversation." },
  commitments: [
    {
      from: "d3",
      to: "d1",
      action: "Share budgets a month earlier.",
      because: "Two signals named late budgets.",
    },
    { from: "d1", to: "d2", action: "Keep the weekly review.", because: "It was thanked twice." },
    { from: "d4", to: "d3", action: "Plan hiring together.", because: "They have no signal yet." },
  ],
  closing: "Next year starts with the numbers on time.",
};

describe("toStory", () => {
  it("keeps a well-formed story as written", () => {
    const story = toStory(model, room, signals, stats);
    expect(story.headline).toBe("A year of handoffs");
    expect(story.bridge?.quoteSeq).toBe(2);
    expect(story.friction?.quoteSeq).toBe(4);
    expect(story.themes).toHaveLength(2);
    expect(story.commitments).toHaveLength(3);
  });

  it("replaces a quote that is not between the two divisions", () => {
    const story = toStory(
      { ...model, bridge: { body: "They shipped together.", quote_seq: 3 } },
      room,
      signals,
      stats,
    );
    expect(story.bridge?.quoteSeq).toBe(1);
    const none = toStory({ ...model, friction: { body: "Late.", quote_seq: null } }, room, signals, stats);
    expect(none.friction?.quoteSeq).toBe(3);
  });

  it("drops signal numbers that do not exist, and themes left with none", () => {
    const story = toStory(
      {
        ...model,
        themes: [
          { title: "Real", insight: "Backed by signals.", tone: "bright", seqs: [1, 99, 1, 2] },
          { title: "Invented", insight: "Backed by nothing.", tone: "tense", seqs: [41, 42] },
        ],
      },
      room,
      signals,
      stats,
    );
    expect(story.themes).toHaveLength(1);
    expect(story.themes[0].seqs).toEqual([1, 2]);
  });

  it("drops commitments that name an unknown division or only one division", () => {
    const story = toStory(
      {
        ...model,
        commitments: [
          { from: "d9", to: "d1", action: "Do a thing.", because: "Why." },
          { from: "d1", to: "d1", action: "Talk to ourselves.", because: "Why." },
          { from: "d1", to: "d2", action: "Keep the weekly review.", because: "It was thanked twice." },
        ],
      },
      room,
      signals,
      stats,
    );
    expect(story.commitments).toEqual([
      { from: "d1", to: "d2", action: "Keep the weekly review.", because: "It was thanked twice." },
    ]);
  });

  it("falls back to a neutral tone and trims text that runs long", () => {
    const story = toStory(
      {
        ...model,
        headline: "word ".repeat(60),
        themes: [{ title: "Odd tone", insight: "Still fine.", tone: "furious", seqs: [1] }],
      },
      room,
      signals,
      stats,
    );
    expect(story.themes[0].tone).toBe("mixed");
    expect(story.headline.length).toBeLessThanOrEqual(81);
    expect(story.headline.endsWith("…")).toBe(true);
  });

  it("refuses a story with no headline or no usable theme", () => {
    expect(() => toStory({ ...model, headline: "  " }, room, signals, stats)).toThrow();
    expect(() => toStory({ ...model, themes: [] }, room, signals, stats)).toThrow();
  });
});

describe("computedStory", () => {
  const story = computedStory(room, signals, stats);

  it("states the counts it was given", () => {
    expect(story.opening).toContain("7 signals");
    expect(story.opening).toContain(`${stats.connectedPairs} of ${stats.possiblePairs}`);
  });

  it("quotes real signals between the right divisions", () => {
    expect(story.bridge?.quoteSeq).toBe(1);
    expect(story.friction?.quoteSeq).toBe(3);
  });

  it("only points at signals that exist and divisions in the room", () => {
    const seqs = new Set(signals.map((s) => s.seq));
    const ids = new Set(room.divisions.map((d) => d.id));
    for (const theme of story.themes) for (const seq of theme.seqs) expect(seqs.has(seq)).toBe(true);
    for (const c of story.commitments) {
      expect(ids.has(c.from) && ids.has(c.to)).toBe(true);
      expect(c.action.length).toBeGreaterThan(0);
    }
  });

  it("names the quiet division", () => {
    expect(story.quiet?.body).toContain("People");
  });
});
