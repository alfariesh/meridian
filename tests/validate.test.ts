import { describe, expect, it } from "vitest";
import { HttpError } from "../server/http.ts";
import { cleanText, parseNewRoom, parseNewSignal, requireCode } from "../server/validate.ts";
import { CODE_ALPHABET, LIMITS, isValidCode, normalizeCode } from "../shared/limits.ts";
import type { Division } from "../shared/types.ts";

const divisions: Division[] = [
  { id: "d1", name: "Alpha" },
  { id: "d2", name: "Beta" },
  { id: "d3", name: "Gamma" },
];

function errorCode(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpError) return error.code;
    throw error;
  }
  return undefined;
}

describe("cleanText", () => {
  it("collapses whitespace and trims", () => {
    expect(cleanText("  hello \n\t  there  ")).toBe("hello there");
  });

  it("removes direction overrides and zero-width spaces", () => {
    const override = String.fromCodePoint(0x202e);
    const zeroWidth = String.fromCodePoint(0x200b);
    expect(cleanText(`a${override}b${zeroWidth}c`)).toBe("abc");
  });

  it("keeps emoji sequences joined", () => {
    const joiner = String.fromCodePoint(0x200d);
    const family = [0x1f468, 0x1f469, 0x1f467].map((c) => String.fromCodePoint(c)).join(joiner);
    expect(cleanText(`thanks ${family}`)).toBe(`thanks ${family}`);
  });

  it("returns an empty string for anything that is not text", () => {
    expect(cleanText(42)).toBe("");
    expect(cleanText(null)).toBe("");
    expect(cleanText({})).toBe("");
  });
});

describe("room codes", () => {
  it("normalizes what people type", () => {
    expect(normalizeCode(" ab-c 2d ")).toBe("ABC2D");
  });

  it("rejects easily confused characters and wrong lengths", () => {
    expect(isValidCode("ABCDE")).toBe(true);
    expect(isValidCode("ABCD")).toBe(false);
    expect(isValidCode("ABCD0")).toBe(false);
    expect(isValidCode("ABCDO")).toBe(false);
    expect(isValidCode("ABCD1")).toBe(false);
    for (const ch of "0O1IL") expect(CODE_ALPHABET.includes(ch)).toBe(false);
  });

  it("answers an impossible code as a missing room", () => {
    expect(errorCode(() => requireCode("nope"))).toBe("room_not_found");
    expect(requireCode("abcde")).toBe("ABCDE");
  });
});

describe("parseNewRoom", () => {
  const valid = { org: "Northwind", year: 2026, divisions: ["Design", "Sales", "Finance"] };

  it("accepts a valid room and numbers its divisions", () => {
    const room = parseNewRoom(valid);
    expect(room.org).toBe("Northwind");
    expect(room.divisions).toEqual([
      { id: "d1", name: "Design" },
      { id: "d2", name: "Sales" },
      { id: "d3", name: "Finance" },
    ]);
  });

  it("skips blank names", () => {
    expect(
      parseNewRoom({ ...valid, divisions: ["Design", "  ", "Sales", "Finance"] }).divisions,
    ).toHaveLength(3);
  });

  it("rejects duplicates whatever their case", () => {
    expect(errorCode(() => parseNewRoom({ ...valid, divisions: ["Design", "design", "Sales"] }))).toBe(
      "bad_divisions",
    );
  });

  it("rejects too few and too many divisions", () => {
    expect(errorCode(() => parseNewRoom({ ...valid, divisions: ["Design", "Sales"] }))).toBe("bad_divisions");
    const many = Array.from({ length: LIMITS.divisionsMax + 1 }, (_, i) => `Team ${i}`);
    expect(errorCode(() => parseNewRoom({ ...valid, divisions: many }))).toBe("bad_divisions");
    expect(errorCode(() => parseNewRoom({ ...valid, divisions: "Design" }))).toBe("bad_divisions");
  });

  it("rejects a missing or oversized name and an impossible year", () => {
    expect(errorCode(() => parseNewRoom({ ...valid, org: " " }))).toBe("bad_org");
    expect(errorCode(() => parseNewRoom({ ...valid, org: "x".repeat(LIMITS.orgMax + 1) }))).toBe("bad_org");
    expect(errorCode(() => parseNewRoom({ ...valid, year: 1800 }))).toBe("bad_year");
    expect(errorCode(() => parseNewRoom({ ...valid, year: "soon" }))).toBe("bad_year");
  });
});

describe("parseNewSignal", () => {
  const valid = {
    from: "d1",
    to: "d2",
    kind: "kudos",
    message: "  Thank you for the help  ",
    author: " Maya ",
  };

  it("accepts a valid signal and tidies its text", () => {
    expect(parseNewSignal(valid, divisions)).toEqual({
      from: "d1",
      to: "d2",
      kind: "kudos",
      message: "Thank you for the help",
      author: "Maya",
    });
  });

  it("treats a missing name as anonymous", () => {
    expect(parseNewSignal({ ...valid, author: "" }, divisions).author).toBeNull();
    expect(parseNewSignal({ ...valid, author: undefined }, divisions).author).toBeNull();
  });

  it("rejects unknown divisions and signals to your own division", () => {
    expect(errorCode(() => parseNewSignal({ ...valid, from: "d9" }, divisions))).toBe("bad_from");
    expect(errorCode(() => parseNewSignal({ ...valid, to: "d9" }, divisions))).toBe("bad_to");
    expect(errorCode(() => parseNewSignal({ ...valid, to: "d1" }, divisions))).toBe("same_division");
  });

  it("rejects an unknown kind and messages that are too short or too long", () => {
    expect(errorCode(() => parseNewSignal({ ...valid, kind: "rant" }, divisions))).toBe("bad_kind");
    expect(errorCode(() => parseNewSignal({ ...valid, message: "ok" }, divisions))).toBe("bad_message");
    expect(
      errorCode(() => parseNewSignal({ ...valid, message: "x".repeat(LIMITS.messageMax + 1) }, divisions)),
    ).toBe("bad_message");
  });
});
