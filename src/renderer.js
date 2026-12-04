/**
 * 3D-to-ASCII Botanical Renderer Engine.
 * Builds dense 3D parametric point clouds for flowers and projects them
 * into a Z-buffered, glowing, animated ASCII character grid on Canvas2D.
 */

const SHADE_RAMP = ' .,:;-~+=*x#%@';
const SPARK_CHARS = ['.', ':', '+', '*', '#'];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function mixRgb(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

export function mixRgb3(c1, c2, c3, t) {
  if (t < 0.5) return mixRgb(c1, c2, t * 2);
  return mixRgb(c2, c3, (t - 0.5) * 2);
}

// Deterministic fast pseudo-random for consistent botanical speckles & textures
export function hash2(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Vector math helpers
export function vecAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function vecSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function vecScale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
export function vecCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function vecDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function vecNorm(a) {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function rotateAroundAxis(v, axis, angle) {
  const k = vecNorm(axis);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const kDotV = vecDot(k, v);
  const kCrossV = vecCross(k, v);
  return [
    v[0] * cosA + kCrossV[0] * sinA + k[0] * kDotV * (1 - cosA),
    v[1] * cosA + kCrossV[1] * sinA + k[1] * kDotV * (1 - cosA),
    v[2] * cosA + kCrossV[2] * sinA + k[2] * kDotV * (1 - cosA),
  ];
}

export function buildBasisFromForward(forward, hintUp = [0, 1, 0]) {
  const f = vecNorm(forward);
  let r = vecCross(f, hintUp);
  if (Math.hypot(r[0], r[1], r[2]) < 1e-4) {
    r = vecCross(f, [1, 0, 0]);
  }
  r = vecNorm(r);
  const u = vecNorm(vecCross(r, f));
  return { f, r, u };
}

const LIGHT_DIR = vecNorm([-0.38, 0.65, 0.82]);

/**
 * Collects 3D botanical sample points in local flower space:
 * x: horizontal (-left/+right), y: vertical (0 at soil base, +up), z: depth (+toward viewer).
 */
export class PointBuilder {
  constructor(density = 1) {
    this.points = [];
    this.density = density;
  }

  push(x, y, z, r, g, b, birth, sway = 0, ch = '', glow = 0.35) {
    this.points.push({
      x,
      y,
      z,
      r: clamp(r | 0, 0, 255),
      g: clamp(g | 0, 0, 255),
      b: clamp(b | 0, 0, 255),
      birth: clamp(birth, 0, 1),
      sway,
      ch,
      glow,
    });
  }

  /**
   * Quadratic Bezier 3D tube for stems & branches.
   */
  addStem(p0, p1, p2, r0, r1, colBase, colTop, birth0 = 0.0, birth1 = 0.28, swayBase = 0.05, swayTop = 0.45) {
    const approxLen =
      Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) +
      Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
    const stepsT = Math.max(12, Math.ceil(approxLen * 2.2 * this.density));
    const stepsRing = Math.max(5, Math.ceil(Math.max(r0, r1) * 4.5 * this.density));

    for (let i = 0; i <= stepsT; i++) {
      const t = i / stepsT;
      const it = 1 - t;
      const cx = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0];
      const cy = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
      const cz = it * it * p0[2] + 2 * it * t * p1[2] + t * t * p2[2];

      const tx = 2 * it * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      const ty = 2 * it * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      const tz = 2 * it * (p1[2] - p0[2]) + 2 * t * (p2[2] - p1[2]);
      const { r: right, u: up } = buildBasisFromForward([tx, ty, tz]);

      const rad = lerp(r0, r1, t);
      const col = mixRgb(colBase, colTop, t);
      const birth = lerp(birth0, birth1, t);
      const sway = lerp(swayBase, swayTop, t * t);

      // Pick directional char hint from tangent slope
      const slope = tx / (Math.abs(ty) + 0.3);
      const dirHint = slope > 0.38 ? '/' : slope < -0.38 ? '\\' : '|';

      for (let j = 0; j < stepsRing; j++) {
        const ang = (j / stepsRing) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = right[0] * ca + up[0] * sa;
        const ny = right[1] * ca + up[1] * sa;
        const nz = right[2] * ca + up[2] * sa;

        const lum = clamp(0.38 + 0.68 * Math.max(0, vecDot([nx, ny, nz], LIGHT_DIR)), 0.28, 1.08);
        const charChoice = lum > 0.65 ? '#' : lum > 0.44 ? dirHint : ':';
        this.push(
          cx + nx * rad,
          cy + ny * rad,
          cz + nz * rad,
          col[0] * (0.55 + 0.6 * lum),
          col[1] * (0.55 + 0.6 * lum),
          col[2] * (0.55 + 0.6 * lum),
          birth,
          sway,
          charChoice,
          0.24
        );
      }
    }
  }

  /**
   * 3D curved botanical leaf.
   */
  addLeaf({
    origin,
    dir,
    upHint = [0, 1, 0],
    length = 18,
    width = 4.2,
    arch = -3.5,
    cup = 0.6,
    colBase = [24, 92, 42],
    colTip = [86, 178, 82],
    birth0 = 0.16,
    birth1 = 0.46,
    swayBase = 0.18,
    swayTip = 0.55,
    taperPower = 0.75,
  }) {
    const { f, r, u } = buildBasisFromForward(dir, upHint);
    const stepsV = Math.max(10, Math.ceil(length * 1.9 * this.density));
    const stepsU = Math.max(6, Math.ceil(width * 2.2 * this.density));

    const evalPos = (uN, vN) => {
      const wProfile = Math.sin(Math.PI * Math.pow(clamp(vN, 0.001, 0.999), taperPower));
      const halfW = width * 0.5 * wProfile;
      const along = vN * length;
      const archOff = arch * (vN * vN);
      const cupOff = cup * (uN * uN) * wProfile;
      return [
        origin[0] + f[0] * along + r[0] * (uN * halfW) + u[0] * (archOff + cupOff),
        origin[1] + f[1] * along + r[1] * (uN * halfW) + u[1] * (archOff + cupOff),
        origin[2] + f[2] * along + r[2] * (uN * halfW) + u[2] * (archOff + cupOff),
      ];
    };

    for (let iv = 0; iv <= stepsV; iv++) {
      const vN = iv / stepsV;
      for (let iu = 0; iu <= stepsU; iu++) {
        const uN = (iu / stepsU) * 2 - 1;
        const p = evalPos(uN, vN);
        const pv = evalPos(uN, Math.min(1, vN + 0.04));
        const pu = evalPos(Math.min(1, uN + 0.06), vN);
        const n = vecNorm(vecCross(vecSub(pu, p), vecSub(pv, p)));
        const nDot = Math.abs(vecDot(n, LIGHT_DIR));
        const vein = Math.exp(-uN * uN * 18) * 0.2;
        const lum = clamp(0.42 + 0.68 * nDot + vein, 0.34, 1.15);

        const col = mixRgb(colBase, colTip, vN * 0.85 + (1 - Math.abs(uN)) * 0.15);
        const charHint = Math.abs(uN) < 0.12 ? '~' : '';
        this.push(
          p[0],
          p[1],
          p[2],
          col[0] * lum,
          col[1] * lum,
          col[2] * lum,
          lerp(birth0, birth1, vN),
          lerp(swayBase, swayTip, vN),
          charHint,
          0.3
        );
      }
    }
  }

  /**
   * Versatile 3D sculpted petal for lilies, plumeria, peonies, sakura, lotus, roses.
   */
  addPetal({
    origin,
    dir,
    upHint = [0, 1, 0],
    length = 16,
    width = 6,
    cup = 1.6,
    curl = -2.2,
    twist = 0,
    ruffleAmp = 0,
    ruffleFreq = 5,
    notch = 0,
    shapePower = 0.72,
    colBase = [255, 210, 90],
    colMid = [245, 70, 110],
    colTip = [255, 175, 200],
    spots = false,
    midrib = true,
    birth0 = 0.36,
    birth1 = 0.86,
    sway = 0.58,
  }) {
    const { f, r, u } = buildBasisFromForward(dir, upHint);
    const stepsV = Math.max(12, Math.ceil(length * 2.1 * this.density));
    const stepsU = Math.max(8, Math.ceil(width * 2.2 * this.density));

    const evalPos = (uN, vN) => {
      const vEff = clamp(vN, 0.001, 0.999);
      const profile = Math.pow(Math.sin(Math.PI * Math.pow(vEff, shapePower)), 0.82);
      const halfW = width * 0.5 * profile;
      const xLocal = uN * halfW;

      // Optional sakura notch at tip
      const notchCut = notch > 0 && vN > 0.78 ? notch * Math.exp(-uN * uN * 12) * ((vN - 0.78) / 0.22) : 0;
      const along = (vN - notchCut) * length;

      // Cup + outward recurve + midrib crease + ruffle
      const arch = curl * Math.pow(vN, 1.9);
      const cupping = cup * (uN * uN) * profile;
      const rib = midrib ? -0.38 * Math.exp(-uN * uN * 14) * profile : 0;
      const ruffle =
        ruffleAmp !== 0
          ? ruffleAmp * Math.sin(uN * Math.PI * ruffleFreq + vN * 4.0) * Math.pow(vN, 1.3) * (0.35 + 0.65 * Math.abs(uN))
          : 0;

      // Optional twist (great for plumeria overlap)
      const tw = twist * vN;
      const cosT = Math.cos(tw);
      const sinT = Math.sin(tw);
      const rRot = [r[0] * cosT + u[0] * sinT, r[1] * cosT + u[1] * sinT, r[2] * cosT + u[2] * sinT];
      const uRot = [u[0] * cosT - r[0] * sinT, u[1] * cosT - r[1] * sinT, u[2] * cosT - r[2] * sinT];

      const lift = arch + cupping + rib + ruffle;
      return [
        origin[0] + f[0] * along + rRot[0] * xLocal + uRot[0] * lift,
        origin[1] + f[1] * along + rRot[1] * xLocal + uRot[1] * lift,
        origin[2] + f[2] * along + rRot[2] * xLocal + uRot[2] * lift,
      ];
    };

    for (let iv = 0; iv <= stepsV; iv++) {
      const vN = iv / stepsV;
      for (let iu = 0; iu <= stepsU; iu++) {
        const uN = (iu / stepsU) * 2 - 1;
        // Skip center slit for deep notch
        if (notch > 0.25 && vN > 0.9 && Math.abs(uN) < 0.14) continue;

        const p = evalPos(uN, vN);
        const pv = evalPos(uN, Math.min(1, vN + 0.03));
        const pu = evalPos(Math.min(1, uN + 0.05), vN);
        const n = vecNorm(vecCross(vecSub(pu, p), vecSub(pv, p)));

        const diffuse = Math.abs(vecDot(n, LIGHT_DIR));
        const rim = Math.pow(Math.abs(uN), 2.4) * 0.22;
        const crease = midrib ? Math.exp(-uN * uN * 24) * 0.18 : 0;
        const ao = 0.72 + 0.28 * clamp(vN * 1.4, 0, 1);
        const lum = clamp((0.36 + 0.66 * diffuse + rim - crease * 0.3) * ao, 0.22, 1.15);

        let col = mixRgb3(colBase, colMid, colTip, clamp(vN * 0.85 + Math.abs(uN) * 0.18, 0, 1));

        // Optional lily speckles near throat/mid
        if (spots && vN > 0.14 && vN < 0.62 && Math.abs(uN) < 0.62) {
          const sp = hash2(Math.round(iv * 1.7), Math.round(iu * 2.3));
          if (sp > 0.89) {
            col = [Math.max(40, col[0] * 0.42), Math.max(10, col[1] * 0.25), Math.max(20, col[2] * 0.35)];
          }
        }

        // Subtle midrib bright/warm line
        if (midrib && Math.abs(uN) < 0.07 && vN < 0.85) {
          col = mixRgb(col, [255, 248, 210], 0.25);
        }

        this.push(
          p[0],
          p[1],
          p[2],
          col[0] * lum,
          col[1] * lum,
          col[2] * lum,
          lerp(birth0, birth1, vN),
          lerp(sway * 0.65, sway, vN),
          '',
          0.48
        );
      }
    }
  }

  /**
   * Curved stamen filament with bright pollen anther.
   */
  addStamen({
    origin,
    dir,
    curl = [0, 0.35, 0.3],
    length = 8.5,
    colFilament = [220, 235, 165],
    colAnther = [255, 196, 48],
    birth0 = 0.76,
    birth1 = 0.96,
    sway = 0.66,
  }) {
    const f = vecNorm(dir);
    const steps = Math.max(8, Math.ceil(length * 2.2 * this.density));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = origin[0] + f[0] * length * t + curl[0] * t * t * length * 0.35;
      const y = origin[1] + f[1] * length * t + curl[1] * t * t * length * 0.35;
      const z = origin[2] + f[2] * length * t + curl[2] * t * t * length * 0.35;
      const col = t > 0.82 ? colAnther : colFilament;
      const ch = t > 0.85 ? '@' : t > 0.4 ? ':' : '.';
      this.push(x, y, z, col[0], col[1], col[2], lerp(birth0, birth1, t), sway, ch, t > 0.82 ? 0.85 : 0.25);

      if (t > 0.86) {
        // Plump anther cluster
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2;
          this.push(
            x + Math.cos(ang) * 0.42,
            y + Math.sin(ang) * 0.32,
            z + 0.25,
            colAnther[0],
            colAnther[1],
            colAnther[2],
            birth1,
            sway,
            '*',
            0.9
          );
        }
      }
    }
  }

  /**
   * Fluffy golden pom-pom sphere (for Mimosa).
   */
  addPomPom(center, radius, colCore, colOuter, birth0 = 0.42, birth1 = 0.92, sway = 0.62) {
    const rays = Math.max(22, Math.ceil(radius * 12 * this.density));
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < rays; i++) {
      const yN = 1 - (i / (rays - 1)) * 2;
      const rPlane = Math.sqrt(Math.max(0, 1 - yN * yN));
      const theta = golden * i;
      const dx = Math.cos(theta) * rPlane;
      const dz = Math.sin(theta) * rPlane;
      const dy = yN;
      const shade = clamp(0.45 + 0.55 * vecDot([dx, dy, dz], LIGHT_DIR), 0.28, 1.1);

      const shells = Math.max(2, Math.ceil(radius * 1.1));
      for (let s = 1; s <= shells; s++) {
        const frac = s / shells;
        const rad = radius * frac * (0.85 + 0.25 * hash2(i, s));
        const col = mixRgb(colCore, colOuter, frac);
        const ch = frac > 0.78 ? '*' : frac > 0.45 ? '+' : '@';
        this.push(
          center[0] + dx * rad,
          center[1] + dy * rad,
          center[2] + dz * rad,
          col[0] * shade,
          col[1] * shade,
          col[2] * shade,
          lerp(birth0, birth1, frac),
          sway,
          ch,
          0.68
        );
      }
    }
  }
}

