import {
  PointBuilder,
  buildBasisFromForward,
  hash2,
  mixRgb,
  rotateAroundAxis,
  vecAdd,
  vecNorm,
  vecScale,
} from './renderer.js';

/**
 * Helper to place a multi-petal flower head oriented along `axisDir` (pointing toward viewer/up).
 */
function buildLilyBloom(pb, center, axisDir, scale, palette, birthOffset = 0) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  const b0 = 0.36 + birthOffset;
  const b1 = Math.min(0.95, 0.84 + birthOffset);

  // 6 petals: 3 outer, 3 inner
  for (let i = 0; i < 6; i++) {
    const isInner = i % 2 === 1;
    const angle = (i / 6) * Math.PI * 2 + (isInner ? 0.04 : 0);
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));
    const petalDir = vecNorm(vecAdd(vecScale(radial, isInner ? 0.92 : 1.05), vecScale(f, isInner ? 0.56 : 0.42)));
    const origin = vecAdd(center, vecScale(radial, 0.7 * scale));

    pb.addPetal({
      origin,
      dir: petalDir,
      upHint: f,
      length: (isInner ? 11.5 : 12.6) * scale,
      width: (isInner ? 4.6 : 4.2) * scale,
      cup: 1.35 * scale,
      curl: -2.9 * scale,
      shapePower: 0.66,
      colBase: palette.throat,
      colMid: palette.mid,
      colTip: palette.tip,
      spots: true,
      midrib: true,
      birth0: b0 + (isInner ? 0.05 : 0),
      birth1: b1,
      sway: 0.62,
    });
  }

  // 6 curved stamens + glowing pollen anthers
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.25;
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));
    const sDir = vecNorm(vecAdd(vecScale(f, 0.9), vecScale(radial, 0.36)));
    pb.addStamen({
      origin: vecAdd(center, vecScale(f, 0.6 * scale)),
      dir: sDir,
      curl: vecAdd(vecScale(radial, 0.55), vecScale(f, 0.2)),
      length: 7.5 * scale,
      colFilament: [215, 232, 165],
      colAnther: palette.anther || [255, 198, 52],
      birth0: Math.min(0.92, b1 - 0.04),
      birth1: 0.99,
      sway: 0.72,
    });
  }
}

function buildLilyBud(pb, base, dir, scale, colBud, birth0 = 0.45) {
  const { f, r, u } = buildBasisFromForward(dir, [0, 1, 0]);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const rad = vecAdd(vecScale(r, Math.cos(ang)), vecScale(u, Math.sin(ang)));
    const pDir = vecNorm(vecAdd(vecScale(f, 1.0), vecScale(rad, 0.2)));
    pb.addPetal({
      origin: base,
      dir: pDir,
      upHint: f,
      length: 6.4 * scale,
      width: 2.2 * scale,
      cup: 0.9 * scale,
      curl: 0.8 * scale,
      shapePower: 0.65,
      colBase: [115, 168, 74],
      colMid: colBud,
      colTip: mixRgb(colBud, [255, 235, 200], 0.3),
      spots: false,
      midrib: false,
      birth0,
      birth1: Math.min(0.95, birth0 + 0.35),
      sway: 0.7,
    });
  }
}

/**
 * 1. LILY BOUQUET (Лилии) - Homage to the reference screenshot.
 */
