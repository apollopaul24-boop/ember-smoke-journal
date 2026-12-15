import type { ResolvedTheme } from '../types/ember';
import type { GlowBeacon, GlowRooftopId } from './glowService';
import { drawDryBrushStroke, drawOrganicPebble, mulberry32, type Vec2 } from './dryBrush';

export interface RooftopAnchor {
  id: GlowRooftopId;
  /** Normalized [0..1, 0..1] coordinate inside the 864x1152 fine-art paper diorama */
  u: number;
  v: number;
  shortLabel: string;
  labelDx?: number;
  labelDy?: number;
}

export interface RippleFlight {
  fromId: GlowRooftopId;
  toId: GlowRooftopId;
  color: string;
  startedAtMs: number;
  durationMs: number;
}

/**
 * Calibrated rooftop anchors for V1 (nyc-paper-night.webp, 864x1152):
 * Every point sits squarely on a real paper rooftop overlooking Brooklyn Bridge & East River.
 */
const NIGHT_ANCHORS: Record<GlowRooftopId, RooftopAnchor> = {
  'west-village': { id: 'west-village', u: 0.25, v: 0.55, shortLabel: '你 · 下城', labelDy: 24 },
  dumbo: { id: 'dumbo', u: 0.76, v: 0.48, shortLabel: 'DUMBO', labelDy: -26 },
  soho: { id: 'soho', u: 0.54, v: 0.25, shortLabel: 'SoHo', labelDy: -50 },
  williamsburg: { id: 'williamsburg', u: 0.78, v: 0.32, shortLabel: 'Williamsburg', labelDy: -48 },
  les: { id: 'les', u: 0.65, v: 0.19, shortLabel: 'LES', labelDy: -24 },
  midtown: { id: 'midtown', u: 0.26, v: 0.24, shortLabel: 'FiDi', labelDy: -24 },
  'brooklyn-heights': { id: 'brooklyn-heights', u: 0.77, v: 0.62, shortLabel: 'BK Heights', labelDy: 24 },
};

/**
 * Calibrated rooftop anchors for V4 (nyc-paper-day.webp, 864x1152):
 * Every point sits squarely on a real cut-paper building / terracotta warehouse rooftop.
 */
const DAY_ANCHORS: Record<GlowRooftopId, RooftopAnchor> = {
  'west-village': { id: 'west-village', u: 0.26, v: 0.54, shortLabel: '你 · 下城', labelDy: 24 },
  dumbo: { id: 'dumbo', u: 0.63, v: 0.31, shortLabel: 'DUMBO', labelDy: -26 },
  soho: { id: 'soho', u: 0.24, v: 0.25, shortLabel: 'SoHo', labelDy: -48 },
  williamsburg: { id: 'williamsburg', u: 0.77, v: 0.27, shortLabel: 'Williamsburg', labelDy: -48 },
  les: { id: 'les', u: 0.38, v: 0.17, shortLabel: 'LES', labelDy: -24 },
  midtown: { id: 'midtown', u: 0.21, v: 0.40, shortLabel: 'Tribeca', labelDy: -24 },
  'brooklyn-heights': { id: 'brooklyn-heights', u: 0.79, v: 0.48, shortLabel: 'BK Heights', labelDy: 24 },
};

export function getRooftopAnchor(id: GlowRooftopId, mapTheme: ResolvedTheme): RooftopAnchor {
  return mapTheme === 'dark' ? NIGHT_ANCHORS[id] : DAY_ANCHORS[id];
}