/**
 * Canvas2D ASCII Grid Renderer with Z-buffer, glow bloom pass, and ambient particles.
 */
export class AsciiCanvasRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.glowCanvas = document.createElement('canvas');
    this.glowCtx = this.glowCanvas.getContext('2d');
    this.targetCols = options.targetCols || 140;
    this.minCellW = options.minCellW || 5.2;
    this.maxCellW = options.maxCellW || 9.2;
    this.fontFamily = options.fontFamily || "'JetBrains Mono', 'Menlo', 'Consolas', monospace";

    this.cols = 120;
    this.rows = 60;
    this.cellW = 7;
    this.cellH = 12;
    this.dpr = 1;

    this.zBuf = new Float32Array(0);
    this.charBuf = [];
    this.rBuf = new Uint8Array(0);
    this.gBuf = new Uint8Array(0);
    this.bBuf = new Uint8Array(0);
    this.glowBuf = new Float32Array(0);

    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    const rawCellW = this.width / this.targetCols;
    this.cellW = clamp(rawCellW, this.minCellW, this.maxCellW);
    this.cellH = this.cellW * 1.68;

    this.cols = Math.max(40, Math.floor(this.width / this.cellW));
    this.rows = Math.max(24, Math.floor(this.height / this.cellH));

    const total = this.cols * this.rows;
    this.zBuf = new Float32Array(total);
    this.charBuf = new Array(total);
    this.rBuf = new Uint8Array(total);
    this.gBuf = new Uint8Array(total);
    this.bBuf = new Uint8Array(total);
    this.glowBuf = new Float32Array(total);

    // Offscreen glow buffer at 1/3 resolution
    this.glowCanvas.width = Math.max(64, Math.round(this.width / 3));
    this.glowCanvas.height = Math.max(64, Math.round(this.height / 3));
  }

  clearGrid() {
    this.zBuf.fill(-1e9);
    this.charBuf.fill('');
    this.glowBuf.fill(0);
  }

  plotCell(col, row, z, ch, r, g, b, glow = 0) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    const idx = row * this.cols + col;
    if (z <= this.zBuf[idx]) return;
    this.zBuf[idx] = z;
    this.charBuf[idx] = ch;
    this.rBuf[idx] = clamp(r | 0, 0, 255);
    this.gBuf[idx] = clamp(g | 0, 0, 255);
    this.bBuf[idx] = clamp(b | 0, 0, 255);
    this.glowBuf[idx] = glow;
  }

  /**
   * Projects a flower point cloud into the ASCII grid.
   * anchorCol / anchorRow specify where local (0, 0, 0) sits on the grid.
   */
  projectPoints(points, { anchorCol, anchorRow, scale = 1, time = 0, drawProgress = 1, windPhase = 0, windAmp = 1 }) {
    const aspectY = this.cellW / this.cellH;
    const isAnimating = drawProgress < 0.999;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      if (pt.birth > drawProgress) continue;

      let age = 1;
      if (isAnimating) {
        age = clamp((drawProgress - pt.birth) / 0.085, 0, 1);
      }

      // Gentle breeze sway weighted by height/sway factor
      const swayOffset =
        Math.sin(time * 1.45 + windPhase + pt.y * 0.06) * pt.sway * windAmp +
        Math.sin(time * 2.6 + windPhase * 1.7 + pt.x * 0.08) * pt.sway * 0.25 * windAmp;

      const wx = (pt.x + swayOffset) * scale;
      const wy = pt.y * scale;
      const wz = pt.z * scale;

      const col = Math.round(anchorCol + wx);
      const row = Math.round(anchorRow - wy * aspectY);

      if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) continue;
      const idx = row * this.cols + col;
      if (wz <= this.zBuf[idx]) continue;

      let r = pt.r;
      let g = pt.g;
      let b = pt.b;
      let ch = pt.ch;
      let glow = pt.glow;

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (!ch) {
        const rampIdx = clamp(Math.floor(lum * (SHADE_RAMP.length - 1)) + 1, 1, SHADE_RAMP.length - 1);
        ch = SHADE_RAMP[rampIdx];
      }

      // Shimmer effect while drawing in gradually
      if (age < 1) {
        const flash = 1 - age;
        r = lerp(r, 255, flash * 0.82);
        g = lerp(g, 244, flash * 0.78);
        b = lerp(b, 200, flash * 0.65);
        glow = Math.max(glow, flash * 0.95);
        if (age < 0.65) {
          const sparkIdx = Math.floor((time * 18 + i * 0.37) % SPARK_CHARS.length);
          ch = SPARK_CHARS[sparkIdx];
        }
      }

      this.zBuf[idx] = wz;
      this.charBuf[idx] = ch;
      this.rBuf[idx] = clamp(r | 0, 0, 255);
      this.gBuf[idx] = clamp(g | 0, 0, 255);
      this.bBuf[idx] = clamp(b | 0, 0, 255);
      this.glowBuf[idx] = glow;
    }
  }

  /**
   * Flushes the Z-buffered ASCII grid to Canvas2D + offscreen bloom glow.
   */
  flush() {
    const ctx = this.ctx;
    const gCtx = this.glowCtx;
    const w = this.width;
    const h = this.height;
    const cw = this.cellW;
    const chH = this.cellH;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    gCtx.clearRect(0, 0, this.glowCanvas.width, this.glowCanvas.height);
    const gxScale = this.glowCanvas.width / w;
    const gyScale = this.glowCanvas.height / h;

    const fontSize = Math.max(8, Math.round(chH * 0.88));
    ctx.font = `${fontSize}px ${this.fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    const total = this.cols * this.rows;
    let lastColor = '';

    for (let idx = 0; idx < total; idx++) {
      const ch = this.charBuf[idx];
      if (!ch || ch === ' ') continue;

      const r = this.rBuf[idx];
      const g = this.gBuf[idx];
      const b = this.bBuf[idx];
      const col = idx % this.cols;
      const row = (idx / this.cols) | 0;
      const px = col * cw;
      const py = row * chH;

      const colorStr = `rgb(${r},${g},${b})`;
      if (colorStr !== lastColor) {
        ctx.fillStyle = colorStr;
        lastColor = colorStr;
      }
      ctx.fillText(ch, px, py);

      const gl = this.glowBuf[idx];
      if (gl > 0.2) {
        gCtx.fillStyle = `rgba(${r},${g},${b},${gl * 0.55})`;
        gCtx.fillRect(px * gxScale, py * gyScale, Math.max(2, cw * gxScale * 1.4), Math.max(2, chH * gyScale * 1.4));
      }
    }

    // Composite soft luminous botanical bloom
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.52;
    ctx.filter = 'blur(8px)';
    ctx.drawImage(this.glowCanvas, 0, 0, w, h);
    ctx.restore();
  }
}