function generateLily(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.62 : 1.38);

  const palettes = {
    crimson: { throat: [185, 240, 120], mid: [218, 28, 56], tip: [255, 92, 118], anther: [255, 210, 60] },
    magenta: { throat: [235, 230, 145], mid: [235, 58, 162], tip: [255, 170, 224], anther: [255, 185, 45] },
    gold: { throat: [170, 215, 90], mid: [242, 168, 42], tip: [255, 228, 120], anther: [235, 110, 35] },
    ivory: { throat: [195, 226, 125], mid: [238, 228, 205], tip: [255, 250, 240], anther: [255, 175, 55] },
    coral: { throat: [200, 220, 115], mid: [244, 118, 86], tip: [255, 198, 165], anther: [255, 215, 70] },
  };

  const blooms = isGarden
    ? [
        { p: [-8, 30, 4], ctrl: [-4, 14, 2], dir: [-0.35, 0.25, 0.92], sc: 0.78, pal: palettes.magenta, bo: 0.02 },
        { p: [2, 38, -2], ctrl: [1, 18, -1], dir: [0.05, 0.38, 0.92], sc: 0.84, pal: palettes.crimson, bo: 0.05 },
        { p: [9, 27, 5], ctrl: [5, 13, 2], dir: [0.38, 0.22, 0.9], sc: 0.76, pal: palettes.ivory, bo: 0.08 },
      ]
    : [
        { p: [1, 43, -2], ctrl: [0, 21, -1], dir: [0.02, 0.34, 0.94], sc: 1.02, pal: palettes.crimson, bo: 0.02 },
        { p: [-11, 31, 4], ctrl: [-6, 15, 2], dir: [-0.36, 0.24, 0.9], sc: 0.98, pal: palettes.magenta, bo: 0.05 },
        { p: [11, 29, 5], ctrl: [6, 14, 2], dir: [0.34, 0.22, 0.91], sc: 0.95, pal: palettes.ivory, bo: 0.07 },
        { p: [-1, 19, 8], ctrl: [0, 10, 4], dir: [0.04, 0.16, 0.98], sc: 0.92, pal: palettes.coral, bo: 0.1 },
        { p: [-13, 41, -4], ctrl: [-7, 20, -2], dir: [-0.28, 0.42, 0.86], sc: 0.76, pal: palettes.gold, bo: 0.12 },
      ];

  for (const bl of blooms) {
    pb.addStem([0, 0, 0], bl.ctrl, bl.p, 0.65, 0.36, [34, 132, 48], [88, 208, 86], 0.0, 0.32, 0.05, 0.48);
    buildLilyBloom(pb, bl.p, bl.dir, bl.sc, bl.pal, bl.bo);
  }

  // Unopened buds at top
  const buds = isGarden
    ? [{ p: [-4, 43, -4], ctrl: [-2, 22, -2], dir: [-0.15, 0.95, 0.25], col: [215, 195, 78] }]
    : [
        { p: [-5, 53, -5], ctrl: [-3, 27, -3], dir: [-0.15, 0.95, 0.26], col: [232, 185, 72] },
        { p: [7, 50, -4], ctrl: [4, 25, -2], dir: [0.22, 0.94, 0.24], col: [228, 72, 112] },
        { p: [15, 39, -3], ctrl: [8, 19, -1], dir: [0.42, 0.82, 0.35], col: [210, 205, 105] },
      ];

  for (const bd of buds) {
    pb.addStem([0, 0, 0], bd.ctrl, bd.p, 0.48, 0.28, [26, 98, 38], [72, 165, 68], 0.0, 0.35, 0.05, 0.62);
    buildLilyBud(pb, bd.p, bd.dir, isGarden ? 0.75 : 0.95, bd.col, 0.38);
  }

  // Lush lance-shaped lily leaves around the stems
  const leafCount = isGarden ? 7 : 13;
  for (let i = 0; i < leafCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const h = 4 + (i / leafCount) * 20;
    const ang = side * (0.45 + (i % 4) * 0.24);
    const zOff = ((i % 3) - 1) * 0.35;
    pb.addLeaf({
      origin: [side * 0.6, h, zOff * 1.4],
      dir: [Math.sin(ang), 0.62 + (i % 3) * 0.14, zOff],
      length: (isGarden ? 12 : 16) + (i % 3) * 2.5,
      width: isGarden ? 2.6 : 3.2,
      arch: -4.2,
      cup: 0.45,
      colBase: [30, 124, 46],
      colTip: [112, 224, 96],
      birth0: 0.14 + (i / leafCount) * 0.18,
      birth1: 0.45,
    });
  }

  return pb.points;
}

/**
 * 2. PLUMERIA / FRANGIPANI (Плюмерия)
 */
function buildPlumeriaFlower(pb, center, axisDir, scale, variantColor, birthOffset = 0) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  const b0 = 0.4 + birthOffset;
  const b1 = Math.min(0.95, 0.88 + birthOffset);

  const pal =
    variantColor === 'pink'
      ? { base: [255, 220, 62], mid: [255, 168, 194], tip: [250, 78, 134] }
      : { base: [255, 218, 52], mid: [255, 250, 232], tip: [255, 192, 208] };

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.2;
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));
    const pDir = vecNorm(vecAdd(vecScale(radial, 0.96), vecScale(f, 0.28)));
    pb.addPetal({
      origin: vecAdd(center, vecScale(radial, 0.45 * scale)),
      dir: pDir,
      upHint: f,
      length: 11.4 * scale,
      width: 6.4 * scale,
      cup: 0.95 * scale,
      curl: -0.9 * scale,
      twist: 0.46,
      shapePower: 0.45, // Rounded spoon petal
      colBase: pal.base,
      colMid: pal.mid,
      colTip: pal.tip,
      midrib: false,
      birth0: b0 + i * 0.02,
      birth1: b1,
      sway: 0.56,
    });
  }

  // Warm golden eye glow
  pb.push(center[0] + f[0] * 0.5, center[1] + f[1] * 0.5, center[2] + f[2] * 0.5, 255, 218, 60, b1, 0.56, '@', 0.9);
}

