import type { ResolvedTheme, StagePhase } from '../types/ember';
import {
  drawContinuousSmokeRibbon,
  drawDryBrushStroke,
  drawInkTick,
  drawOrganicPebble,
  drawPaperCutPoly,
  mulberry32,
  sampleCubic,
  type Vec2,
} from './dryBrush';

export interface AshParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  len: number;
  width: number;
  alpha: number;
  seed: number;
}

export interface PuffWave {
  age: number;
  strength: number;
}

export interface BurnCanvasState {
  phase: StagePhase;
  theme: ResolvedTheme;
  stageBg: string;
  oatmealBg: string;
  blushBg: string;
  chargeProgress: number;
  burnProgress: number;
  puffEnergy: number;
  shakeOffset: number;
  windBias: number;
  ashParticles: AshParticle[];
  puffWaves: PuffWave[];
  reducedMotion: boolean;
  timeSec: number;
  restElapsedSec: number;
}

/**
 * Generates an expressive faceted hand-cut vertical paper strip (borderless Matisse cutout).
 */
function buildPaperStripPoly(
  cx: number,
  topY: number,
  bottomY: number,
  halfW: number,
  seed: number,
  serratedTop: boolean
): Vec2[] {
  const rand = mulberry32(seed);
  const pts: Vec2[] = [];

  if (serratedTop) {
    const teeth = 5;
    for (let i = 0; i <= teeth; i++) {
      const t = i / teeth;
      const x = cx - halfW + t * halfW * 2;
      const jag = i % 2 === 0 ? 3.5 : -4.5;
      pts.push([x + (rand() - 0.5) * 2.2, topY + jag + (rand() - 0.5) * 2.5]);
    }
  } else {
    pts.push([cx - halfW + 1.5, topY + 2]);
    pts.push([cx - halfW * 0.15, topY - 2.5]);
    pts.push([cx + halfW - 1, topY + 1]);
  }

  const segs = 4;
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const y = topY + (bottomY - topY) * t;
    const xJitter = (rand() - 0.5) * 4.6;
    pts.push([cx + halfW + xJitter, y]);
  }

  pts.push([cx + halfW - 1.5, bottomY - 1]);
  pts.push([cx + halfW * 0.2, bottomY + 2.5]);
  pts.push([cx - halfW + 1, bottomY - 0.5]);

  for (let i = segs - 1; i >= 1; i--) {
    const t = i / segs;
    const y = topY + (bottomY - topY) * t;
    const xJitter = (rand() - 0.5) * 4.6;
    pts.push([cx - halfW + xJitter, y]);
  }
  return pts;
}

/**
 * Draws ONE unified borderless faceted hand-cut vertical cigarette (white paper shaft + warm matte
 * yellow cork filter + subtle cork flecks) clipped to the EXACT SAME animated silhouette polygon,
 * so the white shaft and yellow filter breathe/boil in 100% lockstep with zero edge detachment.
 */
