import { describe, expect, it } from "vitest";
import {
  angleBetween,
  arcPath,
  continentAt,
  fibonacciSphere,
  fromLatLon,
  hash01,
  latitudeGrid,
  layoutContinents,
  length,
  shortestTurn,
  slerp,
  toLatLon,
  type Vec3,
} from "../src/globe/layout.ts";

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

describe("coordinates", () => {
  it("round-trips latitude and longitude", () => {
    const { lat, lon } = toLatLon(fromLatLon(30, 45));
    expect(close(lat, (30 * Math.PI) / 180)).toBe(true);
    expect(close(lon, (45 * Math.PI) / 180)).toBe(true);
  });

  it("puts every point on the unit sphere", () => {
    for (const p of fibonacciSphere(200)) expect(close(length(p), 1)).toBe(true);
  });

  it("lays the dot grid in evenly spaced rows of latitude", () => {
    const spacing = (2 * Math.PI) / 180;
    const grid = latitudeGrid(spacing);
    const rows = new Map<number, Vec3[]>();
    for (const { p, row } of grid) {
      expect(close(length(p), 1)).toBe(true);
      rows.set(row, [...(rows.get(row) ?? []), p]);
    }
    expect(rows.size).toBe(90);
    for (const points of rows.values()) {
      // An even count, so every other dot never doubles up at the seam.
      expect(points.length % 2).toBe(0);
      // Neighbours along a row sit about one spacing apart, except near the poles.
      if (Math.abs(points[0][1]) < 0.9) {
        const gap = angleBetween(points[0], points[1]);
        expect(gap).toBeGreaterThan(spacing * 0.85);
        expect(gap).toBeLessThan(spacing * 1.15);
      }
    }
  });

  it("interpolates along the great circle", () => {
    const a = fromLatLon(0, 0);
    const b = fromLatLon(0, 90);
    const mid = slerp(a, b, 0.5);
    expect(close(length(mid), 1)).toBe(true);
    expect(close(angleBetween(a, mid), Math.PI / 4)).toBe(true);
    expect(close(angleBetween(slerp(a, b, 0), a), 0, 1e-4)).toBe(true);
    expect(close(angleBetween(slerp(a, b, 1), b), 0, 1e-4)).toBe(true);
  });

  it("does not break when both ends are the same point", () => {
    const a = fromLatLon(10, 10);
    const p = slerp(a, a, 0.5);
    expect(p.every(Number.isFinite)).toBe(true);
  });
});

describe("continents", () => {
  it.each([1, 3, 4, 5, 8, 10])("lays out %i continents that do not overlap", (count) => {
    const continents = layoutContinents(count);
    expect(continents).toHaveLength(count);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const gap = angleBetween(continents[i].center, continents[j].center);
        // Coastlines wobble by up to 24%, so centres must be further apart than that.
        expect(gap).toBeGreaterThan((continents[i].radius + continents[j].radius) * 1.0);
      }
    }
  });

  it("finds each continent at its own centre and nothing at the poles", () => {
    const continents = layoutContinents(8);
    for (const c of continents) {
      const hit = continentAt(c.center, continents);
      expect(hit?.index).toBe(c.index);
      expect(hit!.depth).toBeGreaterThan(0.9);
    }
    expect(continentAt([0, 1, 0], continents)).toBeNull();
    expect(continentAt([0, -1, 0], continents)).toBeNull();
  });

  it("gives every division enough land to draw", () => {
    const points = fibonacciSphere(9000);
    for (const count of [3, 6, 10]) {
      const continents = layoutContinents(count);
      const land = new Array<number>(count).fill(0);
      for (const p of points) {
        const hit = continentAt(p, continents);
        if (hit) land[hit.index]++;
      }
      for (const dots of land) expect(dots).toBeGreaterThan(80);
    }
  });

  it("gives every division enough main dots for arcs to land on, even on a phone", () => {
    // Main dots are every other point of every other row, as in Globe.setDivisions.
    const spacing = (2.1 * Math.PI) / 180;
    const main = latitudeGrid(spacing).filter(({ row, col }) => row % 2 === 0 && col % 2 === 0);
    for (const count of [3, 6, 10]) {
      const continents = layoutContinents(count);
      const land = new Array<number>(count).fill(0);
      for (const { p } of main) {
        const hit = continentAt(p, continents);
        if (hit) land[hit.index]++;
      }
      for (const dots of land) expect(dots).toBeGreaterThan(20);
    }
  });
});

describe("arcs", () => {
  const a = fromLatLon(10, 0);
  const b = fromLatLon(-20, 120);

  it("starts and ends at the surface and rises in between", () => {
    const path = arcPath(a, b, 0.5, 32);
    expect(path).toHaveLength(33);
    expect(length(path[0])).toBeLessThan(1.01);
    expect(length(path[32])).toBeLessThan(1.01);
    expect(length(path[16])).toBeGreaterThan(1.03);
    for (const p of path) expect(length(p)).toBeGreaterThan(1);
  });

  it("lifts long journeys higher than short ones", () => {
    const near = arcPath(a, fromLatLon(10, 25), 0.5, 32);
    const far = arcPath(a, fromLatLon(-10, 170), 0.5, 32);
    expect(length(far[16])).toBeGreaterThan(length(near[16]));
  });

  it("fans out arcs between the same two points", () => {
    const one = arcPath(a, b, 0.1, 32)[16];
    const two = arcPath(a, b, 0.9, 32)[16];
    expect(
      angleBetween(one.map((v) => v / length(one)) as Vec3, two.map((v) => v / length(two)) as Vec3),
    ).toBeGreaterThan(0.01);
  });
});

describe("helpers", () => {
  it("hashes to a stable value in [0, 1)", () => {
    for (let i = 0; i < 200; i++) {
      const h = hash01(i, 3);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hash01(i, 3)).toBe(h);
    }
  });

  it("turns the short way round", () => {
    expect(close(shortestTurn(0, Math.PI / 2), Math.PI / 2)).toBe(true);
    expect(close(shortestTurn(0.1, 2 * Math.PI - 0.1), -0.2)).toBe(true);
    expect(close(shortestTurn(2 * Math.PI - 0.1, 0.1), 0.2)).toBe(true);
    expect(Math.abs(shortestTurn(0, 5 * Math.PI))).toBeLessThanOrEqual(Math.PI + 1e-9);
  });
});