function generatePlumeria(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.62 : 1.38);

  // Sculptural forked tropical branches
  pb.addStem([0, 0, 0], [-1, 12, 0], [-2, 23, 1], 1.15, 0.8, [72, 108, 56], [104, 152, 74], 0, 0.26, 0.04, 0.3);
  pb.addStem([-2, 21, 1], [-8, 28, 2], [-11, 34, 3], 0.72, 0.52, [88, 128, 66], [116, 168, 82], 0.14, 0.34, 0.25, 0.45);
  pb.addStem([-2, 21, 1], [6, 27, 1], [10, 32, 3], 0.72, 0.52, [88, 128, 66], [116, 168, 82], 0.14, 0.34, 0.25, 0.45);

  // Broad tropical paddle leaves radiating near branch tips
  const leafOrigins = isGarden
    ? [
        { o: [-10, 33, 2], d: [-0.9, 0.25, 0.2] },
        { o: [-9, 32, 1], d: [-0.55, 0.75, -0.2] },
        { o: [9, 31, 2], d: [0.85, 0.35, 0.2] },
        { o: [9, 31, 1], d: [0.5, 0.78, -0.2] },
      ]
    : [
        { o: [-11, 33, 2], d: [-0.92, 0.18, 0.25] },
        { o: [-10, 34, 1], d: [-0.65, 0.72, -0.25] },
        { o: [-9, 32, 0], d: [-0.3, 0.85, -0.4] },
        { o: [10, 31, 2], d: [0.9, 0.22, 0.2] },
        { o: [9, 32, 1], d: [0.55, 0.74, -0.25] },
        { o: [8, 30, 0], d: [0.25, -0.2, 0.8] },
        { o: [-2, 24, 0], d: [-0.75, -0.1, -0.5] },
        { o: [0, 23, 0], d: [0.78, -0.05, -0.45] },
      ];

  for (let i = 0; i < leafOrigins.length; i++) {
    pb.addLeaf({
      origin: leafOrigins[i].o,
      dir: leafOrigins[i].d,
      length: isGarden ? 13 : 16.5,
      width: isGarden ? 4.4 : 5.5,
      arch: -2.4,
      cup: 0.75,
      taperPower: 0.44,
      colBase: [32, 126, 52],
      colTip: [96, 206, 94],
      birth0: 0.18 + i * 0.02,
      birth1: 0.48,
    });
  }

  if (isGarden) {
    buildPlumeriaFlower(pb, [-11, 35, 5], [-0.18, 0.28, 0.94], 0.82, 'cream', 0.02);
    buildPlumeriaFlower(pb, [10, 33, 5], [0.22, 0.26, 0.94], 0.78, 'pink', 0.06);
  } else {
    buildPlumeriaFlower(pb, [-11, 36, 5], [-0.22, 0.3, 0.92], 1.05, 'cream', 0.02);
    buildPlumeriaFlower(pb, [10, 33, 5.5], [0.25, 0.24, 0.93], 0.98, 'pink', 0.05);
    buildPlumeriaFlower(pb, [-1, 26, 7], [0.02, 0.18, 0.98], 0.92, 'cream', 0.08);
    buildLilyBud(pb, [-1, 41, 2], [0.05, 0.92, 0.35], 0.72, [255, 224, 165], 0.42);
  }

  return pb.points;
}

/**
 * 3. PEONIES (Пионы)
 */
function buildPeonyBloom(pb, center, axisDir, scale, palette, birthOffset = 0, isGarden = false) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  const totalPetals = isGarden ? 20 : 34;
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < totalPetals; i++) {
    const frac = i / totalPetals;
    const angle = i * golden;
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));

    // Inner petals stand upright in a tight cup; outer petals flare open gracefully
    const flare = 0.22 + frac * 0.95;
    const pDir = vecNorm(vecAdd(vecScale(radial, flare), vecScale(f, 1.05 - frac * 0.68)));
    const origin = vecAdd(center, vecAdd(vecScale(radial, (0.3 + frac * 2.2) * scale), vecScale(f, (0.6 - frac * 1.4) * scale)));

    const colBase = mixRgb(palette.core, palette.mid, frac);
    const colMid = mixRgb(palette.mid, palette.outer, frac);
    const colTip = mixRgb(palette.outer, [255, 246, 248], frac * 0.65);

    pb.addPetal({
      origin,
      dir: pDir,
      upHint: f,
      length: (5.2 + frac * 6.5) * scale,
      width: (4.2 + frac * 4.0) * scale,
      cup: (1.5 - frac * 0.5) * scale,
      curl: (-0.5 - frac * 1.3) * scale,
      ruffleAmp: (0.45 + frac * 0.55) * scale,
      ruffleFreq: 4 + (i % 3),
      shapePower: 0.52,
      colBase,
      colMid,
      colTip,
      midrib: false,
      birth0: 0.35 + birthOffset + frac * 0.22,
      birth1: Math.min(0.96, 0.72 + birthOffset + frac * 0.22),
      sway: 0.58,
    });
  }

  // Tiny golden stamens peeking at the very center
  for (let s = 0; s < 6; s++) {
    const ang = (s / 6) * Math.PI * 2;
    const rad = vecAdd(vecScale(r, Math.cos(ang)), vecScale(u, Math.sin(ang)));
    pb.addStamen({
      origin: vecAdd(center, vecScale(f, 0.9 * scale)),
      dir: vecNorm(vecAdd(vecScale(f, 0.95), vecScale(rad, 0.25))),
      curl: vecScale(rad, 0.2),
      length: 2.6 * scale,
      colFilament: [255, 218, 95],
      colAnther: [255, 236, 120],
      birth0: 0.78,
      birth1: 0.96,
      sway: 0.6,
    });
  }
}