function drawUnifiedVerticalCigarette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  filterTopY: number,
  halfW: number,
  seed: number,
  serratedTop: boolean,
  isDark: boolean
): void {
  const cigPoly = buildPaperStripPoly(cx, topY, bottomY, halfW, seed, serratedTop);
  const paperColor = isDark ? '#F3EFE7' : '#FAF9F5';
  const filterColor = isDark ? '#DFAF50' : '#E7B957';
  const fleckColor = isDark ? '#C59134' : '#D19F3F';

  // 1. Fill full unified cigarette silhouette in matte off-white paper
  drawPaperCutPoly(ctx, cigPoly, paperColor);

  // 2. Clip strictly inside the EXACT SAME boiling silhouette so the yellow filter shares
  //    every millimeter of the outer faceted edges and moves in complete unity!
  const rand = mulberry32(seed + 71);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cigPoly[0][0], cigPoly[0][1]);
  for (let i = 1; i < cigPoly.length; i++) {
    ctx.lineTo(cigPoly[i][0], cigPoly[i][1]);
  }
  ctx.closePath();
  ctx.clip();

  const seamJitterL = (rand() - 0.5) * 2.0;
  const seamJitterM = (rand() - 0.5) * 2.2;
  const seamJitterR = (rand() - 0.5) * 2.0;

  // Oversize horizontally beyond halfW because clip() trims it crisply to cigPoly's live edges!
  drawPaperCutPoly(
    ctx,
    [
      [cx - halfW - 10, filterTopY + seamJitterL],
      [cx, filterTopY + seamJitterM],
      [cx + halfW + 10, filterTopY + seamJitterR],
      [cx + halfW + 10, bottomY + 12],
      [cx - halfW - 10, bottomY + 12],
    ],
    filterColor
  );

  // Synchronized subtle matte cork flecks (anchored with gentle coordinated micro-boil)
  const filterH = bottomY - filterTopY;
  if (filterH > 20) {
    const fleckSpecs: Array<[number, number, number, number]> = [
      [-0.26, 0.30, 3.1, 1.8],
      [0.24, 0.52, 2.8, 1.7],
      [-0.12, 0.74, 3.3, 1.8],
    ];
    fleckSpecs.forEach(([xFrac, yFrac, fw, fh]) => {
      const fx = cx + halfW * xFrac + (rand() - 0.5) * 1.4;
      const fy = filterTopY + filterH * yFrac + (rand() - 0.5) * 1.4;
      drawPaperCutPoly(
        ctx,
        [
          [fx - fw, fy - fh],
          [fx + fw, fy - fh * 0.7],
          [fx + fw * 0.85, fy + fh],
          [fx - fw * 0.9, fy + fh * 0.8],
        ],
        fleckColor
      );
    });
  }

  ctx.restore();
}

/**
 * Phase 1 (Idle / Charging) — Concept A2 Dusty Terracotta (Day #D88469 / Night #9F5740)
 * Left: borderless hand-cut white cigarette shaft + warm matte yellow cork filter at bottom.
 * Right: hollow open-line dry-brush snapping hand + radiating 7Hz Line-Boil spark rays.
 */
function drawIdleStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  const isDark = state.theme === 'dark';
  ctx.fillStyle = state.stageBg || (isDark ? '#9F5740' : '#D88469');
  ctx.fillRect(0, 0, w, h);

  const charge = state.chargeProgress;
  const liftY = -charge * 10;
  const scale = Math.min(w / 320, h / 320);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);

  // 1. Unified borderless hand-cut vertical cigarette (white paper + warm yellow filter moving as ONE)
  const barSeed = state.reducedMotion ? 42 : 42 + (boilFrame % 3);
  const topY = -104 + liftY;
  const bottomY = 108 + liftY * 0.4;
  const filterSplitY = bottomY - (bottomY - topY) * 0.30;

  drawUnifiedVerticalCigarette(ctx, -62, topY, bottomY, filterSplitY, 21, barSeed, false, isDark);

  // Subtle charging ember anticipation bloom at top tip while pressing
  if (charge > 0.04) {
    drawOrganicPebble(
      ctx,
      -62,
      topY,
      5 + charge * 18,
      4 + charge * 14,
      charge * 0.6,
      isDark ? '#F0A475' : '#C15F3C',
      300 + boilFrame,
      0.08
    );
  }

  // 2. Expressive Hollow Open-Line Dry-Brush Snapping Hand
  const handOffsetY = -charge * 6;
  const snapClose = charge * 5;
  const hb = state.reducedMotion ? 0 : boilFrame;
  const inkColor = '#141413';

  ctx.save();
  ctx.translate(28, 12 + handOffsetY);

  const leftWristToThumb = sampleCubic([-18, 114], [-18, 76], [-22, 44], [-30, 14], 28);
  const thumbArch = sampleCubic([-30, 14], [-38, -8], [-24, -26], [-8, -18 + snapClose * 0.4], 26);
  const thumbPad = sampleCubic([-8, -18 + snapClose * 0.4], [4, -10], [4, 10], [-10, 26], 22);

  const rightWristToSide = sampleCubic([34, 114], [40, 82], [60, 56], [64, 16], 28);
  const outerHandToIndex = sampleCubic([64, 16], [66, -16], [56, -54], [38, -72 + snapClose * 0.6], 30);
  const indexHook = sampleCubic([38, -72 + snapClose * 0.6], [26, -80 + snapClose * 0.6], [18, -64 + snapClose * 0.5], [24, -38], 26);
  const indexInnerSide = sampleCubic([24, -38], [28, -20], [34, -4], [28, 12], 20);

  const midFingerTop = sampleCubic([20, -44], [6, -52 + snapClose], [-12, -46 + snapClose], [-14, -30 + snapClose], 26);
  const midFingerBottom = sampleCubic([-14, -30 + snapClose], [-12, -20 + snapClose], [8, -22], [24, -16], 24);

  const ringFinger = sampleCubic([4, -10], [28, -14], [42, 4], [16, 14], 24);
  const pinkyFinger = sampleCubic([10, 16], [36, 16], [44, 34], [16, 40], 22);
  const palmCrease = sampleCubic([-12, 26], [2, 34], [10, 48], [6, 66], 18);

  drawDryBrushStroke(ctx, leftWristToThumb, { width: 5.0, seed: 110 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, thumbArch, { width: 4.8, seed: 111 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, thumbPad, { width: 4.4, seed: 112 + hb, alpha: 0.92, color: inkColor, bristles: 5 });
  drawDryBrushStroke(ctx, rightWristToSide, { width: 5.0, seed: 113 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, outerHandToIndex, { width: 5.0, seed: 114 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, indexHook, { width: 4.8, seed: 115 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, indexInnerSide, { width: 4.2, seed: 116 + hb, alpha: 0.9, color: inkColor, bristles: 5 });
  drawDryBrushStroke(ctx, midFingerTop, { width: 4.8, seed: 117 + hb, alpha: 0.96, color: inkColor, bristles: 6 });
  drawDryBrushStroke(ctx, midFingerBottom, { width: 4.4, seed: 118 + hb, alpha: 0.93, color: inkColor, bristles: 5 });
  drawDryBrushStroke(ctx, ringFinger, { width: 4.4, seed: 119 + hb, alpha: 0.92, color: inkColor, bristles: 5 });
  drawDryBrushStroke(ctx, pinkyFinger, { width: 4.2, seed: 120 + hb, alpha: 0.9, color: inkColor, bristles: 5 });
  drawDryBrushStroke(ctx, palmCrease, { width: 3.4, seed: 121 + hb, alpha: 0.78, color: inkColor, bristles: 4 });

  // 3. Radiating Dry-Brush Spark Rays
  const rayBoost = 1 + charge * 0.48;
  const originX = -18;
  const originY = -36;
  const rays: Array<[number, number, number, number]> = [
    [-24, -56, -34, -84],
    [-4, -64, -4, -94],
    [12, -62, 22, -88],
    [-38, -42, -62, -56],
    [-42, -24, -66, -24],
    [-38, -6, -56, 6],
  ];
  rays.forEach(([x0, y0, x1, y1], i) => {
    const rx0 = originX + (x0 - originX) * (1 + charge * 0.1);
    const ry0 = originY + (y0 - originY) * (1 + charge * 0.1);
    const rx1 = originX + (x1 - originX) * rayBoost;
    const ry1 = originY + (y1 - originY) * rayBoost;
    drawInkTick(ctx, rx0, ry0, rx1, ry1, 4.4 + charge * 1.4, 210 + i * 13 + hb, 0.94, inkColor);
  });

  ctx.restore();
  ctx.restore();
}

/**
 * Phase 2 (Burning) — Day: Warm Oatmeal (#F1EDE4) with Charcoal Ink Smoke
 *                     Night: Warm Charcoal Obsidian (#1E1D1A) with Luminous Alabaster Smoke
 */
function drawBurningStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  const isDark = state.theme === 'dark';
  ctx.fillStyle = state.oatmealBg || (isDark ? '#1E1D1A' : '#F1EDE4');
  ctx.fillRect(0, 0, w, h);

  const t = state.timeSec;
  const prog = Math.max(0, Math.min(0.95, state.burnProgress));
  const puff = state.puffEnergy;
  const hb = state.reducedMotion ? 0 : boilFrame;

  const inkColor = isDark ? '#F0ECE3' : '#141413';
  const inkRgb: [number, number, number] = isDark ? [238, 234, 225] : [20, 20, 19];

  const cx = w * 0.5 + state.shakeOffset;
  const bottomY = h * 0.88;
  const maxBarH = h * 0.35;
  const filterH = maxBarH * 0.30;
  const minBarH = filterH + 16;
  const barH = maxBarH - (maxBarH - minBarH) * prog;
  const topY = bottomY - barH;
  const halfW = Math.min(20, w * 0.064);

  const emberX = cx;
  const emberY = topY - halfW * 0.95;

  // 1. Live 60fps Continuous Fluid Smoke Curve
  const smokeStartY = emberY - halfW * 0.72;
  const smokeHeight = Math.max(120, smokeStartY - h * 0.08);
  const segCount = 64;
  const ribbonPts: Vec2[] = [];
  const washPts: Vec2[] = [];

  const speed = state.reducedMotion ? 0.35 : 1.05;
  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const y = smokeStartY - u * smokeHeight;
    const envelope = Math.pow(u, 0.74);

    const primaryWave = Math.sin(u * 7.2 - t * speed * 2.0) * (w * 0.19) * envelope;
    const secondaryCurl = Math.cos(u * 12.6 - t * speed * 2.8 + 0.9) * (w * 0.056) * Math.pow(u, 1.1);

    let puffDisplacement = 0;
    for (const wave of state.puffWaves) {
      const waveCenter = wave.age * 0.52;
      const dist = Math.abs(u - waveCenter);
      if (dist < 0.24) {
        const bell = Math.cos((dist / 0.24) * (Math.PI / 2));
        puffDisplacement += Math.sin(u * 14 - wave.age * 7) * bell * wave.strength * (w * 0.085);
      }
    }

    const windShift = state.windBias * (w * 0.19) * Math.pow(u, 1.35);
    const x = emberX + primaryWave + secondaryCurl + puffDisplacement + windShift;
    ribbonPts.push([x, y]);

    const wx = emberX + primaryWave * 0.88 - secondaryCurl * 0.65 + windShift * 1.15;
    washPts.push([wx, y]);
  }

  // 1a. Feathered sumi-ink wash veil behind ribbon
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = 'blur(11px)';
  }
  const washGrad = ctx.createLinearGradient(0, smokeStartY, 0, smokeStartY - smokeHeight);
  if (isDark) {
    washGrad.addColorStop(0, `rgba(244, 242, 236, ${0.15 + puff * 0.10})`);
    washGrad.addColorStop(0.55, `rgba(180, 173, 162, ${0.08 + puff * 0.05})`);
    washGrad.addColorStop(1, 'rgba(180, 173, 162, 0)');
  } else {
    washGrad.addColorStop(0, `rgba(31, 30, 29, ${0.14 + puff * 0.08})`);
    washGrad.addColorStop(0.55, `rgba(140, 134, 124, ${0.09 + puff * 0.05})`);
    washGrad.addColorStop(1, 'rgba(140, 134, 124, 0)');
  }
  ctx.beginPath();
  washPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = washGrad;
  ctx.lineWidth = 26 + puff * 10;
  ctx.stroke();
  ctx.restore();

  // 1b. Seamless Continuous Dry-Brush Ribbon
  drawContinuousSmokeRibbon(ctx, ribbonPts, 9.5 + puff * 3.2, 510 + (hb % 3), isDark ? 0.86 : 0.95, inkRgb);

  // 2. Shortening unified hand-cut cigarette (white paper + yellow cork filter clipped to same silhouette)
  const filterTopY = bottomY - filterH;
  drawUnifiedVerticalCigarette(ctx, cx, topY, bottomY, filterTopY, halfW, 700 + (hb % 3), true, isDark);

  // Crisp dry-brush char seam along jagged top burn edge
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [cx - halfW + 1, topY + 2],
      [cx - halfW * 0.3, topY - 1],
      [cx + halfW * 0.35, topY + 2],
      [cx + halfW - 1, topY + 1],
      14
    ),
    { width: 3.4 + puff * 1.1, seed: 740 + hb, alpha: 0.78, color: '#262320', bristles: 4 }
  );

  // 3. Breathing Matte Terracotta Pebble Ember
  const breathe = state.reducedMotion ? 0 : Math.sin(t * 2.6) * 0.07;
  const emberScale = 1 + breathe + puff * 0.24;

  // Soft warm ambient glow behind ember in Night Mode (subtle, zero neon!)
  if (isDark) {
    ctx.save();
    const glow = ctx.createRadialGradient(emberX, emberY, halfW * 0.4, emberX, emberY, halfW * (3.2 + puff * 1.4));
    glow.addColorStop(0, `rgba(217, 119, 87, ${0.26 + puff * 0.18})`);
    glow.addColorStop(1, 'rgba(217, 119, 87, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(emberX, emberY, halfW * (3.2 + puff * 1.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawOrganicPebble(
    ctx,
    emberX,
    emberY,
    halfW * 1.05 * emberScale,
    halfW * 0.92 * emberScale,
    0.16 + Math.sin(t * 0.9) * 0.08,
    puff > 0.35 ? (isDark ? '#EA865B' : '#C15F3C') : '#D97757',
    610 + (hb % 3),
    0.05
  );
  if (puff > 0.08 || isDark) {
    drawOrganicPebble(
      ctx,
      emberX + 1,
      emberY,
      halfW * (isDark ? 0.48 : 0.56) * emberScale,
      halfW * (isDark ? 0.38 : 0.46) * emberScale,
      -0.25,
      isDark ? '#F5B582' : '#B84B2A',
      615 + (hb % 3),
      0.06
    );
  }

  // 4. Pulsing Dry-Brush Line-Boil Heat Arcs
  const arcSpread = halfW * (1.58 + puff * 0.46 + (state.reducedMotion ? 0 : Math.sin(t * 3.2) * 0.08));
  const arcH = halfW * 1.02;

  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX - arcSpread * 0.88, emberY - arcH * 0.72],
      [emberX - arcSpread * 1.18, emberY - arcH * 0.2],
      [emberX - arcSpread * 1.16, emberY + arcH * 0.32],
      [emberX - arcSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 4.0 + puff * 1.2, seed: 801 + hb, alpha: isDark ? 0.82 : 0.9, color: inkColor, bristles: 5 }
  );
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX - arcSpread * 1.24, emberY - arcH * 0.46],
      [emberX - arcSpread * 1.44, emberY - arcH * 0.05],
      [emberX - arcSpread * 1.42, emberY + arcH * 0.25],
      [emberX - arcSpread * 1.22, emberY + arcH * 0.54],
      14
    ),
    { width: 3.0 + puff * 0.9, seed: 802 + hb, alpha: (isDark ? 0.52 : 0.65) + puff * 0.25, color: inkColor, bristles: 4 }
  );

  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX + arcSpread * 0.88, emberY - arcH * 0.72],
      [emberX + arcSpread * 1.18, emberY - arcH * 0.2],
      [emberX + arcSpread * 1.16, emberY + arcH * 0.32],
      [emberX + arcSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 4.0 + puff * 1.2, seed: 803 + hb, alpha: isDark ? 0.82 : 0.9, color: inkColor, bristles: 5 }
  );
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX + arcSpread * 1.24, emberY - arcH * 0.46],
      [emberX + arcSpread * 1.44, emberY - arcH * 0.05],
      [emberX + arcSpread * 1.42, emberY + arcH * 0.25],
      [emberX + arcSpread * 1.22, emberY + arcH * 0.54],
      14
    ),
    { width: 3.0 + puff * 0.9, seed: 804 + hb, alpha: (isDark ? 0.52 : 0.65) + puff * 0.25, color: inkColor, bristles: 4 }
  );

  // 5. Gravity-Driven Dry-Brush Ash Particles
  for (const p of state.ashParticles) {
    if (p.alpha <= 0.02) continue;
    const dx = Math.cos(p.rot) * p.len * 0.5;
    const dy = Math.sin(p.rot) * p.len * 0.5;
    drawInkTick(ctx, p.x - dx, p.y - dy, p.x + dx, p.y + dy, p.width, p.seed, p.alpha, inkColor);
  }
}

