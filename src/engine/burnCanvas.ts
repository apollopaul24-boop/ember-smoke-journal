import type { ResolvedTheme, StagePhase } from '../types/ember';
import type { ExhalePlume } from './breathPhysics';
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

export interface BurnCanvasState {
  phase: StagePhase;
  theme: ResolvedTheme;
  stageBg: string;
  oatmealBg: string;
  blushBg: string;
  chargeProgress: number;
  burnProgress: number;
  /** Ember glow & heat arc expansion [0..1] (climbs on hold, cools slowly on release) */
  emberHeat: number;
  /** Active inhale draw depth [0..1] */
  inhaleDepth: number;
  /** Smoke tightening during inhale [0..1] (pulls ribbon taut/thin while drawing air in) */
  smokeTighten: number;
  /** Billowing exhale bloom after release [0..1] */
  exhaleBloom: number;
  /** High-heat organic tremor when held past saturation */
  peakTremor: number;
  /** Rising exhale plumes proportional to held duration */
  exhalePlumes: ExhalePlume[];
  shakeOffset: number;
  windBias: number;
  ashParticles: AshParticle[];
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
  const heat = Math.max(0, Math.min(1, state.emberHeat));
  const tighten = Math.max(0, Math.min(1, state.smokeTighten));
  const exhale = Math.max(0, Math.min(1, state.exhaleBloom));
  const tremor = state.reducedMotion ? 0 : state.peakTremor;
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

  // 1. Live 60fps Continuous Fluid Smoke Curve (Taut on Inhale → Billowing Cloud on Release)
  const smokeStartY = emberY - halfW * 0.72;
  const smokeHeight = Math.max(120, smokeStartY - h * 0.08);
  const segCount = 64;
  const ribbonPts: Vec2[] = [];
  const washPts: Vec2[] = [];
  const widthMultipliers: number[] = [];

  const speed = state.reducedMotion ? 0.35 : 0.95;
  // While inhaling, ambient sway pulls slightly taut; on exhale it loosens and expands
  const swayScale = 1 - tighten * 0.44 + exhale * 0.16;

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const y = smokeStartY - u * smokeHeight;
    const envelope = Math.pow(u, 0.74);

    const primaryWave = Math.sin(u * 6.8 - t * speed * 1.85) * (w * 0.185) * envelope * swayScale;
    const secondaryCurl =
      Math.cos(u * 11.8 - t * speed * 2.55 + 0.9) * (w * 0.052) * Math.pow(u, 1.1) * swayScale;

    let plumeDisplacement = 0;
    let localWidthBoost = 1;
    for (const plume of state.exhalePlumes) {
      if (plume.age < 0 || plume.strength <= 0.01) continue;
      // Plume rises gracefully from the ember up through the smoke column
      const waveCenter = Math.min(1.08, (plume.age / plume.maxAge) * 1.12);
      const bellHalfWidth = 0.24 + (plume.age / plume.maxAge) * 0.18;
      const dist = Math.abs(u - waveCenter);
      if (dist < bellHalfWidth) {
        const bell = Math.cos((dist / bellHalfWidth) * (Math.PI / 2));
        const smoothBell = bell * bell;
        plumeDisplacement +=
          Math.sin(u * 7.6 - plume.age * 3.1 + plume.phaseOffset) *
          smoothBell *
          plume.strength *
          (w * 0.115);
        localWidthBoost += smoothBell * plume.strength * plume.widthBoost;
      }
    }

    const windShift = state.windBias * (w * 0.19) * Math.pow(u, 1.35);
    const x = emberX + primaryWave + secondaryCurl + plumeDisplacement + windShift;
    ribbonPts.push([x, y]);
    widthMultipliers.push(Math.min(2.65, localWidthBoost));