function generatePeony(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.58 : 1.28);

  const palPink = { core: [232, 38, 108], mid: [255, 134, 178], outer: [255, 218, 232] };
  const palBlush = { core: [242, 92, 134], mid: [255, 184, 208], outer: [255, 242, 246] };

  pb.addStem([0, 0, 0], [-2, 15, 1], [-4, 33, 2], 0.68, 0.42, [34, 128, 48], [86, 192, 82], 0, 0.3, 0.05, 0.45);
  buildPeonyBloom(pb, [-4, 35, 4], [-0.15, 0.42, 0.9], isGarden ? 0.85 : 1.08, palPink, 0.0, isGarden);

  if (!isGarden) {
    pb.addStem([0, 0, 0], [5, 13, 1], [10, 26, 4], 0.6, 0.38, [34, 128, 48], [86, 192, 82], 0.03, 0.32, 0.05, 0.48);
    buildPeonyBloom(pb, [10, 27, 6], [0.26, 0.32, 0.91], 0.94, palBlush, 0.06, false);

    // Round peony bud
    pb.addStem([0, 0, 0], [8, 22, -2], [11, 41, -3], 0.45, 0.3, [28, 96, 42], [75, 160, 72], 0.05, 0.34, 0.05, 0.6);
    pb.addPomPom([11, 42, -2], 3.1, [225, 76, 118], [255, 192, 210], 0.44, 0.85, 0.62);
  }

  // Compound leaves
  const leaves = isGarden ? 6 : 11;
  for (let i = 0; i < leaves; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const h = 7 + (i / leaves) * 18;
    const ang = side * (0.65 + (i % 3) * 0.28);
    pb.addLeaf({
      origin: [side * 0.8, h, (i % 3) - 1],
      dir: [Math.sin(ang), 0.35 + (i % 2) * 0.25, ((i % 3) - 1) * 0.4],
      length: isGarden ? 10.5 : 13.5,
      width: isGarden ? 4.0 : 5.0,
      arch: -2.8,
      cup: 0.4,
      taperPower: 0.55,
      colBase: [22, 86, 38],
      colTip: [78, 158, 72],
      birth0: 0.16 + i * 0.02,
      birth1: 0.46,
    });
  }

  return pb.points;
}

/**
 * 4. MIMOSA (Мимоза)
 */
function generateMimosa(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.65 : 1.32);

  // Arching branches
  const branches = isGarden
    ? [
        { p0: [0, 0, 0], p1: [-3, 18, 1], p2: [-10, 37, 2] },
        { p0: [0, 0, 0], p1: [4, 20, 0], p2: [10, 39, 1] },
      ]
    : [
        { p0: [0, 0, 0], p1: [-4, 22, 1], p2: [-15, 45, 2] },
        { p0: [0, 0, 0], p1: [2, 26, -1], p2: [4, 52, 0] },
        { p0: [0, 0, 0], p1: [6, 19, 2], p2: [16, 40, 3] },
      ];

  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    pb.addStem(br.p0, br.p1, br.p2, 0.58, 0.25, [48, 92, 46], [88, 138, 66], 0.0, 0.3, 0.05, 0.65);

    // Feathery bipinnate fern-like leaves along lower/mid branch
    const frondCount = isGarden ? 4 : 7;
    for (let fIdx = 0; fIdx < frondCount; fIdx++) {
      const t = 0.22 + (fIdx / frondCount) * 0.52;
      const it = 1 - t;
      const ox = it * it * br.p0[0] + 2 * it * t * br.p1[0] + t * t * br.p2[0];
      const oy = it * it * br.p0[1] + 2 * it * t * br.p1[1] + t * t * br.p2[1];
      const oz = it * it * br.p0[2] + 2 * it * t * br.p1[2] + t * t * br.p2[2];
      const side = (fIdx + b) % 2 === 0 ? 1 : -1;
      const frondDir = vecNorm([side * 0.9, 0.35, ((fIdx % 3) - 1) * 0.35]);
      const frondLen = isGarden ? 9 : 13;

      // Draw tiny feathery leaflets along the frond spine
      const pairs = isGarden ? 7 : 11;
      for (let p = 1; p <= pairs; p++) {
        const ptT = p / pairs;
        const sx = ox + frondDir[0] * frondLen * ptT;
        const sy = oy + frondDir[1] * frondLen * ptT - ptT * ptT * 2.2;
        const sz = oz + frondDir[2] * frondLen * ptT;
        pb.push(sx, sy, sz, 78, 136, 78, 0.18 + ptT * 0.22, 0.45 * ptT + 0.15, '-', 0.1);
        for (const sgn of [-1, 1]) {
          for (let k = 1; k <= 3; k++) {
            const lw = (1 - Math.abs(ptT - 0.45)) * 1.15 * k;
            pb.push(
              sx + sgn * lw * 0.6,
              sy + lw * 0.35,
              sz + sgn * 0.3,
              92,
              158,
              96,
              0.2 + ptT * 0.24,
              0.45,
              sgn > 0 ? '/' : '\\',
              0.12
            );
          }
        }
      }
    }

    // Clusters of fluffy golden-yellow mimosa pom-poms along upper half
    const puffs = isGarden ? 8 : 13;
    for (let m = 0; m < puffs; m++) {
      const t = 0.42 + (m / puffs) * 0.58;
      const it = 1 - t;
      const cx = it * it * br.p0[0] + 2 * it * t * br.p1[0] + t * t * br.p2[0];
      const cy = it * it * br.p0[1] + 2 * it * t * br.p1[1] + t * t * br.p2[1];
      const cz = it * it * br.p0[2] + 2 * it * t * br.p1[2] + t * t * br.p2[2];

      const jx = (hash2(b * 17 + m, 1) - 0.5) * (isGarden ? 7.5 : 10.5);
      const jy = (hash2(b * 17 + m, 2) - 0.4) * (isGarden ? 6.5 : 9.0);
      const jz = (hash2(b * 17 + m, 3) - 0.5) * 6.0;
      const rad = (isGarden ? 1.85 : 2.25) + hash2(m, b) * 0.8;

      // Tiny twig to puff
      pb.addStem([cx, cy, cz], [cx + jx * 0.5, cy + jy * 0.5, cz + jz * 0.5], [cx + jx, cy + jy, cz + jz], 0.15, 0.1, [85, 132, 65], [120, 165, 72], 0.32, 0.46, 0.4, 0.65);
      pb.addPomPom(
        [cx + jx, cy + jy, cz + jz],
        rad,
        [242, 165, 18],
        [255, 240, 88],
        0.44 + (m / puffs) * 0.25,
        0.96,
        0.7
      );
    }
  }

  return pb.points;
}

