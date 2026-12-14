import gsap from "gsap";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Division, Kind, Signal } from "../../shared/types.ts";
import { divisionColor } from "../lib/palette.ts";
import {
  add,
  arcPath,
  clamp,
  angleBetween,
  continentAt,
  hash01,
  latitudeGrid,
  layoutContinents,
  normalize,
  scale as scaleVec,
  shortestTurn,
  toLatLon,
  type Continent,
  type Vec3,
} from "./layout.ts";
import {
  ARC_FRAGMENT,
  ARC_VERTEX,
  ATMOSPHERE_FRAGMENT,
  ATMOSPHERE_VERTEX,
  BEACON_FRAGMENT,
  BEACON_VERTEX,
  CORE_FRAGMENT,
  CORE_VERTEX,
  DISC,
  DOTS_FRAGMENT,
  DOTS_VERTEX,
  MAX_DIVISIONS,
  STARS_FRAGMENT,
  STARS_VERTEX,
} from "./shaders.ts";

/**
 * The planet.
 *
 * Each division is a continent of dots. Each signal is an arc from a point on
 * the sender's continent to a point on the receiver's. The class owns the
 * WebGL scene and exposes a small imperative API; React never touches three.js
 * directly.
 */

export interface Framing {
  /** Centre of the planet as a fraction of the container, from the top left. */
  cx: number;
  cy: number;
  /** Planet radius as a fraction of the container's shorter side. */
  r: number;
}

export interface Highlight {
  /** Arcs to keep lit. Everything else dims. */
  seqs?: number[];
  /** Divisions to keep lit. With no seqs, arcs touching them stay lit. */
  divisions?: string[];
}

export interface GlobeOptions {
  divisions: Division[];
  framing: Framing;
  /** Drag to turn the planet. */
  interactive?: boolean;
  /** Show division names around the planet. */
  labels?: boolean;
  /** Called when a queued signal starts to draw. */
  onArrival?: (signal: Signal) => void;
  /** Called when a division label is pressed. */
  onSelectDivision?: (id: string) => void;
}

interface Arc {
  signal: Signal;
  mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>;
  uniforms: {
    uDraw: { value: number };
    uHot: { value: number };
    uAlpha: { value: number };
  };
  from: Vec3;
  to: Vec3;
  mid: Vec3;
  beacons: [number, number];
}

interface Label {
  id: string;
  el: HTMLButtonElement;
  anchor: THREE.Vector3;
  focus: number;
}

/** Matches --bg in base.css so the canvas has no visible edge. */
const BACKGROUND = "#04060B";
const CAMERA_DISTANCE = 6;
const FOV = 30;
const IDLE_PITCH = 0.2;
const SPIN_SPEED = 0.055;
const MAX_BEACONS = 1400;
const FRICTION_A = new THREE.Color("#FF4259");
const FRICTION_B = new THREE.Color("#FF8A4C");
const PROMISE_A = new THREE.Color("#FFC94D");
const PROMISE_B = new THREE.Color("#FFE08A");
const KIND_INDEX: Record<Kind, number> = { kudos: 0, friction: 1, promise: 2 };

const FORWARD = new THREE.Vector3(0, 0, 1);