    const wx = emberX + primaryWave * 0.88 - secondaryCurl * 0.6 + plumeDisplacement * 0.85 + windShift * 1.15;
    washPts.push([wx, y]);
  }

  // 1a. Feathered sumi-ink wash veil behind ribbon (thins on inhale, blooms lushly on exhale)
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = `blur(${(11 + exhale * 5).toFixed(1)}px)`;
  }
  const washAlphaScale = Math.max(0.5, 1 - tighten * 0.36 + exhale * 0.55);
  const washGrad = ctx.createLinearGradient(0, smokeStartY, 0, smokeStartY - smokeHeight);
  if (isDark) {
    washGrad.addColorStop(0, `rgba(244, 242, 236, ${Math.min(0.34, 0.15 * washAlphaScale)})`);
    washGrad.addColorStop(0.55, `rgba(180, 173, 162, ${Math.min(0.22, 0.09 * washAlphaScale)})`);
    washGrad.addColorStop(1, 'rgba(180, 173, 162, 0)');
  } else {
    washGrad.addColorStop(0, `rgba(31, 30, 29, ${Math.min(0.28, 0.14 * washAlphaScale)})`);
    washGrad.addColorStop(0.55, `rgba(140, 134, 124, ${Math.min(0.20, 0.09 * washAlphaScale)})`);
    washGrad.addColorStop(1, 'rgba(140, 134, 124, 0)');
  }
  ctx.beginPath();
  washPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = washGrad;
  ctx.lineWidth = Math.max(14, 25 - tighten * 10 + exhale * 20);
  ctx.stroke();

  // Rising soft ink-wash puffs centered on each active exhale plume
  for (const plume of state.exhalePlumes) {
    if (plume.age < 0 || plume.strength <= 0.02) continue;
    const u = Math.max(0.03, Math.min(0.95, (plume.age / plume.maxAge) * 1.06));
    const idx = Math.min(washPts.length - 1, Math.round(u * (washPts.length - 1)));
    const [px, py] = washPts[idx];
    const radius = (22 + u * 34) * (0.75 + plume.widthBoost * 0.42);
    const puffAlpha = plume.strength * (isDark ? 0.17 : 0.13) * (1 - u * 0.55);
    const puffGrad = ctx.createRadialGradient(px, py, radius * 0.12, px, py, radius);
    if (isDark) {
      puffGrad.addColorStop(0, `rgba(244, 242, 236, ${puffAlpha})`);
      puffGrad.addColorStop(1, 'rgba(244, 242, 236, 0)');
    } else {
      puffGrad.addColorStop(0, `rgba(31, 30, 29, ${puffAlpha})`);
      puffGrad.addColorStop(1, 'rgba(31, 30, 29, 0)');
    }
    ctx.fillStyle = puffGrad;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 1b. Seamless Continuous Dry-Brush Ribbon (tight & slender during inhale; generous & lush on exhale)
  const ribbonBaseWidth = Math.max(4.2, 9.4 - tighten * 5.0 + exhale * 5.0);
  const ribbonAlpha = Math.min(0.98, (isDark ? 0.85 : 0.94) - tighten * 0.14 + exhale * 0.06);
  drawContinuousSmokeRibbon(
    ctx,
    ribbonPts,
    ribbonBaseWidth,
    510 + (hb % 3),
    ribbonAlpha,
    inkRgb,
    widthMultipliers
  );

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
    { width: 3.4 + heat * 1.6, seed: 740 + hb, alpha: 0.78 + heat * 0.15, color: '#262320', bristles: 4 }
  );

  // 3. Breathing Matte Terracotta Pebble Ember (stays physically warm across all themes!)
  const breathe = state.reducedMotion ? 0 : Math.sin(t * 2.1) * 0.05;
  const emberScale = 1 + breathe + heat * 0.48 + tremor;

  // Soft warm ambient glow behind ember (always gentle in Night Mode, subtle warm aura as inhale deepens in Day Mode)
  if (isDark || heat > 0.14) {
    ctx.save();
    const glowRadius = halfW * (isDark ? 3.1 + heat * 2.1 : 2.0 + heat * 1.65);
    const glowAlpha = isDark ? 0.25 + heat * 0.26 : (heat - 0.14) * 0.24;
    const glow = ctx.createRadialGradient(emberX, emberY, halfW * 0.35, emberX, emberY, glowRadius);
    glow.addColorStop(0, `rgba(217, 119, 87, ${glowAlpha})`);
    glow.addColorStop(1, 'rgba(217, 119, 87, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(emberX, emberY, glowRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const outerEmberFill =
    heat > 0.60
      ? isDark
        ? '#F08E5C'
        : '#B84B2A'
      : heat > 0.20
        ? isDark
          ? '#E68052'
          : '#C65D3B'
        : '#D97757';

  drawOrganicPebble(
    ctx,
    emberX,
    emberY,
    halfW * 1.05 * emberScale,
    halfW * 0.92 * emberScale,
    0.16 + Math.sin(t * 0.9) * 0.08,
    outerEmberFill,
    610 + (hb % 3),
    0.05 + heat * 0.03
  );

  // Layered hot coal core scales progressively across light / medium / deep holds
  if (heat > 0.06 || isDark) {
    const coreFactor = isDark ? 0.44 + heat * 0.26 : 0.24 + heat * 0.42;
    drawOrganicPebble(
      ctx,
      emberX + 1,
      emberY,
      halfW * coreFactor * emberScale,
      halfW * (coreFactor * 0.84) * emberScale,
      -0.25,
      isDark ? '#F6BC88' : heat > 0.46 ? '#EA935C' : '#A94122',
      615 + (hb % 3),
      0.06
    );
  }
  if (heat > 0.52) {
    const brightFactor = (heat - 0.52) / 0.48;
    drawOrganicPebble(
      ctx,
      emberX + 0.5,
      emberY - 0.5,
      halfW * (0.20 + brightFactor * 0.20) * emberScale,
      halfW * (0.16 + brightFactor * 0.16) * emberScale,
      0.32,
      isDark ? '#FCE0B8' : '#F4B97E',
      619 + (hb % 3),
      0.05
    );
  }

  // 4. Layered Dry-Brush Heat Arcs — clearly distinct 3-tier fanning proportional to hold duration
  const idleArcPulse = state.reducedMotion ? 0 : Math.sin(t * 2.5) * 0.05;
  const innerSpread = halfW * (1.42 + heat * 0.96 + idleArcPulse + tremor * 1.4);
  const outerSpread = halfW * (1.78 + heat * 1.40 + idleArcPulse * 1.15 + tremor * 2.2);
  const arcH = halfW * (0.96 + heat * 0.38);

  // Inner pair
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX - innerSpread * 0.88, emberY - arcH * 0.72],
      [emberX - innerSpread * 1.18, emberY - arcH * 0.2],
      [emberX - innerSpread * 1.16, emberY + arcH * 0.32],
      [emberX - innerSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 3.8 + heat * 1.7, seed: 801 + hb, alpha: isDark ? 0.80 + heat * 0.16 : 0.88 + heat * 0.1, color: inkColor, bristles: 5 }
  );
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX + innerSpread * 0.88, emberY - arcH * 0.72],
      [emberX + innerSpread * 1.18, emberY - arcH * 0.2],
      [emberX + innerSpread * 1.16, emberY + arcH * 0.32],
      [emberX + innerSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 3.8 + heat * 1.7, seed: 803 + hb, alpha: isDark ? 0.80 + heat * 0.16 : 0.88 + heat * 0.1, color: inkColor, bristles: 5 }
  );

  // Middle / outer pair (fans noticeably further apart than inner pair)
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX - outerSpread * 1.06, emberY - arcH * 0.52],
      [emberX - outerSpread * 1.26, emberY - arcH * 0.06],
      [emberX - outerSpread * 1.24, emberY + arcH * 0.26],
      [emberX - outerSpread * 1.04, emberY + arcH * 0.58],
      14
    ),
    { width: 2.9 + heat * 1.4, seed: 802 + hb, alpha: (isDark ? 0.50 : 0.62) + heat * 0.30, color: inkColor, bristles: 4 }
  );
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX + outerSpread * 1.06, emberY - arcH * 0.52],
      [emberX + outerSpread * 1.26, emberY - arcH * 0.06],
      [emberX + outerSpread * 1.24, emberY + arcH * 0.26],
      [emberX + outerSpread * 1.04, emberY + arcH * 0.58],
      14
    ),
    { width: 2.9 + heat * 1.4, seed: 804 + hb, alpha: (isDark ? 0.50 : 0.62) + heat * 0.30, color: inkColor, bristles: 4 }
  );

  // 3rd outermost deep-draw pair unfurls smoothly past 38% heat and softly fades on exhale
  if (heat > 0.38) {
    const deepFrac = Math.min(1, (heat - 0.38) / 0.62);
    const farSpread = outerSpread + halfW * (0.48 + deepFrac * 0.66);
    const farH = arcH * (0.64 + deepFrac * 0.22);
    const farAlpha = deepFrac * (isDark ? 0.56 : 0.62);
    drawDryBrushStroke(
      ctx,
      sampleCubic(
        [emberX - farSpread * 1.08, emberY - farH * 0.56],
        [emberX - farSpread * 1.22, emberY - farH * 0.06],
        [emberX - farSpread * 1.20, emberY + farH * 0.26],
        [emberX - farSpread * 1.06, emberY + farH * 0.58],
        12
      ),
      { width: 2.1 + deepFrac * 1.0, seed: 805 + hb, alpha: farAlpha, color: inkColor, bristles: 3 }
    );
    drawDryBrushStroke(
      ctx,
      sampleCubic(
        [emberX + farSpread * 1.08, emberY - farH * 0.56],
        [emberX + farSpread * 1.22, emberY - farH * 0.06],
        [emberX + farSpread * 1.20, emberY + farH * 0.26],
        [emberX + farSpread * 1.06, emberY + farH * 0.58],
        12
      ),
      { width: 2.1 + deepFrac * 1.0, seed: 806 + hb, alpha: farAlpha, color: inkColor, bristles: 3 }
    );
  }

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