/**
 * 5. SAKURA / CHERRY BLOSSOM (Сакура)
 */
function buildSakuraBlossom(pb, center, axisDir, scale, birth0 = 0.45) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));
    const pDir = vecNorm(vecAdd(vecScale(radial, 0.94), vecScale(f, 0.34)));
    pb.addPetal({
      origin: vecAdd(center, vecScale(radial, 0.25 * scale)),
      dir: pDir,
      upHint: f,
      length: 4.8 * scale,
      width: 3.6 * scale,
      cup: 0.45 * scale,
      curl: -0.35 * scale,
      notch: 0.26,
      shapePower: 0.52,
      colBase: [220, 58, 110],
      colMid: [255, 178, 204],
      colTip: [255, 238, 244],
      midrib: false,
      birth0: birth0 + i * 0.015,
      birth1: Math.min(0.95, birth0 + 0.32),
      sway: 0.65,
    });
  }
  // Tiny crimson stamens
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + 0.3;
    const rad = vecAdd(vecScale(r, Math.cos(a)), vecScale(u, Math.sin(a)));
    pb.addStamen({
      origin: vecAdd(center, vecScale(f, 0.35 * scale)),
      dir: vecNorm(vecAdd(vecScale(f, 0.9), vecScale(rad, 0.42))),
      curl: [0, 0, 0],
      length: 2.1 * scale,
      colFilament: [245, 130, 165],
      colAnther: [255, 224, 120],
      birth0: Math.min(0.92, birth0 + 0.25),
      birth1: 0.98,
      sway: 0.68,
    });
  }
}

function generateSakura(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.62 : 1.32);

  // Dark plum/mahogany crooked branches
  pb.addStem([0, 0, 0], [-6, 18, 1], [-12, 34, 2], 1.15, 0.45, [76, 44, 48], [108, 66, 70], 0, 0.3, 0.04, 0.32);
  pb.addStem([-4, 16, 1], [4, 26, 2], [14, 38, 3], 0.72, 0.32, [84, 50, 54], [116, 72, 76], 0.12, 0.36, 0.14, 0.46);
  if (!isGarden) {
    pb.addStem([-8, 26, 2], [-1, 37, 1], [5, 48, 0], 0.55, 0.24, [88, 54, 58], [118, 76, 78], 0.18, 0.38, 0.2, 0.54);
  }

  const blossoms = isGarden
    ? [
        { c: [-12, 34, 4], d: [-0.2, 0.2, 0.96], sc: 0.95 },
        { c: [-7, 29, 4], d: [-0.3, 0.1, 0.95], sc: 0.88 },
        { c: [3, 27, 4], d: [0.1, 0.25, 0.96], sc: 0.92 },
        { c: [11, 35, 4], d: [0.25, 0.2, 0.94], sc: 0.96 },
        { c: [14, 39, 4], d: [0.3, 0.3, 0.9], sc: 0.82 },
        { c: [-2, 36, 3], d: [0.0, 0.35, 0.94], sc: 0.9 },
      ]
    : [
        { c: [-13, 35, 4], d: [-0.28, 0.18, 0.94], sc: 1.1 },
        { c: [-9, 31, 5], d: [-0.15, 0.25, 0.95], sc: 1.02 },
        { c: [-16, 38, 2], d: [-0.42, 0.28, 0.86], sc: 0.85 },
        { c: [-4, 24, 4], d: [-0.1, 0.15, 0.98], sc: 0.95 },
        { c: [2, 28, 5], d: [0.12, 0.22, 0.96], sc: 1.08 },
        { c: [8, 33, 5], d: [0.22, 0.18, 0.96], sc: 1.12 },
        { c: [14, 38, 4], d: [0.35, 0.26, 0.9], sc: 1.0 },
        { c: [17, 41, 3], d: [0.42, 0.34, 0.84], sc: 0.84 },
        { c: [-1, 39, 3], d: [-0.08, 0.35, 0.93], sc: 1.05 },
        { c: [4, 45, 2], d: [0.15, 0.38, 0.91], sc: 0.98 },
        { c: [6, 50, 1], d: [0.2, 0.45, 0.87], sc: 0.86 },
        { c: [-5, 43, 2], d: [-0.2, 0.4, 0.89], sc: 0.9 },
      ];

  blossoms.forEach((b, idx) => {
    buildSakuraBlossom(pb, b.c, b.d, b.sc, 0.38 + (idx / blossoms.length) * 0.28);
  });

  return pb.points;
}