/**
 * Phase 3 (Resting / Archived) — Day Blush (#E3BEB2) / Night Roasted Blush (#3A2C27)
 */
function drawRestingStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  const isDark = state.theme === 'dark';
  ctx.fillStyle = state.blushBg || (isDark ? '#3A2C27' : '#E3BEB2');
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const baseY = h * 0.74;
  const scale = Math.min(w / 320, h / 260);
  const hb = state.reducedMotion ? 0 : boilFrame;
  const inkColor = isDark ? '#EAE4DA' : '#141413';

  const wispLife = Math.max(0, 1 - state.restElapsedSec * 0.14);
  if (wispLife > 0.04) {
    const drift = state.restElapsedSec * 9;
    const wisp1 = sampleCubic(
      [cx + 16 * scale, baseY - 24 * scale - drift * 0.3],
      [cx + 4 * scale, baseY - 72 * scale - drift * 0.5],
      [cx + 44 * scale, baseY - 102 * scale - drift * 0.7],
      [cx + 22 * scale, baseY - 146 * scale - drift],
      28
    );
    drawDryBrushStroke(ctx, wisp1, {
      width: 3.6 * scale,
      seed: 910 + hb,
      taperEnd: 0.7,
      alpha: 0.45 * wispLife,
      color: inkColor,
      bristles: 5,
    });
  }

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  // Horizontal shortened stub: unified clipped silhouette so filter & white shaft share exact edges
  ctx.save();
  ctx.translate(-34, -8);
  ctx.rotate(0.11);
  const stubPoly: Vec2[] = [
    [-58, -14],
    [50, -13],
    [55, -3],
    [48, 5],
    [53, 14],
    [-59, 15],
  ];
  drawPaperCutPoly(ctx, stubPoly, isDark ? '#F2EEE6' : '#FAF9F5');
  ctx.beginPath();
  ctx.moveTo(stubPoly[0][0], stubPoly[0][1]);
  for (let i = 1; i < stubPoly.length; i++) ctx.lineTo(stubPoly[i][0], stubPoly[i][1]);
  ctx.closePath();
  ctx.clip();
  drawPaperCutPoly(
    ctx,
    [
      [-64, -20],
      [-10, -20],
      [-10, 20],
      [-64, 20],
    ],
    isDark ? '#DFAF50' : '#E7B957'
  );
  ctx.restore();

  drawOrganicPebble(ctx, 64, 4, 21, 14, -0.14, '#D97757', 930 + (hb % 2), 0.02);

  drawInkTick(ctx, 18, 22, 34, 18, 4.2, 940, 0.86, inkColor);
  drawInkTick(ctx, 42, 24, 52, 26, 3.8, 941, 0.80, inkColor);
  drawInkTick(ctx, 26, 6, 33, 8, 3.6, 942, 0.76, inkColor);
  drawInkTick(ctx, -4, 28, 12, 26, 3.4, 943, 0.70, inkColor);

  ctx.restore();
}

