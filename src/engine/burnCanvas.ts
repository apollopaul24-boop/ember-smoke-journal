import type { StagePhase } from '../types/ember';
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
  age: number; // seconds
  strength: number;
}

export interface BurnCanvasState {
  phase: StagePhase;
  chargeProgress: number; // 0..1 while pressing to ignite
  burnProgress: number; // 0..1 while burning
  puffEnergy: number; // 0..1 decaying after tap-to-puff
  shakeOffset: number; // damped horizontal recoil on ash flick
  windBias: number; // -1..1 gentle finger drag wind
  ashParticles: AshParticle[];
  puffWaves: PuffWave[];
  reducedMotion: boolean;
  timeSec: number;
  restElapsedSec: number;
}

/**
 * Generates an expressive faceted hand-cut vertical white paper strip (Concept A2 signature).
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

  // Faceted right hand-cut edge
  const segs = 4;
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const y = topY + (bottomY - topY) * t;
    const xJitter = (rand() - 0.5) * 5.2;
    pts.push([cx + halfW + xJitter, y]);
  }

  // Bottom faceted cut
  pts.push([cx + halfW - 1.5, bottomY - 1]);
  pts.push([cx + halfW * 0.2, bottomY + 2.5]);
  pts.push([cx - halfW + 1, bottomY - 0.5]);

  // Faceted left hand-cut edge
  for (let i = segs - 1; i >= 1; i--) {
    const t = i / segs;
    const y = topY + (bottomY - topY) * t;
    const xJitter = (rand() - 0.5) * 5.2;
    pts.push([cx - halfW + xJitter, y]);
  }
  return pts;
}

/**
 * Renders Phase 1 (Idle / Charging) — Concept A2 Iconic Dusty Terracotta Block (#D88469)
 * Left: borderless hand-cut white paper bar.
 * Right: hollow open-line dry-brush charcoal ink hand snapping a spark with radiating ink rays.
 */
function drawIdleStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  // Flat matte dusty terracotta ground (exact Claude style-a ground)
  ctx.fillStyle = '#D88469';
  ctx.fillRect(0, 0, w, h);

  const charge = state.chargeProgress;
  const liftY = -charge * 10;
  const scale = Math.min(w / 320, h / 320);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);

  // 1. Borderless faceted hand-cut vertical white paper bar (unlit cigarette metaphor)
  const barSeed = state.reducedMotion ? 42 : 42 + (boilFrame % 3);
  const barPoly = buildPaperStripPoly(-62, -104 + liftY, 108 + liftY * 0.4, 21, barSeed, false);
  drawPaperCutPoly(ctx, barPoly, '#FAF9F5');

  // Subtle charging terracotta ember anticipation pulse at top of white strip
  if (charge > 0.04) {
    drawOrganicPebble(
      ctx,
      -62,
      -104 + liftY,
      5 + charge * 18,
      4 + charge * 14,
      charge * 0.6,
      '#C15F3C',
      300 + boilFrame,
      0.08
    );
  }

  // 2. Expressive Hollow Open-Line Dry-Brush Snapping Hand (faithful to Concept A2 Screen 01!)
  // Graceful slender wrist rising from lower-right, sleek arched index finger & thumb poised to snap.
  const handOffsetY = -charge * 6;
  const snapClose = charge * 5;
  const hb = state.reducedMotion ? 0 : boilFrame;

  ctx.save();
  ctx.translate(28, 12 + handOffsetY);

  // Left inner forearm & palm silhouette sweeping cleanly into the thumb
  const leftWristToThumb = sampleCubic([-18, 114], [-18, 76], [-22, 44], [-30, 14], 28);
  const thumbArch = sampleCubic([-30, 14], [-38, -8], [-24, -26], [-8, -18 + snapClose * 0.4], 26);
  const thumbPad = sampleCubic([-8, -18 + snapClose * 0.4], [4, -10], [4, 10], [-10, 26], 22);

  // Right outer palm sweeping up into tall slender raised index finger
  const rightWristToSide = sampleCubic([34, 114], [40, 82], [60, 56], [64, 16], 28);
  const outerHandToIndex = sampleCubic([64, 16], [66, -16], [56, -54], [38, -72 + snapClose * 0.6], 30);
  const indexHook = sampleCubic([38, -72 + snapClose * 0.6], [26, -80 + snapClose * 0.6], [18, -64 + snapClose * 0.5], [24, -38], 26);
  const indexInnerSide = sampleCubic([24, -38], [28, -20], [34, -4], [28, 12], 20);

  // Middle finger gracefully meeting the thumb tip to snap!
  const midFingerTop = sampleCubic([20, -44], [6, -52 + snapClose], [-12, -46 + snapClose], [-14, -30 + snapClose], 26);
  const midFingerBottom = sampleCubic([-14, -30 + snapClose], [-12, -20 + snapClose], [8, -22], [24, -16], 24);

  // Delicate curled ring & pinky fingers tucked cleanly into the palm
  const ringFinger = sampleCubic([4, -10], [28, -14], [42, 4], [16, 14], 24);
  const pinkyFinger = sampleCubic([10, 16], [36, 16], [44, 34], [16, 40], 22);
  // Subtle palm crease line
  const palmCrease = sampleCubic([-12, 26], [2, 34], [10, 48], [6, 66], 18);

  drawDryBrushStroke(ctx, leftWristToThumb, { width: 5.0, seed: 110 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, thumbArch, { width: 4.8, seed: 111 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, thumbPad, { width: 4.4, seed: 112 + hb, alpha: 0.92, bristles: 5 });
  drawDryBrushStroke(ctx, rightWristToSide, { width: 5.0, seed: 113 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, outerHandToIndex, { width: 5.0, seed: 114 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, indexHook, { width: 4.8, seed: 115 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, indexInnerSide, { width: 4.2, seed: 116 + hb, alpha: 0.9, bristles: 5 });
  drawDryBrushStroke(ctx, midFingerTop, { width: 4.8, seed: 117 + hb, alpha: 0.96, bristles: 6 });
  drawDryBrushStroke(ctx, midFingerBottom, { width: 4.4, seed: 118 + hb, alpha: 0.93, bristles: 5 });
  drawDryBrushStroke(ctx, ringFinger, { width: 4.4, seed: 119 + hb, alpha: 0.92, bristles: 5 });
  drawDryBrushStroke(ctx, pinkyFinger, { width: 4.2, seed: 120 + hb, alpha: 0.9, bristles: 5 });
  drawDryBrushStroke(ctx, palmCrease, { width: 3.4, seed: 121 + hb, alpha: 0.78, bristles: 4 });

  // 3. Radiating Dry-Brush Spark Rays bursting from the snapping fingertips (live 7fps Line Boil!)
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
    drawInkTick(ctx, rx0, ry0, rx1, ry1, 4.4 + charge * 1.4, 210 + i * 13 + hb, 0.94);
  });

  ctx.restore();
  ctx.restore();
}

/**
 * Renders Phase 2 (Burning) — Concept A2 Warm Oatmeal Canvas (#F1EDE4)
 * Shortening borderless paper bar + breathing terracotta pebble ember + Line-Boil arcs
 * + 60fps fluid continuous dry-brush black ink smoke ribbon + whisper sumi-ink wash + gravity ash!
 */
function drawBurningStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  ctx.fillStyle = '#F1EDE4';
  ctx.fillRect(0, 0, w, h);

  const t = state.timeSec;
  const prog = Math.max(0, Math.min(0.95, state.burnProgress));
  const puff = state.puffEnergy;
  const hb = state.reducedMotion ? 0 : boilFrame;

  const cx = w * 0.5 + state.shakeOffset;
  const bottomY = h * 0.88;
  const maxBarH = h * 0.34;
  const minBarH = h * 0.09;
  const barH = maxBarH - (maxBarH - minBarH) * prog;
  const topY = bottomY - barH;
  const halfW = Math.min(20, w * 0.064);

  // Ember pebble center sits right at the top of the shortening paper bar
  const emberX = cx;
  const emberY = topY - halfW * 0.95;

  // 1. Live 60fps Continuous Fluid Smoke Curve (Multi-harmonic organic curl + wind + puff surges)
  const smokeStartY = emberY - halfW * 0.72;
  const smokeHeight = Math.max(120, smokeStartY - h * 0.08);
  const segCount = 64;
  const ribbonPts: Vec2[] = [];
  const washPts: Vec2[] = [];

  const speed = state.reducedMotion ? 0.35 : 1.05;
  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount; // 0 at ember, 1 at top fade
    const y = smokeStartY - u * smokeHeight;
    const envelope = Math.pow(u, 0.74);

    // Expressive Style-B sweeping S-loop harmonic wave flowing smoothly upward at 60fps
    const primaryWave = Math.sin(u * 7.2 - t * speed * 2.0) * (w * 0.19) * envelope;
    const secondaryCurl = Math.cos(u * 12.6 - t * speed * 2.8 + 0.9) * (w * 0.056) * Math.pow(u, 1.1);

    // Puff surge wave travelling up the ribbon when user taps "轻点深吸"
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

  // 1a. Feathered whisper-light sumi-ink paper wash behind the dry-brush ribbon
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = 'blur(11px)';
  }
  const washGrad = ctx.createLinearGradient(0, smokeStartY, 0, smokeStartY - smokeHeight);
  washGrad.addColorStop(0, `rgba(31, 30, 29, ${0.14 + puff * 0.08})`);
  washGrad.addColorStop(0.55, `rgba(140, 134, 124, ${0.09 + puff * 0.05})`);
  washGrad.addColorStop(1, 'rgba(140, 134, 124, 0)');
  ctx.beginPath();
  washPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = washGrad;
  ctx.lineWidth = 26 + puff * 10;
  ctx.stroke();
  ctx.restore();

  // 1b. Seamless Continuous Dry-Brush Charcoal Ink Ribbon (zero chunk overlap joints!)
  drawContinuousSmokeRibbon(ctx, ribbonPts, 9.5 + puff * 3.2, 510 + (hb % 3), 0.95);

  // 2. Shortening Borderless Faceted Hand-Cut Off-White Paper Strip (#FAF9F5)
  const paperPoly = buildPaperStripPoly(cx, topY, bottomY, halfW, 700 + (hb % 2), true);
  drawPaperCutPoly(ctx, paperPoly, '#FAF9F5');

  // Subtle matte paper filter cue near very bottom (zero black border)
  const filterTop = Math.max(topY + 14, bottomY - maxBarH * 0.24);
  if (bottomY - filterTop > 8) {
    drawPaperCutPoly(
      ctx,
      [
        [cx - halfW + 1, filterTop],
        [cx + halfW - 1, filterTop + 1],
        [cx + halfW - 1, bottomY],
        [cx - halfW + 1, bottomY],
      ],
      '#EAE2D4'
    );
  }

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
    { width: 3.4 + puff * 1.1, seed: 740 + hb, alpha: 0.72, bristles: 4 }
  );

  // 3. Breathing Matte Terracotta Pebble Ember (#D97757 / #C15F3C)
  const breathe = state.reducedMotion ? 0 : Math.sin(t * 2.6) * 0.07;
  const emberScale = 1 + breathe + puff * 0.24;
  drawOrganicPebble(
    ctx,
    emberX,
    emberY,
    halfW * 1.05 * emberScale,
    halfW * 0.92 * emberScale,
    0.16 + Math.sin(t * 0.9) * 0.08,
    puff > 0.35 ? '#C15F3C' : '#D97757',
    610 + (hb % 3),
    0.05
  );
  if (puff > 0.08) {
    drawOrganicPebble(
      ctx,
      emberX + 1,
      emberY,
      halfW * 0.56 * emberScale,
      halfW * 0.46 * emberScale,
      -0.25,
      '#B84B2A',
      615 + (hb % 3),
      0.06
    );
  }

  // 4. Pulsing Dry-Brush Line-Boil Heat Arcs around the Pebble Ember
  const arcSpread = halfW * (1.58 + puff * 0.46 + (state.reducedMotion ? 0 : Math.sin(t * 3.2) * 0.08));
  const arcH = halfW * 1.02;

  // Left inner & outer arcs
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX - arcSpread * 0.88, emberY - arcH * 0.72],
      [emberX - arcSpread * 1.18, emberY - arcH * 0.2],
      [emberX - arcSpread * 1.16, emberY + arcH * 0.32],
      [emberX - arcSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 4.0 + puff * 1.2, seed: 801 + hb, alpha: 0.9, bristles: 5 }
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
    { width: 3.0 + puff * 0.9, seed: 802 + hb, alpha: 0.65 + puff * 0.25, bristles: 4 }
  );

  // Right inner & outer arcs
  drawDryBrushStroke(
    ctx,
    sampleCubic(
      [emberX + arcSpread * 0.88, emberY - arcH * 0.72],
      [emberX + arcSpread * 1.18, emberY - arcH * 0.2],
      [emberX + arcSpread * 1.16, emberY + arcH * 0.32],
      [emberX + arcSpread * 0.84, emberY + arcH * 0.78],
      16
    ),
    { width: 4.0 + puff * 1.2, seed: 803 + hb, alpha: 0.9, bristles: 5 }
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
    { width: 3.0 + puff * 0.9, seed: 804 + hb, alpha: 0.65 + puff * 0.25, bristles: 4 }
  );

  // 5. Gravity-Driven Dry-Brush Ink Ash Particles
  for (const p of state.ashParticles) {
    if (p.alpha <= 0.02) continue;
    const dx = Math.cos(p.rot) * p.len * 0.5;
    const dy = Math.sin(p.rot) * p.len * 0.5;
    drawInkTick(ctx, p.x - dx, p.y - dy, p.x + dx, p.y + dy, p.width, p.seed, p.alpha);
  }
}

