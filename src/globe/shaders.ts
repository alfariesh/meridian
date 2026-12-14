/** GLSL for the planet. Kept in one place so the look can be tuned together. */

export const MAX_DIVISIONS = 10;

/** Visible disc of a surface dot, as a fraction of its sprite. */
export const DISC = 0.6;

/** The dark body of the planet: continent glow, rim light, and a soft day side. */
export const CORE_VERTEX = /* glsl */ `
  varying vec3 vObject;
  varying vec3 vViewNormal;
  void main() {
    vObject = position;
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const CORE_FRAGMENT = /* glsl */ `
  uniform vec3 uCenters[${MAX_DIVISIONS}];
  uniform vec3 uColors[${MAX_DIVISIONS}];
  uniform float uRadii[${MAX_DIVISIONS}];
  uniform float uFocus[${MAX_DIVISIONS}];
  uniform int uCount;
  uniform float uReveal;
  varying vec3 vObject;
  varying vec3 vViewNormal;

  void main() {
    vec3 p = normalize(vObject);
    vec3 n = normalize(vViewNormal);
    float day = 0.5 + 0.5 * clamp(dot(n, normalize(vec3(-0.5, 0.45, 0.75))), 0.0, 1.0);

    vec3 color = vec3(0.010, 0.014, 0.028) * (0.6 + 0.8 * day);

    // Each continent lights the ground beneath it in its division's colour.
    for (int i = 0; i < ${MAX_DIVISIONS}; i++) {
      if (i >= uCount) break;
      float angle = acos(clamp(dot(p, uCenters[i]), -1.0, 1.0));
      float glow = smoothstep(uRadii[i] * 2.3, 0.0, angle);
      color += uColors[i] * glow * glow * 0.085 * uFocus[i] * day * uReveal;
    }

    float edge = 1.0 - max(n.z, 0.0);
    color += vec3(0.04, 0.15, 0.45) * pow(edge, 3.0) * 0.7;
    // A thin bright line right at the silhouette.
    color += vec3(0.12, 0.38, 1.0) * pow(edge, 12.0) * 0.55;

    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Glow outside the silhouette, drawn on the inside of a larger shell. */
export const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vViewNormal;
  void main() {
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ATMOSPHERE_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  uniform float uEdge;
  varying vec3 vViewNormal;
  void main() {
    vec3 n = normalize(vViewNormal);
    // On the far half of the shell, -n.z runs from 0 at the shell's edge to
    // uEdge where the line of sight grazes the planet.
    float t = clamp(-n.z / uEdge, 0.0, 1.0);
    float glow = pow(t, 3.4);
    float lit = 0.55 + 0.45 * clamp(dot(normalize(n.xy + 0.0001), normalize(vec2(-0.6, 0.55))), -1.0, 1.0);
    vec3 color = mix(vec3(0.06, 0.22, 0.85), vec3(0.22, 0.6, 1.0), glow) * glow * lit * 0.4;
    gl_FragColor = vec4(color * uStrength, 1.0);
  }
`;

/**
 * The dot field that makes up oceans and continents.
 *
 * aSize is the dot's sprite diameter in planet radii, so uDotScale (planet
 * radius in pixels times the camera distance to the surface) turns it into
 * pixels. The visible disc is DISC of the sprite; the rest is room for a halo.
 *   aKind 0  ocean dot, tinted by the continents nearby
 *   aKind 1  small dot on land, between the main ones
 *   aKind 2  main dot of a continent
 */
export const DOTS_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aDivision;
  attribute float aDepth;
  attribute float aKind;
  uniform float uTime;
  uniform float uDotScale;
  uniform float uReveal;
  uniform float uOcean;
  uniform float uFocus[${MAX_DIVISIONS}];
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPixels;
  varying float vHalo;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * position);
    float facing = n.z;
    float day = 0.55 + 0.45 * clamp(dot(n, normalize(vec3(-0.5, 0.45, 0.75))), 0.0, 1.0);
    bool land = aDivision >= 0.0;
    float focus = land ? uFocus[int(aDivision + 0.5)] : uOcean;

    // The surface fills in from the top down, with a little jitter.
    float reveal = smoothstep(aPhase * 0.72, aPhase * 0.72 + 0.28, uReveal);

    // One slow band of light sweeps the whole planet, and on land soft rings
    // travel out from each continent's centre. Both move every dot together,
    // so the surface feels alive without random flicker.
    float sweep = 0.5 + 0.5 * sin(uTime * 0.55 - dot(position, vec3(0.8, 0.35, 0.5)) * 5.0);
    float ripple = 0.5 + 0.5 * sin(uTime * 1.3 + aDepth * 10.0);
    float glow = land
      ? 0.78 + 0.16 * sweep + 0.22 * ripple * smoothstep(0.0, 0.5, aDepth)
      : 0.8 + 0.3 * sweep;

    // Dots shrink and fade towards the rim, the way a real grid foreshortens.
    float limb = smoothstep(0.0, 0.42, facing);
    float perspective = mix(0.3, 1.0, smoothstep(0.0, 0.75, facing));

    float pixels = aSize * uDotScale * perspective * mix(0.4, 1.0, reveal) / -mv.z;
    gl_PointSize = max(pixels, 1.5);
    vPixels = gl_PointSize;
    // Points thinner than a pixel shimmer as they move; fade them instead.
    float tiny = clamp(pixels * ${DISC.toFixed(2)} / 1.4, 0.0, 1.0);

    vColor = aColor * day * glow;
    vAlpha = focus * reveal * limb * tiny;
    vHalo = aKind > 1.5 ? 0.3 : 0.0;
    gl_Position = projectionMatrix * mv;
  }
`;

export const DOTS_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPixels;
  varying float vHalo;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    // A crisp disc with a one-pixel anti-aliased edge, at any size.
    float aa = 1.6 / vPixels;
    float disc = 1.0 - smoothstep(${DISC.toFixed(2)} - aa, ${DISC.toFixed(2)} + aa, d);
    float halo = pow(1.0 - d, 2.2) * vHalo;
    vec3 core = mix(vColor, vColor * 1.25 + 0.06, smoothstep(0.35, 0.0, d) * vHalo);
    gl_FragColor = vec4((core * disc + vColor * halo) * vAlpha, 1.0);
  }
`;

/** Bright points where signals leave and land. */
export const BEACON_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aBorn;
  attribute float aDim;
  uniform float uTime;
  uniform float uSize;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlash;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    // A beacon lit for a future moment (a queued arc) stays dark until then.
    float age = uTime - aBorn;
    float lit = step(0.0, age);
    vFlash = exp(-max(age, 0.0) * 1.6);
    float breathe = 0.9 + 0.1 * sin(uTime * 2.0 + aBorn * 3.7);
    vColor = aColor;
    vAlpha = aDim * lit * smoothstep(-0.02, 0.25, n.z);
    gl_PointSize = aSize * uSize * (2.4 + 3.2 * vFlash) * breathe / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const BEACON_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlash;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = smoothstep(0.42, 0.0, d);
    float halo = pow(max(1.0 - d, 0.0), 2.4) * 0.55;
    vec3 color = mix(vColor, vec3(1.0), core * (0.55 + 0.45 * vFlash));
    gl_FragColor = vec4(color * (core + halo) * vAlpha * (1.0 + vFlash), 1.0);
  }
`;

/**
 * One arc. uv.x runs from the sender (0) to the receiver (1).
 *   uKind 0  kudos     a steady line with a pulse of light travelling to the receiver
 *   uKind 1  friction  a broken line whose pulse dies before it arrives
 *   uKind 2  promise   a fine golden line with slow pulses travelling both ways
 */
export const ARC_VERTEX = /* glsl */ `
  varying float vU;
  void main() {
    vU = uv.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ARC_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uTime;
  uniform float uDraw;
  uniform float uHot;
  uniform float uAlpha;
  uniform float uSeed;
  uniform float uKind;
  varying float vU;

  float trail(float head, float u, float sharpness) {
    float behind = head - u;
    if (behind < 0.0) behind += 1.0;
    return exp(-behind * sharpness);
  }

  void main() {
    if (vU > uDraw) discard;

    vec3 color = mix(uColorA, uColorB, smoothstep(0.0, 1.0, vU));
    float intensity = 0.2;
    float alpha = 1.0;

    if (uKind < 0.5) {
      float head = fract(uTime * 0.16 + uSeed);
      intensity += 0.85 * trail(head, vU, 8.0);
    } else if (uKind < 1.5) {
      float dash = step(0.42, fract(vU * 34.0 - uTime * 0.05));
      float flicker = 0.72 + 0.28 * sin(uTime * 6.0 + uSeed * 41.0) * sin(uTime * 2.3 + uSeed * 17.0);
      float head = fract(uTime * 0.2 + uSeed);
      float pulse = trail(head, vU, 11.0) * smoothstep(0.8, 0.3, vU);
      alpha *= dash;
      intensity = (0.32 + 1.0 * pulse) * flicker;
    } else {
      float forward = trail(fract(uTime * 0.09 + uSeed), vU, 7.0);
      float back = trail(fract(uTime * 0.09 + uSeed + 0.5), 1.0 - vU, 7.0);
      float sparkle = 0.85 + 0.15 * sin(vU * 90.0 - uTime * 3.0 + uSeed * 30.0);
      intensity = (0.24 + 0.65 * (forward + back)) * sparkle;
    }

    // The drawing front burns bright while an arc is arriving.
    float front = smoothstep(0.09, 0.0, uDraw - vU) * uHot;
    intensity += front * 2.2 + uHot * 0.35;
    color = mix(color, vec3(1.0), clamp(front * 0.75, 0.0, 1.0));

    float ends = smoothstep(0.0, 0.025, vU) * smoothstep(1.0, 0.975, vU);
    gl_FragColor = vec4(color * intensity * alpha * ends * uAlpha, 1.0);
  }
`;

export const STARS_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vAlpha = 0.45 + 0.55 * sin(uTime * (0.4 + aPhase) + aPhase * 40.0);
    gl_PointSize = aSize * uPixelRatio;
    gl_Position = projectionMatrix * mv;
  }
`;

export const STARS_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float disc = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vec3(0.72, 0.8, 1.0) * disc * vAlpha * 0.6, 1.0);
  }
`;