const vec = (v: Vec3) => new THREE.Vector3(v[0], v[1], v[2]);
const DEG = Math.PI / 180;
/** smoothstep(edge0, edge1, x), as in GLSL. */
function smooth(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export class Globe {
  private readonly container: HTMLElement;
  private readonly options: GlobeOptions;
  private readonly reducedMotion: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);

  /** Positions and scales the whole planet inside the container. */
  private readonly root = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly arcGroup = new THREE.Group();
  private readonly ringGroup = new THREE.Group();
  private readonly stars: THREE.Points;
  private readonly satellite: THREE.Mesh;
  private readonly orbit = new THREE.Group();

  private readonly time = { value: 0 };
  /** 0 hides the surface, 1 shows it. intro() animates it from 0. */
  private readonly reveal = { value: 1 };
  private readonly dotSize = { value: 1 };
  /** Planet radius in pixels times the camera's distance to the surface. */
  private readonly dotScale = { value: 1 };
  private readonly ocean = { value: 1 };
  private readonly focus: { value: number[] } = { value: new Array(MAX_DIVISIONS).fill(1) };

  private divisions: Division[] = [];
  private continents: Continent[] = [];
  /** Dots of each continent, deepest inland first: where arcs may land. */
  private landing: Vec3[][] = [];
  private dots: THREE.Points | null = null;
  private core: THREE.Mesh | null = null;

  private readonly beacons: THREE.Points;
  private beaconCount = 0;
  private readonly beaconSlots = new Map<string, number>();

  private readonly arcs = new Map<number, Arc>();
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private ringCursor = 0;

  private readonly labelLayer: HTMLDivElement;
  private labels: Label[] = [];

  private readonly state = { yaw: -0.5, pitch: IDLE_PITCH };
  private framing: Framing;
  private readonly frameState = { x: 0, y: 0, scale: 1 };
  private width = 1;
  private height = 1;

  private spinning = true;
  /** While held, the planet stops turning and faces what is highlighted. */
  private held = false;
  private dragging = false;
  private velocity = 0;
  /** Idle turning speed, eased so the planet never starts or stops with a jolt. */
  private spinRate = SPIN_SPEED;
  private lastPointer = { x: 0, y: 0 };
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly queue: Signal[] = [];
  private arriving = false;
  private highlight: Highlight | null = null;

  private raf = 0;
  private lastFrame = 0;
  private visible = true;
  private disposed = false;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly delayed = new Set<gsap.core.Tween>();
  private pitchBack: gsap.core.Tween | null = null;
  private readonly focusProxy = Array.from({ length: MAX_DIVISIONS }, () => ({ v: 1 }));

  constructor(container: HTMLElement, options: GlobeOptions) {
    this.container = container;
    this.options = options;
    this.framing = options.framing;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Throws when WebGL is unavailable; the caller shows a fallback.
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.className = "globe-canvas";
    container.appendChild(this.renderer.domElement);

    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "globe-labels";
    container.appendChild(this.labelLayer);

    this.camera.position.set(0, 0, CAMERA_DISTANCE);
    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.add(this.root);
    this.root.add(this.tilt);
    this.tilt.add(this.spin);
    this.tilt.rotation.z = -0.09;
    this.spin.add(this.arcGroup, this.ringGroup);

    this.stars = this.buildStars();
    this.scene.add(this.stars);
    this.root.add(this.buildAtmosphere());
    this.satellite = this.buildOrbit();
    this.root.add(this.orbit);
    this.beacons = this.buildBeacons();
    this.spin.add(this.beacons);
    this.buildRings();

    // Multisampled so the hairline arcs stay smooth through post-processing.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.45, 0.42);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.setDivisions(options.divisions);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      this.visible = entries[0]?.isIntersecting ?? true;
    });
    this.intersectionObserver.observe(container);
    this.resize();

    if (options.interactive) this.bindPointer();
    this.raf = requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- building

  private buildStars(): THREE.Points {
    const count = 1500;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const dir = normalize([hash01(i, 1) - 0.5, hash01(i, 2) - 0.5, hash01(i, 3) - 0.5]);
      const radius = 40 + hash01(i, 4) * 30;
      positions.set([dir[0] * radius, dir[1] * radius, dir[2] * radius], i * 3);
      sizes[i] = 0.8 + Math.pow(hash01(i, 5), 6) * 2.6;
      phases[i] = hash01(i, 6);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: STARS_VERTEX,
      fragmentShader: STARS_FRAGMENT,
      uniforms: { uTime: this.time, uPixelRatio: { value: this.renderer.getPixelRatio() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geometry, material);
  }

  private buildAtmosphere(): THREE.Mesh {
    const shell = 1.24;
    const material = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      uniforms: {
        uStrength: this.reveal,
        uEdge: { value: Math.sqrt(1 - 1 / (shell * shell)) },
      },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(shell, 96, 64), material);
  }

  /** A single faint orbit with a satellite on it: the meridian of the name. */
  private buildOrbit(): THREE.Mesh {
    const radius = 1.46;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.13, depthWrite: false }),
    );
    const satellite = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xcfe4ff }),
    );
    this.orbit.add(line, satellite);
    this.orbit.rotation.set(1.15, 0, 0.42);
    return satellite;
  }

  private buildBeacons(): THREE.Points {
    const geometry = new THREE.BufferGeometry();
    const attribute = (size: number) => {
      const a = new THREE.BufferAttribute(new Float32Array(MAX_BEACONS * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    geometry.setAttribute("position", attribute(3));
    geometry.setAttribute("aColor", attribute(3));
    geometry.setAttribute("aSize", attribute(1));
    geometry.setAttribute("aBorn", attribute(1));
    geometry.setAttribute("aDim", attribute(1));
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      vertexShader: BEACON_VERTEX,
      fragmentShader: BEACON_FRAGMENT,
      uniforms: { uTime: this.time, uSize: this.dotSize },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  private buildRings() {
    const geometry = new THREE.RingGeometry(0.86, 1, 64);
    for (let i = 0; i < 14; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geometry, material);
      ring.visible = false;
      this.rings.push(ring);
      this.ringGroup.add(ring);
    }
  }

  /** Rebuilds the surface for a new list of divisions. Existing arcs are cleared. */
  setDivisions(divisions: Division[]) {
    this.clearSignals();
    this.divisions = divisions.slice(0, MAX_DIVISIONS);
    this.continents = layoutContinents(this.divisions.length);
    const colors = this.divisions.map((_, i) => new THREE.Color(divisionColor(i)));

    if (this.dots) {
      this.spin.remove(this.dots);
      this.dots.geometry.dispose();
      (this.dots.material as THREE.Material).dispose();
    }
    if (this.core) {
      this.spin.remove(this.core);
      this.core.geometry.dispose();
      (this.core.material as THREE.Material).dispose();
    }

    // Core: a dark sphere that hides the far side and glows under each continent.
    const pad = <T>(items: T[], fill: T) => [...items, ...new Array(MAX_DIVISIONS - items.length).fill(fill)];
    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(0.992, 96, 64),
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX,
        fragmentShader: CORE_FRAGMENT,
        uniforms: {
          uCenters: {
            value: pad(
              this.continents.map((c) => vec(c.center)),
              new THREE.Vector3(0, 1, 0),
            ),
          },
          uColors: { value: pad(colors, new THREE.Color(0x000000)) },
          uRadii: {
            value: pad(
              this.continents.map((c) => c.radius),
              0.1,
            ),
          },
          uFocus: this.focus,
          uCount: { value: this.continents.length },
          uReveal: this.reveal,
        },
      }),
    );
    this.spin.add(this.core);

    // Dots: rows of latitude over the whole sphere. Every point gets a small
    // dot; on land, every other point of every other row also carries a main
    // dot, so continents read as a clear pattern of larger lights with fine
    // dust between them, and nothing overlaps.
    const spacing = (this.container.clientWidth < 720 ? 2.1 : 1.5) * DEG;
    const grid = latitudeGrid(spacing);
    const count = grid.length;
    const positions = new Float32Array(count * 3);
    const dotColors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const owners = new Float32Array(count);
    const depths = new Float32Array(count);
    const kinds = new Float32Array(count);
    const landing: Array<Array<{ p: Vec3; depth: number }>> = this.divisions.map(() => []);
    const oceanColor = new THREE.Color("#5D7099");
    const tint = new THREE.Color();
    const sprite = (disc: number) => (disc * spacing) / DISC;

    grid.forEach(({ p, row, col }, i) => {
      phases[i] = 0.62 * (0.5 - 0.5 * p[1]) + 0.38 * hash01(i, 11);
      const land = continentAt(p, this.continents);
      if (land) {
        const color = colors[land.index];
        owners[i] = land.index;
        depths[i] = land.depth;
        if (row % 2 === 0 && col % 2 === 0) {
          const shade = 0.78 + 0.32 * land.depth;
          dotColors.set([color.r * shade, color.g * shade, color.b * shade], i * 3);
          sizes[i] = sprite(0.62 * (0.75 + 0.35 * Math.min(land.depth * 1.6, 1)));
          kinds[i] = 2;
          positions.set(scaleVec(p, 1.002), i * 3);
          landing[land.index].push({ p, depth: land.depth });
        } else {
          dotColors.set([color.r * 0.4, color.g * 0.4, color.b * 0.4], i * 3);
          sizes[i] = sprite(0.3);
          kinds[i] = 1;
          positions.set(p, i * 3);
        }
        return;
      }

      // Ocean: grey-blue, picking up the colour of any continent nearby.
      tint.copy(oceanColor);
      let pull = 0;
      for (const c of this.continents) {
        const weight = smooth(c.radius * 2.1, c.radius * 0.9, angleBetween(p, c.center));
        if (weight > pull) {
          pull = weight;
          tint.copy(oceanColor).lerp(colors[c.index], 0.75 * weight);
        }
      }
      const shade = 0.28 + 0.34 * pull;
      dotColors.set([tint.r * shade, tint.g * shade, tint.b * shade], i * 3);
      sizes[i] = sprite(0.24 + 0.06 * pull);
      owners[i] = -1;
      depths[i] = 0;
      kinds[i] = 0;
      positions.set(p, i * 3);
    });
    this.landing = landing.map((list) => list.sort((a, b) => b.depth - a.depth).map((d) => d.p));

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(dotColors, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute("aDivision", new THREE.BufferAttribute(owners, 1));
    geometry.setAttribute("aDepth", new THREE.BufferAttribute(depths, 1));
    geometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));
    this.dots = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: DOTS_VERTEX,
        fragmentShader: DOTS_FRAGMENT,
        uniforms: {
          uTime: this.time,
          uDotScale: this.dotScale,
          uReveal: this.reveal,
          uOcean: this.ocean,
          uFocus: this.focus,
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.spin.add(this.dots);

    this.buildLabels();
  }

  private buildLabels() {
    this.labelLayer.replaceChildren();
    this.labels = [];
    if (!this.options.labels) return;
    this.divisions.forEach((division, i) => {
      const el = document.createElement("button");
      el.type = "button";
      // The planet is decorative for assistive tech; the legend offers the same action.
      el.tabIndex = -1;
      el.className = "globe-label";
      el.style.setProperty("--c", divisionColor(i));
      el.textContent = division.name;
      el.addEventListener("click", () => this.options.onSelectDivision?.(division.id));
      this.labelLayer.appendChild(el);
      const c = this.continents[i];
      // Anchor the label on the poleward edge of its continent, just above the ground.
      const { lat, lon } = toLatLon(c.center);
      const edge = lat + (lat >= 0 ? 1 : -1) * c.radius * 0.95;
      const anchor = new THREE.Vector3(
        Math.cos(edge) * Math.sin(lon),
        Math.sin(edge),
        Math.cos(edge) * Math.cos(lon),
      ).multiplyScalar(1.06);
      this.labels.push({ id: division.id, el, anchor, focus: 1 });
    });
  }

  // ----------------------------------------------------------------- signals

  /** A point on a division's continent, the same every time for the same signal. */
  private landingPoint(divisionId: string, seq: number, end: number): Vec3 | null {
    const index = this.divisions.findIndex((d) => d.id === divisionId);
    const spots = index >= 0 ? this.landing[index] : undefined;
    if (!spots || spots.length === 0) return null;
    // Stay inland: the outer fifth of a continent is left as coastline.
    const usable = Math.max(1, Math.floor(spots.length * 0.8));
    return spots[Math.floor(hash01(seq * 2 + end, index + 31) * usable)];
  }

  private lightBeacon(point: Vec3, divisionIndex: number, now: number): number {
    const key = point.join(",");
    const geometry = this.beacons.geometry;
    const sizes = geometry.getAttribute("aSize") as THREE.BufferAttribute;
    const born = geometry.getAttribute("aBorn") as THREE.BufferAttribute;
    let slot = this.beaconSlots.get(key);
    if (slot === undefined) {
      if (this.beaconCount >= MAX_BEACONS) return -1;
      slot = this.beaconCount++;
      this.beaconSlots.set(key, slot);
      const color = new THREE.Color(divisionColor(divisionIndex));
      (geometry.getAttribute("position") as THREE.BufferAttribute).setXYZ(
        slot,
        point[0] * 1.004,
        point[1] * 1.004,
        point[2] * 1.004,
      );
      (geometry.getAttribute("aColor") as THREE.BufferAttribute).setXYZ(slot, color.r, color.g, color.b);
      (geometry.getAttribute("aDim") as THREE.BufferAttribute).setX(slot, 1);
      sizes.setX(slot, 1);
      geometry.setDrawRange(0, this.beaconCount);
      for (const name of ["position", "aColor", "aDim"]) geometry.getAttribute(name).needsUpdate = true;
    } else {
      // A point that sends or receives again grows a little.
      sizes.setX(slot, Math.min(sizes.getX(slot) + 0.22, 2.2));
    }
    born.setX(slot, now);
    sizes.needsUpdate = true;
    born.needsUpdate = true;
    return slot;
  }

  private createArc(signal: Signal, bornAt: number): Arc | null {
    if (this.arcs.has(signal.seq)) return null;
    const from = this.landingPoint(signal.from, signal.seq, 0);
    const to = this.landingPoint(signal.to, signal.seq, 1);
    if (!from || !to) return null;

    const fromIndex = this.divisions.findIndex((d) => d.id === signal.from);
    const toIndex = this.divisions.findIndex((d) => d.id === signal.to);
    const variation = hash01(signal.seq, 77);
    const path = arcPath(from, to, variation, 56).map(vec);
    const kind = signal.kind;
    const thickness = kind === "promise" ? 0.0019 : 0.0024;
    const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 56, thickness, 5, false);

    const colorA =
      kind === "kudos"
        ? new THREE.Color(divisionColor(fromIndex))
        : kind === "friction"
          ? FRICTION_A
          : PROMISE_A;
    const colorB =
      kind === "kudos"
        ? new THREE.Color(divisionColor(toIndex))
        : kind === "friction"
          ? FRICTION_B
          : PROMISE_B;

    const uniforms = {
      uColorA: { value: colorA },
      uColorB: { value: colorB },
      uTime: this.time,
      uDraw: { value: 0 },
      uHot: { value: 0 },
      uAlpha: { value: 1 },
      uSeed: { value: hash01(signal.seq, 5) },
      uKind: { value: KIND_INDEX[kind] },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: ARC_VERTEX,
      fragmentShader: ARC_FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.arcGroup.add(mesh);

    const arc: Arc = {
      signal,
      mesh,
      uniforms,
      from,
      to,
      mid: normalize(add(from, to)),
      beacons: [this.lightBeacon(from, fromIndex, bornAt), -1],
    };
    this.arcs.set(signal.seq, arc);
    return arc;
  }

  private landArc(arc: Arc) {
    const toIndex = this.divisions.findIndex((d) => d.id === arc.signal.to);
    arc.beacons[1] = this.lightBeacon(arc.to, toIndex, this.time.value);
    this.syncBeacons();
  }

  private ringAt(point: Vec3, color: THREE.ColorRepresentation, size = 0.075) {
    if (this.reducedMotion) return;
    const ring = this.rings[this.ringCursor++ % this.rings.length];
    ring.position.set(point[0], point[1], point[2]).multiplyScalar(1.006);
    ring.quaternion.setFromUnitVectors(FORWARD, this.scratch.set(point[0], point[1], point[2]).normalize());
    ring.material.color.set(color);
    ring.visible = true;
    gsap.killTweensOf([ring.scale, ring.material]);
    ring.scale.setScalar(0.004);
    ring.material.opacity = 0.95;
    gsap.to(ring.scale, { x: size, y: size, z: size, duration: 1.5, ease: "power2.out" });

    gsap.to(ring.material, {
      opacity: 0,
      duration: 1.5,
      ease: "power1.out",
      onComplete: () => {
        ring.visible = false;
      },
    });
  }

  /** A delayed call that is cancelled when the planet is disposed. */
  private later(delay: number, fn: () => void): gsap.core.Tween {
    const call = gsap.delayedCall(delay, () => {
      this.delayed.delete(call);
      if (!this.disposed) fn();
    });
    this.delayed.add(call);
    return call;
  }

  /** Removes every arc and beacon. */
  clearSignals() {
    this.queue.length = 0;
    this.arriving = false;
    for (const arc of this.arcs.values()) {
      gsap.killTweensOf(arc.uniforms.uDraw);
      gsap.killTweensOf(arc.uniforms.uHot);
      gsap.killTweensOf(arc.uniforms.uAlpha);
      this.arcGroup.remove(arc.mesh);
      arc.mesh.geometry.dispose();
      arc.mesh.material.dispose();
    }
    this.arcs.clear();
    this.beaconSlots.clear();
    this.beaconCount = 0;
    this.beacons?.geometry.setDrawRange(0, 0);
  }

  /**
   * Replaces what is on the planet.
   *   instant    everything is simply there
   *   timelapse  arcs draw one after another, like the session replayed quickly
   * Returns the number of seconds the animation takes.
   */
  setSignals(signals: Signal[], mode: "instant" | "timelapse" = "instant"): number {
    this.clearSignals();
    const instant = mode === "instant" || this.reducedMotion;
    const gap = clamp(7 / Math.max(signals.length, 1), 0.05, 0.22);
    signals.forEach((signal, i) => {
      const start = instant ? 0 : 0.2 + i * gap;
      const arc = this.createArc(signal, instant ? -10 : this.time.value + start);
      if (!arc) return;
      if (instant) {
        arc.uniforms.uDraw.value = 1;
        arc.beacons[1] = this.lightBeacon(
          arc.to,
          this.divisions.findIndex((d) => d.id === signal.to),
          -10,
        );
        return;
      }
      arc.uniforms.uHot.value = 1;

      gsap.to(arc.uniforms.uDraw, {
        value: 1,
        duration: 1.1,
        delay: start,
        ease: "power2.inOut",
        onComplete: () => this.landArc(arc),
      });
      gsap.to(arc.uniforms.uHot, { value: 0, duration: 1.2, delay: start + 0.9, ease: "power1.out" });
    });
    this.applyHighlight(0);
    return instant ? 0 : 0.2 + signals.length * gap + 1.1;
  }

  /** Queues a signal that just arrived. Arrivals play one at a time. */
  pushSignal(signal: Signal) {
    if (this.arcs.has(signal.seq) || this.queue.some((s) => s.seq === signal.seq)) return;
    this.queue.push(signal);
    if (!this.arriving) this.nextArrival();
  }

  private nextArrival() {
    const signal = this.queue.shift();
    if (!signal) {
      this.arriving = false;
      return;
    }
    this.arriving = true;
    const arc = this.createArc(signal, this.time.value);
    if (!arc) {
      this.nextArrival();
      return;
    }
    this.options.onArrival?.(signal);

    if (this.reducedMotion) {
      arc.uniforms.uDraw.value = 1;
      this.landArc(arc);
      this.later(1.2, () => this.nextArrival());
      return;
    }

    // When several people send at once, skip the camera move and draw faster.
    const busy = this.queue.length > 3;
    const turn = busy || this.held || this.dragging ? 0 : 0.85;
    const draw = busy ? 0.8 : 1.5;
    if (turn > 0) this.face(arc.mid, turn, 0.75);

    const fromIndex = this.divisions.findIndex((d) => d.id === signal.from);
    const toIndex = this.divisions.findIndex((d) => d.id === signal.to);
    arc.uniforms.uHot.value = 1;
    this.later(turn * 0.6, () => this.ringAt(arc.from, divisionColor(fromIndex)));

    gsap.to(arc.uniforms.uDraw, {
      value: 1,
      duration: draw,
      delay: turn * 0.7,
      ease: "power2.inOut",
      onComplete: () => {
        this.landArc(arc);
        this.ringAt(arc.to, divisionColor(toIndex), 0.095);
      },
    });
    gsap.to(arc.uniforms.uHot, { value: 0, duration: 2.2, delay: turn * 0.7 + draw, ease: "power2.out" });
    this.later(busy ? 0.45 : turn * 0.7 + draw + 0.9, () => this.nextArrival());
  }

  removeSignal(seq: number) {
    const arc = this.arcs.get(seq);
    if (!arc) return;
    this.arcs.delete(seq);
    gsap.killTweensOf(arc.uniforms.uAlpha);
    gsap.to(arc.uniforms.uAlpha, {
      value: 0,
      duration: 0.5,
      onComplete: () => {
        this.arcGroup.remove(arc.mesh);
        arc.mesh.geometry.dispose();
        arc.mesh.material.dispose();
      },
    });
    // Beacons are shared between arcs, so rebuild them from what is left.
    this.beaconSlots.clear();
    this.beaconCount = 0;
    this.beacons.geometry.setDrawRange(0, 0);
    for (const rest of this.arcs.values()) {
      const fromIndex = this.divisions.findIndex((d) => d.id === rest.signal.from);
      const toIndex = this.divisions.findIndex((d) => d.id === rest.signal.to);
      rest.beacons = [this.lightBeacon(rest.from, fromIndex, -10), this.lightBeacon(rest.to, toIndex, -10)];
    }
    this.applyHighlight(0.3);
  }

  // --------------------------------------------------------------- highlight

  /**
   * Lights part of the planet and dims the rest, turning to face it.
   * Pass null to light everything and let the planet spin again.
   */
  setHighlight(highlight: Highlight | null, options: { face?: boolean; flash?: boolean } = {}) {
    this.highlight = highlight;
    this.applyHighlight(this.reducedMotion ? 0 : 0.7);

    if (!highlight) {
      this.held = false;
      if (!this.reducedMotion) {
        gsap.to(this.state, { pitch: IDLE_PITCH, duration: 1.6, ease: "power2.inOut", overwrite: "auto" });
      }
      return;
    }

    const lit = this.litArcs(highlight);
    if (options.flash && !this.reducedMotion) {
      lit.forEach((arc, i) => {
        gsap.killTweensOf(arc.uniforms.uHot);

        gsap.fromTo(
          arc.uniforms.uHot,
          { value: 1 },
          { value: 0, duration: 1.6, delay: 0.25 + Math.min(i * 0.05, 0.6), ease: "power2.out" },
        );
      });
    }

    if (options.face === false) return;
    const targets: Vec3[] = [];
    for (const id of highlight.divisions ?? []) {
      const index = this.divisions.findIndex((d) => d.id === id);
      if (index >= 0) targets.push(this.continents[index].center);
    }
    if (targets.length === 0) for (const arc of lit) targets.push(arc.mid);
    if (targets.length === 0) return;
    this.held = true;
    this.face(normalize(targets.reduce<Vec3>((sum, p) => add(sum, p), [0, 0, 0])), 1.3, 0.85);
  }

  private litArcs(highlight: Highlight): Arc[] {
    const all = [...this.arcs.values()];
    if (highlight.seqs) {
      const wanted = new Set(highlight.seqs);
      return all.filter((arc) => wanted.has(arc.signal.seq));
    }
    if (highlight.divisions) {
      const wanted = new Set(highlight.divisions);
      return all.filter((arc) => wanted.has(arc.signal.from) || wanted.has(arc.signal.to));
    }
    return all;
  }

  private applyHighlight(duration: number) {
    const highlight = this.highlight;
    const lit = highlight ? new Set(this.litArcs(highlight).map((arc) => arc.signal.seq)) : null;

    const litDivisions = new Set<string>(highlight?.divisions ?? []);
    if (highlight && lit && litDivisions.size === 0) {
      for (const arc of this.arcs.values()) {
        if (lit.has(arc.signal.seq)) {
          litDivisions.add(arc.signal.from);
          litDivisions.add(arc.signal.to);
        }
      }
    }

    for (const arc of this.arcs.values()) {
      const target = !lit || lit.has(arc.signal.seq) ? 1 : 0.045;
      gsap.killTweensOf(arc.uniforms.uAlpha);
      if (duration === 0) arc.uniforms.uAlpha.value = target;
      else gsap.to(arc.uniforms.uAlpha, { value: target, duration, ease: "power2.out" });
    }
    this.syncBeacons();

    this.divisions.forEach((division, i) => {
      const target = !highlight || litDivisions.has(division.id) ? 1 : 0.2;
      const label = this.labels[i];
      if (label) label.focus = target;
      const proxy = this.focusProxy[i];
      gsap.killTweensOf(proxy);
      if (duration === 0) {
        proxy.v = target;
        this.focus.value[i] = target;
      } else {
        gsap.to(proxy, {
          v: target,
          duration,
          ease: "power2.out",
          onUpdate: () => {
            this.focus.value[i] = proxy.v;
          },
        });
      }
    });
    const oceanTarget = highlight ? 0.55 : 1;
    if (duration === 0) this.ocean.value = oceanTarget;
    else gsap.to(this.ocean, { value: oceanTarget, duration, ease: "power2.out", overwrite: "auto" });
  }

  /** Dims the beacons that only belong to dimmed arcs. */
  private syncBeacons() {
    const highlight = this.highlight;
    const lit = highlight ? new Set(this.litArcs(highlight).map((arc) => arc.signal.seq)) : null;
    const dim = this.beacons.geometry.getAttribute("aDim") as THREE.BufferAttribute;
    for (const arc of this.arcs.values()) {
      if (lit && !lit.has(arc.signal.seq))
        for (const slot of arc.beacons) if (slot >= 0) dim.setX(slot, 0.12);
    }
    // A beacon shared with a lit arc stays lit, whatever its other arcs do.
    for (const arc of this.arcs.values()) {
      if (!lit || lit.has(arc.signal.seq)) for (const slot of arc.beacons) if (slot >= 0) dim.setX(slot, 1);
    }
    dim.needsUpdate = true;
  }

  // ------------------------------------------------------------------ motion

  /** Turns the planet so a surface point faces the camera. */
  private face(point: Vec3, duration: number, pitchAmount: number) {
    const { lat, lon } = toLatLon(point);
    const yaw = this.state.yaw + shortestTurn(this.state.yaw, -lon);
    const pitch = clamp(lat * pitchAmount, -0.55, 0.62);
    this.velocity = 0;
    if (this.reducedMotion) {
      this.state.yaw = yaw;
      this.state.pitch = pitch;
      return;
    }
    gsap.to(this.state, { yaw, pitch, duration, ease: "power3.inOut", overwrite: "auto" });
    this.pitchBack?.kill();
    if (!this.held) {
      // Let the arc be seen, then drift back to the resting tilt.
      this.pitchBack = this.later(duration + 3, () => {
        if (this.held || this.dragging) return;
        gsap.to(this.state, { pitch: IDLE_PITCH, duration: 2.4, ease: "power2.inOut", overwrite: "auto" });
      });
    }
  }

  /** Fades the planet in: dots rise, atmosphere lights up. */
  intro(duration = 2.4) {
    if (this.reducedMotion) {
      this.reveal.value = 1;
      return;
    }
    this.reveal.value = 0;
    gsap.to(this.reveal, { value: 1, duration, ease: "power2.out" });
    gsap.from(this.state, { yaw: this.state.yaw - 0.9, duration: duration + 0.6, ease: "power3.out" });
  }

  /** Moves and resizes the planet inside its container. */
  setFraming(framing: Framing, duration = 1.4) {
    this.framing = framing;
    const target = this.frameTarget();
    if (duration === 0 || this.reducedMotion) {
      Object.assign(this.frameState, target);
      this.applyFrame();
      return;
    }

    gsap.to(this.frameState, {
      ...target,
      duration,
      ease: "power3.inOut",
      overwrite: "auto",
      onUpdate: () => this.applyFrame(),
    });
  }

  setSpinning(spinning: boolean) {
    this.spinning = spinning;
  }

  private frameTarget() {
    const visibleHeight = 2 * CAMERA_DISTANCE * Math.tan((FOV * Math.PI) / 360);
    const aspect = this.width / this.height;
    return {
      x: (this.framing.cx - 0.5) * visibleHeight * aspect,
      y: (0.5 - this.framing.cy) * visibleHeight,
      scale: ((this.framing.r * Math.min(this.width, this.height)) / this.height) * visibleHeight,
    };
  }

  private applyFrame() {
    this.root.position.set(this.frameState.x, this.frameState.y, 0);
    this.root.scale.setScalar(this.frameState.scale);
    const pixelHeight = this.height * this.renderer.getPixelRatio();
    const visibleHeight = 2 * CAMERA_DISTANCE * Math.tan((FOV * Math.PI) / 360);
    // Dot diameter on screen follows the planet's size, with a floor so dots
    // never vanish on a small planet.
    const planetPixels = (this.frameState.scale / visibleHeight) * pixelHeight;
    this.dotSize.value = Math.max(planetPixels * 0.078, 6 * this.renderer.getPixelRatio());
    this.dotScale.value = planetPixels * (CAMERA_DISTANCE - this.frameState.scale);
  }

  private resize() {
    if (this.disposed) return;
    this.width = Math.max(this.container.clientWidth, 1);
    this.height = Math.max(this.container.clientHeight, 1);
    this.renderer.setSize(this.width, this.height);
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    Object.assign(this.frameState, this.frameTarget());
    this.applyFrame();
  }

  private bindPointer() {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      this.dragging = true;
      this.velocity = 0;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      gsap.killTweensOf(this.state);
      el.setPointerCapture(event.pointerId);
      el.classList.add("is-dragging");
      if (this.idleTimer) clearTimeout(this.idleTimer);
    });
    el.addEventListener("pointermove", (event) => {
      if (!this.dragging) return;
      const dx = event.clientX - this.lastPointer.x;
      const dy = event.clientY - this.lastPointer.y;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      const sensitivity = 2.4 / Math.max(this.width, 320);
      this.state.yaw += dx * sensitivity * 1.6;
      this.state.pitch = clamp(this.state.pitch + dy * sensitivity, -0.9, 0.9);
      this.velocity = dx * sensitivity * 1.6 * 60;
    });
    const release = (event: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      el.classList.remove("is-dragging");
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      // After a pause, settle back to the resting tilt.
      this.idleTimer = setTimeout(() => {
        if (this.held || this.dragging || this.disposed) return;
        gsap.to(this.state, { pitch: IDLE_PITCH, duration: 2.2, ease: "power2.inOut" });
      }, 2600);
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
  }

  private readonly tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min((now - (this.lastFrame || now)) / 1000, 0.05);
    this.lastFrame = now;
    if (!this.visible || document.hidden) return;

    this.time.value += dt;
    const t = this.time.value;

    const idle = this.spinning && !this.held && !this.dragging && !this.reducedMotion;
    this.spinRate += ((idle ? SPIN_SPEED : 0) - this.spinRate) * (1 - Math.exp(-dt * 1.4));
    if (!this.dragging) {
      // A flick coasts out and hands over to the idle spin without a seam.
      this.state.yaw += (this.velocity + this.spinRate) * dt;
      this.velocity *= Math.pow(0.08, dt);
      if (Math.abs(this.velocity) < 0.0005) this.velocity = 0;
    }

    // A held planet still breathes a little so the screen never looks frozen.
    const sway = this.held && !this.reducedMotion ? Math.sin(t * 0.32) * 0.07 : 0;
    this.spin.rotation.y = this.state.yaw + sway;
    this.tilt.rotation.x = this.state.pitch;
    this.stars.rotation.y = t * 0.004 + this.state.yaw * 0.03;
    this.satellite.position.set(Math.cos(t * 0.21) * 1.46, 0, Math.sin(t * 0.21) * 1.46);

    this.composer.render();
    this.updateLabels();
  };

  private readonly scratch = new THREE.Vector3();
  private readonly scratchNormal = new THREE.Vector3();

  private updateLabels() {
    if (this.labels.length === 0) return;
    this.spin.updateWorldMatrix(true, false);
    for (const label of this.labels) {
      this.scratch.copy(label.anchor).applyMatrix4(this.spin.matrixWorld);
      // How squarely the label's patch of ground faces the camera.
      this.scratchNormal.copy(label.anchor).normalize().transformDirection(this.spin.matrixWorld);
      const facing = this.scratchNormal.z;
      this.scratch.project(this.camera);
      const x = (this.scratch.x * 0.5 + 0.5) * this.width;
      const y = (-this.scratch.y * 0.5 + 0.5) * this.height;
      const opacity = clamp((facing - 0.08) / 0.3, 0, 1) * (0.25 + 0.75 * label.focus) * this.reveal.value;
      label.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      label.el.style.opacity = opacity.toFixed(3);
      label.el.style.pointerEvents = opacity > 0.5 ? "auto" : "none";
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    for (const call of this.delayed) call.kill();
    this.delayed.clear();
    gsap.killTweensOf([this.state, this.frameState, this.reveal, this.ocean, ...this.focusProxy]);
    for (const ring of this.rings) gsap.killTweensOf([ring.scale, ring.material]);
    this.clearSignals();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}