/**
 * Renders Phase 3 (Resting / Archived) — Concept A2 Blush Terracotta (#E3BEB2)
 * Shortened horizontal paper-cut slip + settled ink ash dashes + resting terracotta pebble + dissolving wisp.
 */
function drawRestingStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState,
  boilFrame: number
): void {
  ctx.fillStyle = '#E3BEB2';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const baseY = h * 0.74;
  const scale = Math.min(w / 320, h / 260);
  const hb = state.reducedMotion ? 0 : boilFrame;

  // Gently fading last ink wisp over the first 4 seconds of rest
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
      bristles: 5,
    });
  }

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  // Horizontal shortened borderless hand-cut white paper slip at rest
  ctx.save();
  ctx.translate(-34, -8);
  ctx.rotate(0.11);
  drawPaperCutPoly(
    ctx,
    [
      [-58, -14],
      [50, -13],
      [55, -3],
      [48, 5],
      [53, 14],
      [-59, 15],
    ],
    '#FAF9F5'
  );
  drawPaperCutPoly(
    ctx,
    [
      [-58, -14],
      [-16, -13.5],
      [-16, 14.5],
      [-59, 15],
    ],
    '#F2E7D9'
  );
  ctx.restore();

  // Resting matte terracotta pebble to the right
  drawOrganicPebble(ctx, 64, 4, 21, 14, -0.14, '#D97757', 930 + (hb % 2), 0.02);

  // Loose dry-brush black ink ash dashes settled calmly between paper slip and pebble
  drawInkTick(ctx, 18, 22, 34, 18, 4.2, 940, 0.88);
  drawInkTick(ctx, 42, 24, 52, 26, 3.8, 941, 0.82);
  drawInkTick(ctx, 26, 6, 33, 8, 3.6, 942, 0.78);
  drawInkTick(ctx, -4, 28, 12, 26, 3.4, 943, 0.72);

  ctx.restore();
}

export function renderBurnStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: BurnCanvasState
): void {
  // Authentic ~7Hz hand-drawn line boil frame clock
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
  const maxBarH = canvasHeight * 0.34;
  const minBarH = canvasHeight * 0.09;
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