/**
 * 6. FORGET-ME-NOTS (Незабудки)
 */
function buildForgetMeNotFloret(pb, center, axisDir, scale, birth0 = 0.45) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const radial = vecAdd(vecScale(r, Math.cos(angle)), vecScale(u, Math.sin(angle)));
    const pDir = vecNorm(vecAdd(vecScale(radial, 0.96), vecScale(f, 0.26)));
    pb.addPetal({
      origin: vecAdd(center, vecScale(radial, 0.18 * scale)),
      dir: pDir,
      upHint: f,
      length: 3.1 * scale,
      width: 2.6 * scale,
      cup: 0.25 * scale,
      curl: -0.2 * scale,
      shapePower: 0.48,
      colBase: [240, 248, 255],
      colMid: [78, 172, 255],
      colTip: [128, 206, 255],
      midrib: false,
      birth0,
      birth1: Math.min(0.95, birth0 + 0.3),
      sway: 0.65,
    });
  }
  // Sunny yellow eye
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const off = vecAdd(vecScale(r, Math.cos(a) * 0.35), vecScale(u, Math.sin(a) * 0.35));
    pb.push(
      center[0] + off[0] + f[0] * 0.4,
      center[1] + off[1] + f[1] * 0.4,
      center[2] + off[2] + f[2] * 0.4,
      255,
      222,
      58,
      Math.min(0.98, birth0 + 0.32),
      0.65,
      '*',
      0.9
    );
  }
}

function generateForgetMeNot(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.65 : 1.32);

  const sprays = isGarden
    ? [
        { p1: [-4, 15, 1], p2: [-8, 30, 2] },
        { p1: [0, 17, 0], p2: [1, 36, 1] },
        { p1: [4, 14, 1], p2: [9, 28, 2] },
      ]
    : [
        { p1: [-6, 17, 1], p2: [-14, 34, 3] },
        { p1: [-3, 21, 0], p2: [-5, 43, 1] },
        { p1: [2, 22, -1], p2: [4, 46, 0] },
        { p1: [6, 16, 1], p2: [14, 35, 2] },
        { p1: [0, 14, 2], p2: [1, 28, 5] },
      ];

  sprays.forEach((sp, sIdx) => {
    pb.addStem([0, 0, 0], sp.p1, sp.p2, 0.36, 0.18, [32, 102, 46], [76, 166, 76], 0, 0.32, 0.05, 0.56);
    const florets = isGarden ? 3 : 4;
    for (let f = 0; f < florets; f++) {
      const t = 0.62 + (f / florets) * 0.38;
      const it = 1 - t;
      const cx = 2 * it * t * sp.p1[0] + t * t * sp.p2[0] + (hash2(sIdx, f) - 0.5) * 4.2;
      const cy = 2 * it * t * sp.p1[1] + t * t * sp.p2[1] + (hash2(f, sIdx) - 0.3) * 3.5;
      const cz = 2 * it * t * sp.p1[2] + t * t * sp.p2[2] + 1.5;
      buildForgetMeNotFloret(pb, [cx, cy, cz], [cx * 0.015, 0.25, 0.96], isGarden ? 0.85 : 1.08, 0.4 + sIdx * 0.06 + f * 0.04);
    }
  });

  // Soft green oval leaves near base
  const leaves = isGarden ? 6 : 10;
  for (let i = 0; i < leaves; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    pb.addLeaf({
      origin: [side * 0.5, 3 + i * 1.4, ((i % 3) - 1) * 0.8],
      dir: [side * (0.7 + (i % 3) * 0.15), 0.5, ((i % 3) - 1) * 0.35],
      length: isGarden ? 9 : 12,
      width: 3.4,
      arch: -2.4,
      taperPower: 0.55,
      colBase: [26, 94, 42],
      colTip: [84, 174, 82],
      birth0: 0.14 + i * 0.02,
      birth1: 0.44,
    });
  }

  return pb.points;
}

/**
 * 7. LAVENDER (Лаванда)
 */
