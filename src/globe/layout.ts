/**
 * Pure geometry for the planet: where each division's continent sits, which
 * surface dots belong to it, and the path an arc takes between two points.
 * Nothing here touches WebGL, so it can be unit tested.
 */

export type Vec3 = [number, number, number];

const DEG = Math.PI / 180;

export function fromLatLon(latDeg: number, lonDeg: number): Vec3 {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}

export function toLatLon(v: Vec3): { lat: number; lon: number } {
  return { lat: Math.asin(clamp(v[1], -1, 1)), lon: Math.atan2(v[0], v[2]) };
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export function normalize(a: Vec3): Vec3 {
  const len = length(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const angleBetween = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(a, b), -1, 1));

/** Spherical interpolation between two unit vectors. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const theta = angleBetween(a, b);
  if (theta < 1e-5) return a;
  const s = Math.sin(theta);
  return add(scale(a, Math.sin((1 - t) * theta) / s), scale(b, Math.sin(t * theta) / s));
}

/** Small deterministic hash to a number in [0, 1). */
export function hash01(a: number, b = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export interface Continent {
  /** Index of the division this continent belongs to. */
  index: number;
  center: Vec3;
  /** Angular radius in radians, before the coastline wobble. */
  radius: number;
  seed: number;
}

// Latitudes alternate north and south so neighbours never line up in a row,
// and stay away from the poles so every continent passes the camera as the
// planet turns.
const LATITUDES = [17, -19, 30, -7, 8, -31, 24, -14, 34, -25];

export function layoutContinents(count: number): Continent[] {
  const n = Math.max(1, count);
  const centers: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const squeeze = n <= 4 ? 0.7 : 1;
    centers.push(fromLatLon(LATITUDES[i % LATITUDES.length] * squeeze, (i * 360) / n - 20));
  }

  let nearest = Math.PI;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) nearest = Math.min(nearest, angleBetween(centers[i], centers[j]));
  }
  const radius = clamp(nearest * 0.4, 13 * DEG, 25 * DEG);

  return centers.map((center, index) => ({ index, center, radius, seed: 1.7 * index + 0.6 }));
}

/** Irregular coastline: a smooth field in roughly [-1, 1] over the sphere. */
function coast(p: Vec3, seed: number): number {
  return (
    0.5 * Math.sin(3.3 * p[0] + seed) * Math.cos(2.9 * p[1] - 1.4 * seed) +
    0.3 * Math.sin(5.7 * p[2] + 2.3 * seed) * Math.sin(4.3 * p[0] - seed) +
    0.2 * Math.cos(8.1 * p[1] + 3.1 * seed) * Math.sin(7.3 * p[2] + seed)
  );
}

/**
 * Which continent a surface point belongs to, and how deep inside it is
 * (1 at the centre, 0 at the coast). Returns null over open ocean.
 */
export function continentAt(p: Vec3, continents: Continent[]): { index: number; depth: number } | null {
  let best: { index: number; depth: number } | null = null;
  for (const c of continents) {
    const edge = c.radius * (1 + 0.24 * coast(p, c.seed));
    const angle = angleBetween(p, c.center);
    if (angle < edge) {
      const depth = 1 - angle / edge;
      if (!best || depth > best.depth) best = { index: c.index, depth };
    }
  }
  return best;
}

/** Evenly spread points on the unit sphere. */
export function fibonacciSphere(count: number): Vec3[] {
  const points: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const phi = i * golden;
    points.push([Math.cos(phi) * r, y, Math.sin(phi) * r]);
  }
  return points;
}

export interface GridPoint {
  p: Vec3;
  row: number;
  col: number;
}

/**
 * Dots in rows of latitude, `spacing` radians apart in both directions: the
 * classic dotted globe. Every row holds an even number of dots so that taking
 * every other dot never puts two neighbours side by side at the seam.
 */
export function latitudeGrid(spacing: number): GridPoint[] {
  const rows = Math.max(2, Math.round(Math.PI / spacing));
  const points: GridPoint[] = [];
  for (let row = 0; row < rows; row++) {
    const lat = -Math.PI / 2 + ((row + 0.5) * Math.PI) / rows;
    const count = Math.max(2, 2 * Math.round((Math.PI * Math.cos(lat)) / spacing));
    // Alternate rows shift by half a step so the dots sit in a soft hex pattern.
    const offset = (row % 2) * 0.5;
    for (let col = 0; col < count; col++) {
      const lon = ((col + offset) / count) * 2 * Math.PI;
      points.push({
        p: [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)],
        row,
        col,
      });
    }
  }
  return points;
}

/**
 * The path of an arc from a to b: a great circle lifted off the surface,
 * higher the further it travels, and bent slightly sideways so several arcs
 * between the same two continents fan out instead of stacking.
 */
export function arcPath(a: Vec3, b: Vec3, variation: number, segments = 64): Vec3[] {
  const theta = angleBetween(a, b);
  const lift = (0.03 + 0.16 * Math.pow(theta / Math.PI, 1.15)) * (0.85 + 0.3 * variation);
  const side = normalize(cross(a, b));
  const bend = (variation - 0.5) * 0.16 * theta;
  const points: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const swell = Math.sin(Math.PI * t);
    const dir = normalize(add(slerp(a, b, t), scale(side, bend * swell)));
    points.push(scale(dir, 1.004 + lift * Math.pow(swell, 0.85)));
  }
  return points;
}

/** Smallest signed rotation that takes angle `from` to angle `to`. */
export function shortestTurn(from: number, to: number): number {
  let d = (to - from) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