export function getPaperMapAssetUrl(mapTheme: ResolvedTheme): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}maps/${mapTheme === 'dark' ? 'nyc-paper-night.webp' : 'nyc-paper-day.webp'}`;
}

function sampleQuad(p0: Vec2, p1: Vec2, p2: Vec2, steps = 32): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
      mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

function quadPointAt(p0: Vec2, p1: Vec2, p2: Vec2, t: number): Vec2 {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
    mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
  ];
}

function drawStarSparks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  count: number,
  color: string,
  seed: number,
  alpha: number,
  rotOffset = 0
) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const a = rotOffset + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const x0 = cx + Math.cos(a) * rInner;
    const y0 = cy + Math.sin(a) * rInner;
    const len = rOuter * (0.86 + rand() * 0.24);
    const x1 = cx + Math.cos(a) * len;
    const y1 = cy + Math.sin(a) * len;
    drawDryBrushStroke(ctx, [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], {
      width: 1.5,
      color,
      alpha,
      seed: seed + i * 7,
      bristles: 2,
      wobbleAmp: 0.25,
    });
  }
}

function drawPillLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  isDark: boolean,
  highlight: boolean,
  highlightTone: 'sage' | 'clay' = 'sage',
  cssW = 440
) {
  ctx.save();
  ctx.font = `${highlight ? '600' : '500'} 10.5px "Inter", "Noto Sans SC", -apple-system, sans-serif`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 13;
  const ph = 20;
  const cx = Math.max(pw / 2 + 10, Math.min(cssW - pw / 2 - 10, x));
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, y - ph / 2, pw, ph, 10);
  if (isDark) {
    ctx.fillStyle = highlight
      ? highlightTone === 'sage'
        ? 'rgba(24, 35, 27, 0.88)'
        : 'rgba(42, 26, 21, 0.88)'
      : 'rgba(20, 19, 17, 0.78)';
    ctx.strokeStyle = highlight ? 'rgba(244,242,236,0.24)' : 'rgba(244,242,236,0.14)';
  } else {
    ctx.fillStyle = highlight
      ? highlightTone === 'sage'
        ? 'rgba(232, 242, 234, 0.94)'
        : 'rgba(246, 231, 224, 0.94)'
      : 'rgba(250, 249, 245, 0.88)';
    ctx.strokeStyle = highlight ? 'rgba(20,20,19,0.16)' : 'rgba(20,20,19,0.1)';
  }
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = isDark
    ? highlight
      ? highlightTone === 'sage'
        ? '#D3ECDA'
        : '#F7C2AE'
      : '#F0ECE3'
    : highlight
      ? highlightTone === 'sage'
        ? '#2E4F35'
        : '#8A3C20'
      : '#262421';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + 0.5);
  ctx.restore();
}

const IMG_ASPECT = 864 / 1152; // 0.75 (exact 3:4)

/**
 * Computes cover-fit + zoom + clamped pan geometry so the paper diorama always fills
 * the viewport cleanly with zero exposed edges while keeping rooftop pins locked to pixels.
 */
export function getDioramaViewport(
  cssW: number,
  cssH: number,
  panX: number,
  panY: number,
  zoom = 1.04
) {
  const containerAspect = cssW / Math.max(1, cssH);
  let baseW: number;
  let baseH: number;
  if (containerAspect > IMG_ASPECT) {
    baseW = cssW;
    baseH = cssW / IMG_ASPECT;
  } else {
    baseH = cssH;
    baseW = cssH * IMG_ASPECT;
  }
  const drawW = baseW * zoom;
  const drawH = baseH * zoom;

  // Slightly favor upper-middle where Brooklyn Bridge & active rooftops live (leaving bottom for card)
  const defaultOffsetX = (cssW - drawW) * 0.5;
  const defaultOffsetY = Math.min(0, (cssH - drawH) * 0.22);

  const minX = cssW - drawW;
  const maxX = 0;
  const minY = cssH - drawH;
  const maxY = 0;

  const drawX = Math.max(minX, Math.min(maxX, defaultOffsetX + panX));
  const drawY = Math.max(minY, Math.min(maxY, defaultOffsetY + panY));

  const clampedPanX = drawX - defaultOffsetX;
  const clampedPanY = drawY - defaultOffsetY;

  return { drawX, drawY, drawW, drawH, clampedPanX, clampedPanY };
}

export function anchorToCanvasPx(
  id: GlowRooftopId,
  mapTheme: ResolvedTheme,
  vp: ReturnType<typeof getDioramaViewport>
): Vec2 {
  const a = getRooftopAnchor(id, mapTheme);
  return [vp.drawX + a.u * vp.drawW, vp.drawY + a.v * vp.drawH];
}

export function hitTestRooftop(
  cssX: number,
  cssY: number,
  cssW: number,
  cssH: number,
  panX: number,
  panY: number,
  zoom: number,
  mapTheme: ResolvedTheme,
  beacons: GlowBeacon[]
): GlowBeacon | null {
  const vp = getDioramaViewport(cssW, cssH, panX, panY, zoom);
  let best: GlowBeacon | null = null;
  let bestDist = 34; // generous finger hit radius in CSS pixels
  for (const b of beacons) {
    const [px, py] = anchorToCanvasPx(b.rooftopId, mapTheme, vp);
    const d = Math.hypot(cssX - px, cssY - py);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

/**
 * Approved Concept V1 (Midnight Handmade Paper Diorama) + V4 (Daylight Cut-Paper Relief NYC):
 * Renders the full-bleed fine-art NYC paper diorama with unified 60fps interactive overlay:
 * - Real-time rising 7Hz dry-brush smoke on ignited rooftops
 * - Breathing sage dry-brush stars on pausing rooftops
 * - Animated cross-bridge dotted arc with patrolling spark & live ripple star flights
 */
export function renderRiverfrontScene(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  opts: {
    nowMs: number;
    mapTheme: ResolvedTheme;
    backdropImg: HTMLImageElement | null;
    imageFade: number;
    beacons: GlowBeacon[];
    selectedBeaconId: string | null;
    panX: number;
    panY: number;
    zoom: number;
    flights: RippleFlight[];
    reducedMotion?: boolean;
    hideOwnDistrict?: boolean;
  }
) {
  const {
    nowMs,
    mapTheme,
    backdropImg,
    imageFade,
    beacons,
    selectedBeaconId,
    panX,
    panY,
    zoom,
    flights,
    reducedMotion = false,
    hideOwnDistrict = false,
  } = opts;

  const isDark = mapTheme === 'dark';
  const tSec = nowMs / 1000;
  const boilStep = reducedMotion ? 0 : Math.floor(nowMs / 155) % 3;
  const vp = getDioramaViewport(cssW, cssH, panX, panY, zoom);

  ctx.save();
  ctx.scale(dpr, dpr);

  // Base archival paper tone while artwork fades in
  ctx.fillStyle = isDark ? '#161514' : '#ECE7DC';
  ctx.fillRect(0, 0, cssW, cssH);

  // 1. Full-bleed V1 / V4 Fine-Art NYC Handmade Paper Diorama
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, imageFade));
    ctx.drawImage(backdropImg, vp.drawX, vp.drawY, vp.drawW, vp.drawH);
    ctx.restore();
  }

  const emberCol = '#D97757';
  const sageCol = isDark ? '#8AB393' : '#537A5B';
  const sageLight = isDark ? '#CDE7D2' : '#3E6346';
  const ashCol = isDark ? '#A59E93' : '#857E73';
  const selfInk = isDark ? '#FAF9F5' : '#141413';
  const selfCore = isDark ? '#151413' : '#FAF9F5';
  const smokeCol = isDark ? '#F1EBE1' : '#3B3732';

  const selfPt = anchorToCanvasPx('west-village', mapTheme, vp);
  const selectedBeacon = beacons.find((b) => b.id === selectedBeaconId) ?? null;

  // 2. Active cross-bridge companion arc from You -> Selected rooftop
  if (selectedBeacon && selectedBeacon.rooftopId !== 'west-village') {
    const destPt = anchorToCanvasPx(selectedBeacon.rooftopId, mapTheme, vp);
    const arcLift = Math.max(46, Math.hypot(destPt[0] - selfPt[0], destPt[1] - selfPt[1]) * 0.28);
    const ctrl: Vec2 = [(selfPt[0] + destPt[0]) * 0.5, Math.min(selfPt[1], destPt[1]) - arcLift];
    const arcPts = sampleQuad(selfPt, ctrl, destPt, 34);
    const arcColor =
      selectedBeacon.status === 'pausing'
        ? isDark
          ? '#9AC5A3'
          : '#497052'
        : isDark
          ? '#EC9F84'
          : '#C15F3C';

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = reducedMotion ? 0 : -tSec * 14;
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 2.0;
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.85)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    arcPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.restore();

    // Gentle patrolling spark gliding silently along the bridge arc
    if (!reducedMotion) {
      const glideT = (tSec * 0.22) % 1;
      const gPt = quadPointAt(selfPt, ctrl, destPt, glideT);
      ctx.save();
      ctx.globalAlpha = Math.sin(glideT * Math.PI) * 0.9;
      drawOrganicPebble(ctx, gPt[0], gPt[1], 5.2, 4.8, 0, arcColor, 10);
      drawOrganicPebble(ctx, gPt[0], gPt[1], 2.4, 2.2, 0, '#FAF9F5', 11);
      ctx.restore();
    }
  }

  // 3. Your own rooftop anchor (Lower Manhattan / West Village)
  const ownBeacon = beacons.find((b) => b.isOwn);
  const selfSelected = Boolean(ownBeacon && ownBeacon.id === selectedBeaconId);
  const selfAnchor = getRooftopAnchor('west-village', mapTheme);

  ctx.save();
  ctx.globalAlpha = isDark ? 0.24 : 0.16;
  drawOrganicPebble(ctx, selfPt[0], selfPt[1], 14, 13.5, 0, selfInk, 20);
  ctx.restore();

  if (ownBeacon) {
    const ownCol = ownBeacon.status === 'pausing' ? sageCol : emberCol;
    if (ownBeacon.status === 'ignited') {
      const s1 = reducedMotion ? -5 : Math.sin(tSec * 1.9) * 5 - 3;
      const s2 = reducedMotion ? 5 : Math.cos(tSec * 1.5) * 6 + 3;
      drawDryBrushStroke(
        ctx,
        [
          [selfPt[0], selfPt[1] - 6],
          [selfPt[0] + s1, selfPt[1] - 19],
          [selfPt[0] + s2, selfPt[1] - 34],
          [selfPt[0] - 2, selfPt[1] - 46],
        ],
        { width: 2.0, color: smokeCol, alpha: 0.78, seed: 25 + boilStep, bristles: 2, wobbleAmp: 0.3 }
      );
    }
    if (selfSelected) {
      drawStarSparks(ctx, selfPt[0], selfPt[1], 11, 22, 7, ownCol, 28, 0.92, tSec * 0.1);
    }
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 7.5, 7.2, 0.1, ownCol, 21);
    drawOrganicPebble(ctx, selfPt[0] + 1, selfPt[1] - 1, 2.6, 2.4, 0, '#FAF9F5', 22);
  } else {
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 6.8, 6.5, 0, selfInk, 21);
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 2.7, 2.5, 0, selfCore, 22);
  }
  drawPillLabel(
    ctx,
    selfPt[0],
    selfPt[1] + (selfAnchor.labelDy ?? 24),
    hideOwnDistrict ? '你 · 远方' : selfAnchor.shortLabel,
    isDark,
    selfSelected,
    ownBeacon?.status === 'pausing' ? 'sage' : 'clay',
    cssW
  );

  // 4. Other NYC rooftops (live smoke, breathing sage stars, quiet 24h afterglows)
  beacons.forEach((b, idx) => {
    if (b.isOwn) return;
    const anchor = getRooftopAnchor(b.rooftopId, mapTheme);
    const [x, y] = anchorToCanvasPx(b.rooftopId, mapTheme, vp);
    const isSel = b.id === selectedBeaconId;
    const pulse = reducedMotion ? 0 : Math.sin(tSec * 2.2 + idx * 1.35);

    if (b.status === 'afterglow') {
      const r = isSel ? 7 : 4.8;
      ctx.save();
      ctx.globalAlpha = isSel ? 0.34 : 0.2;
      drawOrganicPebble(ctx, x, y, r * 2.2, r * 2.1, 0, ashCol, 40 + idx);
      ctx.restore();
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = selfInk;
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawOrganicPebble(ctx, x, y, r, r * 0.94, 0.2, ashCol, 45 + idx);
      if (isSel) {
        drawPillLabel(ctx, x + (anchor.labelDx ?? 0), y + (anchor.labelDy ?? -26), `${anchor.shortLabel} · 余温`, isDark, true, 'clay', cssW);
      }
      return;
    }

    const col = b.status === 'pausing' ? sageCol : emberCol;
    const r = isSel ? 8.8 : 6.4;

    // Soft matte halo
    ctx.save();
    ctx.globalAlpha = isSel ? 0.34 + pulse * 0.05 : 0.24 + pulse * 0.04;
    drawOrganicPebble(ctx, x, y, r * 2.5, r * 2.4, 0, col, 50 + idx);
    ctx.restore();

    if (b.status === 'ignited') {
      const sw1 = reducedMotion ? -5 : Math.sin(tSec * 1.9 + idx) * 6 - 3;
      const sw2 = reducedMotion ? 5 : Math.cos(tSec * 1.5 + idx) * 6 + 3;
      const sw3 = reducedMotion ? -2 : Math.sin(tSec * 1.2 + idx + 1) * 5;
      drawDryBrushStroke(
        ctx,
        [
          [x, y - 6],
          [x + sw1, y - 19],
          [x + sw2, y - 34],
          [x + sw3, y - 47],
        ],
        {
          width: isSel ? 2.3 : 1.8,
          color: smokeCol,
          alpha: isSel ? 0.85 : 0.65,
          seed: 70 + idx * 5 + boilStep,
          bristles: 2,
          wobbleAmp: 0.3,
        }
      );
    }

    if (isSel) {
      drawStarSparks(
        ctx,
        x,
        y,
        r + 5,
        r + 17 + pulse * 1.8,
        7,
        b.status === 'pausing' ? sageLight : isDark ? '#F5B59C' : '#C15F3C',
        90 + idx * 11,
        0.94,
        reducedMotion ? 0 : tSec * 0.08
      );
      ctx.save();
      ctx.strokeStyle = selfInk;
      ctx.globalAlpha = 0.86;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(x, y, r + 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (b.status === 'pausing') {
      drawStarSparks(ctx, x, y, r + 3.5, r + 11 + pulse * 1.4, 5, sageLight, 110 + idx * 7, 0.72);
    }

    drawOrganicPebble(ctx, x, y, r, r * 0.94, 0.1, col, 60 + idx);
    drawOrganicPebble(ctx, x + 1.2, y - 1.2, r * 0.35, r * 0.33, 0, '#FAF9F5', 65 + idx);

    const lblText = isSel && b.status === 'pausing' ? `${anchor.shortLabel} · 静候` : anchor.shortLabel;
    drawPillLabel(
      ctx,
      x + (anchor.labelDx ?? 0),
      y + (anchor.labelDy ?? -28),
      lblText,
      isDark,
      isSel,
      b.status === 'pausing' ? 'sage' : 'clay',
      cssW
    );
  });

  // 5. Active cross-bridge companion star flights & landing dry-brush bloom!
  for (const f of flights) {
    const elapsed = nowMs - f.startedAtMs;
    if (elapsed < 0 || elapsed > f.durationMs + 1150) continue;
    const fromPt = anchorToCanvasPx(f.fromId, mapTheme, vp);
    const toPt = anchorToCanvasPx(f.toId, mapTheme, vp);
    const lift = Math.max(48, Math.hypot(toPt[0] - fromPt[0], toPt[1] - fromPt[1]) * 0.3);
    const ctrl: Vec2 = [(fromPt[0] + toPt[0]) * 0.5, Math.min(fromPt[1], toPt[1]) - lift];

    if (elapsed <= f.durationMs) {
      const p = elapsed / f.durationMs;
      const eased = 1 - Math.pow(1 - p, 2.3);
      const pos = quadPointAt(fromPt, ctrl, toPt, eased);

      for (let k = 1; k <= 5; k++) {
        const tp = Math.max(0, eased - k * 0.036);
        const tailPos = quadPointAt(fromPt, ctrl, toPt, tp);
        ctx.save();
        ctx.globalAlpha = (1 - k / 6) * 0.62;
        drawOrganicPebble(ctx, tailPos[0], tailPos[1], 4.6 - k * 0.55, 4.2 - k * 0.5, 0, f.color, 1100 + k);
        ctx.restore();
      }
      drawOrganicPebble(ctx, pos[0], pos[1], 6.4, 6.0, 0, f.color, 1110);
      drawOrganicPebble(ctx, pos[0], pos[1], 2.8, 2.6, 0, '#FAF9F5', 1111);
    } else {
      const lp = Math.min(1, (elapsed - f.durationMs) / 1150);
      const easeOut = 1 - Math.pow(1 - lp, 3);
      const fade = 1 - lp;
      ctx.save();
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = fade * 0.88;
      ctx.lineWidth = 2.2 * (1 - lp * 0.4);
      ctx.beginPath();
      ctx.arc(toPt[0], toPt[1], 10 + easeOut * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawStarSparks(
        ctx,
        toPt[0],
        toPt[1],
        10 + easeOut * 14,
        22 + easeOut * 28,
        7,
        f.color,
        1120,
        fade * 0.92,
        easeOut * 0.35
      );
    }
  }

  ctx.restore();
}