function generateLavender(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.65 : 1.32);

  // Silvery-sage basal tuft
  const tuft = isGarden ? 8 : 14;
  for (let i = 0; i < tuft; i++) {
    const frac = i / (tuft - 1) - 0.5;
    pb.addLeaf({
      origin: [frac * 3.5, 0.5, ((i % 3) - 1) * 0.6],
      dir: [frac * 1.35, 0.85, ((i % 3) - 1) * 0.35],
      length: isGarden ? 9.5 : 13,
      width: 1.35,
      arch: -1.6,
      colBase: [78, 134, 98],
      colTip: [152, 208, 168],
      birth0: 0.1 + (i / tuft) * 0.15,
      birth1: 0.38,
    });
  }

  const stems = isGarden ? 5 : 9;
  for (let s = 0; s < stems; s++) {
    const uS = s / (stems - 1) - 0.5;
    const spread = uS * (isGarden ? 16 : 28);
    const heightVar = (hash2(s, 91) - 0.5) * 6;
    const topY = (isGarden ? 28 : 42) + Math.cos(uS * 2.5) * 11 + heightVar;
    const zOff = Math.sin(s * 2.1) * 3.2;
    const p0 = [spread * 0.1, 0, 0];
    const p1 = [spread * 0.52, topY * 0.54, zOff * 0.5];
    const p2 = [spread, topY, zOff];

    pb.addStem(p0, p1, p2, 0.28, 0.16, [82, 138, 102], [128, 176, 138], 0, 0.35, 0.05, 0.62);

    // Tapered slender lavender flower spikes
    const tiers = isGarden ? 11 : 16;
    for (let w = 0; w < tiers; w++) {
      const fracW = w / (tiers - 1);
      const t = 0.58 + fracW * 0.42;
      const it = 1 - t;
      const cx = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0];
      const cy = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
      const cz = it * it * p0[2] + 2 * it * t * p1[2] + t * t * p2[2];

      const spireProfile = Math.sin(Math.PI * Math.pow(fracW, 0.65));
      const tierRad = (0.35 + spireProfile * 1.15) * (isGarden ? 0.85 : 1.05);
      const floretsInWhorl = 5;
      for (let f = 0; f < floretsInWhorl; f++) {
        const ang = (f / floretsInWhorl) * Math.PI * 2 + w * 0.9;
        const fx = cx + Math.cos(ang) * tierRad;
        const fz = cz + Math.sin(ang) * tierRad;
        const fy = cy + (hash2(w, f) - 0.5) * 0.55;

        const baseCol = f % 2 === 0 ? [136, 72, 224] : [188, 132, 255];
        const tipCol = [235, 198, 255];
        const col = mixRgb(baseCol, tipCol, fracW * 0.7);

        pb.push(fx, fy, fz, col[0], col[1], col[2], 0.38 + fracW * 0.54, 0.62 + fracW * 0.15, f % 2 === 0 ? '*' : '#', 0.65);
        pb.push(fx, fy + 0.32, fz + 0.25, tipCol[0], tipCol[1], tipCol[2], 0.42 + fracW * 0.54, 0.65, ':', 0.72);
      }
    }
  }

  return pb.points;
}

/**
 * 8. SACRED LOTUS (Лотос)
 */
function generateLotus(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.62 : 1.28);

  // Shimmering ASCII water ripples at y = 0
  const maxRipple = isGarden ? 14 : 22;
  for (let r = 4; r <= maxRipple; r += isGarden ? 2.5 : 2.1) {
    const pts = Math.floor(r * 3.8);
    for (let i = 0; i < pts; i++) {
      const ang = (i / pts) * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r * 0.42;
      const wave = Math.sin(r * 0.8 + ang * 2);
      if (wave > -0.2) {
        pb.push(x, 0.4, z - 2, 54, 152, 198, 0.05 + (r / maxRipple) * 0.18, 0.04, wave > 0.35 ? '~' : '-', 0.25);
      }
    }
  }

  // Broad emerald lily pad
  const padRadius = isGarden ? 9.5 : 13.5;
  const padStep = isGarden ? 1.0 : 0.75;
  for (let rr = 0.8; rr <= padRadius; rr += padStep) {
    const cnt = Math.max(8, Math.floor(rr * 4.5));
    for (let i = 0; i < cnt; i++) {
      const ang = (i / cnt) * Math.PI * 2;
      // Classic lily-pad V-notch
      if (ang > 0.2 && ang < 0.65) continue;
      const x = Math.cos(ang) * rr - 1.5;
      const z = Math.sin(ang) * rr * 0.46;
      const col = mixRgb([18, 92, 54], [62, 168, 98], rr / padRadius);
      pb.push(x, 1.4, z, col[0], col[1], col[2], 0.12 + (rr / padRadius) * 0.2, 0.06, rr > padRadius - 1.2 ? '=' : '~', 0.18);
    }
  }

  // Stem rising from water
  pb.addStem([0, 1.2, 0], [0, 11, 1], [0, 21, 2], 0.62, 0.45, [30, 108, 62], [68, 158, 86], 0.1, 0.35, 0.04, 0.38);

  // Lotus chalice: 3 concentric tiers of sculpted pointed petals
  const center = [0, 21.5, 2.5];
  const axis = [0, 0.55, 0.84];
  const { f, r, u } = buildBasisFromForward(axis, [0, 1, 0]);
  const sc = isGarden ? 0.78 : 1.02;

  const tiers = [
    { count: 8, flare: 1.1, len: 11.2, w: 4.8, b0: 0.38 },
    { count: 7, flare: 0.75, len: 10.0, w: 4.4, b0: 0.48 },
    { count: 6, flare: 0.44, len: 8.4, w: 3.8, b0: 0.58 },
  ];

  tiers.forEach((tier, tIdx) => {
    for (let i = 0; i < tier.count; i++) {
      const ang = (i / tier.count) * Math.PI * 2 + tIdx * 0.42;
      const radial = vecAdd(vecScale(r, Math.cos(ang)), vecScale(u, Math.sin(ang)));
      const pDir = vecNorm(vecAdd(vecScale(radial, tier.flare), vecScale(f, 1.0 - tIdx * 0.15)));
      pb.addPetal({
        origin: vecAdd(center, vecScale(radial, (1.4 - tIdx * 0.35) * sc)),
        dir: pDir,
        upHint: f,
        length: tier.len * sc,
        width: tier.w * sc,
        cup: 1.75 * sc,
        curl: 0.85 * sc,
        shapePower: 0.68,
        colBase: [255, 244, 246],
        colMid: [255, 184, 210],
        colTip: [242, 92, 148],
        midrib: true,
        birth0: tier.b0,
        birth1: Math.min(0.95, tier.b0 + 0.34),
        sway: 0.48,
      });
    }
  });

  // Golden seed pod & halo of stamens
  pb.addPomPom(vecAdd(center, vecScale(f, 2.0 * sc)), 1.9 * sc, [235, 178, 36], [255, 232, 96], 0.72, 0.96, 0.5);

  return pb.points;
}