export function renderBurnStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState
): void {
  const boilFrame = Math.floor(state.timeSec * 7);

  if (state.phase === 'idle' || state.phase === 'charging') {
    drawIdleStage(ctx, w, h, state, boilFrame);
  } else if (state.phase === 'burning') {
    drawBurningStage(ctx, w, h, state, boilFrame);
  } else {
    drawRestingStage(ctx, w, h, state, boilFrame);
  }
}

export function spawnAshBurst(
  canvasWidth: number,
  canvasHeight: number,
  burnProgress: number,
  count = 5
): AshParticle[] {
  const bottomY = canvasHeight * 0.88;
  const maxBarH = canvasHeight * 0.35;
  const minBarH = maxBarH * 0.30 + 16;
  const barH = maxBarH - (maxBarH - minBarH) * Math.max(0, Math.min(0.95, burnProgress));
  const originX = canvasWidth * 0.5;
  const originY = bottomY - barH - 6;

  const list: AshParticle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.random() - 0.5) * 1.6;
    list.push({
      x: originX + (Math.random() - 0.5) * 26,
      y: originY + (Math.random() - 0.5) * 10,
      vx: Math.sin(angle) * (24 + Math.random() * 44),
      vy: 14 + Math.random() * 34,
      rot: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 4.5,
      len: 6 + Math.random() * 9,
      width: 2.6 + Math.random() * 2.2,
      alpha: 0.86,
      seed: Math.floor(Math.random() * 9999),
    });
  }
  return list;
}