/**
 * 9. GARDEN ROSES (Садовые розы)
 */
function buildRoseBloom(pb, center, axisDir, scale, palette, birthOffset = 0, isGarden = false) {
  const { f, r, u } = buildBasisFromForward(axisDir, [0, 1, 0]);
  const total = isGarden ? 16 : 26;
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < total; i++) {
    const frac = i / total;
    const ang = i * golden * 1.15;
    const radial = vecAdd(vecScale(r, Math.cos(ang)), vecScale(u, Math.sin(ang)));

    // Tight high-walled spiral inside, reflexed curled outer petals
    const flare = 0.18 + frac * 0.92;
    const pDir = vecNorm(vecAdd(vecScale(radial, flare), vecScale(f, 1.15 - frac * 0.65)));
    const origin = vecAdd(center, vecScale(radial, (0.25 + frac * 1.9) * scale));

    pb.addPetal({
      origin,
      dir: pDir,
      upHint: f,
      length: (4.4 + frac * 5.6) * scale,
      width: (3.8 + frac * 4.4) * scale,
      cup: (2.0 - frac * 0.4) * scale,
      curl: (-0.3 - frac * 2.2) * scale, // Signature rose edge curl!
      twist: 0.25,
      shapePower: 0.5,
      colBase: palette.deep,
      colMid: palette.mid,
      colTip: palette.edge,
      midrib: false,
      birth0: 0.36 + birthOffset + frac * 0.24,
      birth1: Math.min(0.96, 0.7 + birthOffset + frac * 0.24),
      sway: 0.55,
    });
  }
}

function generateRose(variant = 'studio') {
  const isGarden = variant === 'garden';
  const pb = new PointBuilder(isGarden ? 0.62 : 1.28);

  const palVelvet = { deep: [148, 10, 34], mid: [232, 28, 66], edge: [255, 132, 160] };
  const palPeach = { deep: [204, 52, 68], mid: [252, 134, 130], edge: [255, 214, 196] };

  pb.addStem([0, 0, 0], [-2, 16, 1], [-3, 35, 3], 0.62, 0.4, [32, 118, 46], [76, 178, 74], 0, 0.3, 0.05, 0.45);
  buildRoseBloom(pb, [-3, 36, 5], [-0.14, 0.38, 0.91], isGarden ? 0.94 : 1.12, palVelvet, 0.0, isGarden);

  if (!isGarden) {
    pb.addStem([0, 0, 0], [5, 14, 0], [10, 27, 4], 0.55, 0.36, [24, 88, 36], [56, 138, 56], 0.03, 0.32, 0.05, 0.48);
    buildRoseBloom(pb, [10, 28, 6], [0.24, 0.3, 0.92], 0.92, palPeach, 0.06, false);

    // Rose bud
    pb.addStem([0, 0, 0], [6, 22, -2], [9, 43, -2], 0.44, 0.28, [24, 88, 36], [62, 148, 62], 0.05, 0.35, 0.05, 0.62);
    buildLilyBud(pb, [9, 44, -1], [0.16, 0.92, 0.35], 0.78, [214, 32, 64], 0.44);
  }

  // Serrated-style dark rose leaves
  const leaves = isGarden ? 6 : 10;
  for (let i = 0; i < leaves; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const h = 8 + (i / leaves) * 18;
    pb.addLeaf({
      origin: [side * 0.7, h, (i % 3) - 1],
      dir: [side * (0.72 + (i % 2) * 0.22), 0.35, ((i % 3) - 1) * 0.35],
      length: isGarden ? 9.5 : 12.5,
      width: isGarden ? 3.8 : 4.6,
      arch: -2.4,
      cup: 0.45,
      taperPower: 0.6,
      colBase: [18, 76, 32],
      colTip: [68, 146, 62],
      birth0: 0.16 + i * 0.02,
      birth1: 0.45,
    });
  }

  return pb.points;
}

const GENERATORS = {
  lily: generateLily,
  plumeria: generatePlumeria,
  peony: generatePeony,
  mimosa: generateMimosa,
  sakura: generateSakura,
  forgetmenot: generateForgetMeNot,
  lavender: generateLavender,
  lotus: generateLotus,
  rose: generateRose,
};

const CACHE = new Map();

/**
 * Returns cached 3D ASCII point cloud for a given flower ID and variant ('studio' | 'garden').
 */
export function getFlowerGeometry(id, variant = 'studio') {
  const key = `${id}:${variant}`;
  if (!CACHE.has(key)) {
    const gen = GENERATORS[id] || generateLily;
    CACHE.set(key, gen(variant));
  }
  return CACHE.get(key);
}
