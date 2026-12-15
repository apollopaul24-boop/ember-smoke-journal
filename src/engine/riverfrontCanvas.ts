import type { ResolvedTheme } from '../types/ember';
import type { GlowBeacon, GlowRooftopId } from './glowService';
import { drawDryBrushStroke, drawOrganicPebble, mulberry32, type Vec2 } from './dryBrush';

export interface RooftopAnchor {
  id: GlowRooftopId;
  /** Unified V1 normalized [0..1, 0..1] coordinate shared 1:1 by both V1 Night and V1 Daylight */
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
  emoji?: string;
  startedAtMs: number;
  durationMs: number;
}

/**
 * Single unified V1 rooftop anchor table (864x1152) shared identically across both
 * V1 Midnight (nyc-paper-night.webp) and V1 Daylight (nyc-paper-day.webp) so toggling
 * Day/Night shifts sunlight across the exact same buildings with zero layout jump.
 */
const V1_ANCHORS: Record<GlowRooftopId, RooftopAnchor> = {
  'west-village': { id: 'west-village', u: 0.25, v: 0.55, shortLabel: '你 · 下城', labelDy: 24 },
  dumbo: { id: 'dumbo', u: 0.76, v: 0.48, shortLabel: 'DUMBO', labelDy: -26 },
  soho: { id: 'soho', u: 0.54, v: 0.25, shortLabel: 'SoHo', labelDy: -50 },
  williamsburg: { id: 'williamsburg', u: 0.78, v: 0.32, shortLabel: 'Williamsburg', labelDy: -48 },
  les: { id: 'les', u: 0.65, v: 0.19, shortLabel: 'LES', labelDy: -24 },
  midtown: { id: 'midtown', u: 0.26, v: 0.24, shortLabel: 'FiDi', labelDy: -24 },
  'brooklyn-heights': { id: 'brooklyn-heights', u: 0.77, v: 0.62, shortLabel: 'BK Heights', labelDy: 24 },
};

export function getRooftopAnchor(id: GlowRooftopId): RooftopAnchor {
  return V1_ANCHORS[id];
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
        ? 'rgba(24, 35, 27, 0.9)'
        : 'rgba(42, 26, 21, 0.9)'
      : 'rgba(20, 19, 17, 0.78)';
    ctx.strokeStyle = highlight ? 'rgba(244,242,236,0.26)' : 'rgba(244,242,236,0.14)';
  } else {
    ctx.fillStyle = highlight
      ? highlightTone === 'sage'
        ? 'rgba(232, 242, 234, 0.95)'
        : 'rgba(246, 231, 224, 0.95)'
      : 'rgba(250, 249, 245, 0.9)';
    ctx.strokeStyle = highlight ? 'rgba(20,20,19,0.18)' : 'rgba(20,20,19,0.1)';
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
export const MIN_DIORAMA_ZOOM = 1.0;
export const MAX_DIORAMA_ZOOM = 2.8;

export function getDioramaViewport(
  cssW: number,
  cssH: number,
  panX: number,
  panY: number,
  zoom = 1.04
) {
  const safeZoom = Math.max(MIN_DIORAMA_ZOOM, Math.min(MAX_DIORAMA_ZOOM, zoom));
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
  const drawW = baseW * safeZoom;
  const drawH = baseH * safeZoom;

  const defaultOffsetX = (cssW - drawW) * 0.5;
  // Wide fullscreen centers around Brooklyn Bridge (0.40); tall mobile leaves room for bottom dock (0.22)
  const verticalAnchor = containerAspect > 1.05 ? 0.4 : 0.22;
  const defaultOffsetY = Math.min(0, (cssH - drawH) * verticalAnchor);

  const minX = cssW - drawW;
  const maxX = 0;
  const minY = cssH - drawH;
  const maxY = 0;

  const drawX = Math.max(minX, Math.min(maxX, defaultOffsetX + panX));
  const drawY = Math.max(minY, Math.min(maxY, defaultOffsetY + panY));

  const clampedPanX = drawX - defaultOffsetX;
  const clampedPanY = drawY - defaultOffsetY;

  return { drawX, drawY, drawW, drawH, clampedPanX, clampedPanY, zoom: safeZoom };
}

/**
 * Computes new pan offsets so zooming from `fromZoom` to `toZoom` stays anchored
 * smoothly around focal point `(focalX, focalY)` in CSS pixels.
 */
export function computeZoomAnchoredPan(
  focalX: number,
  focalY: number,
  cssW: number,
  cssH: number,
  panX: number,
  panY: number,
  fromZoom: number,
  toZoom: number
): { panX: number; panY: number; zoom: number } {
  const clampedTo = Math.max(MIN_DIORAMA_ZOOM, Math.min(MAX_DIORAMA_ZOOM, toZoom));
  const curVp = getDioramaViewport(cssW, cssH, panX, panY, fromZoom);
  // Normalized map coordinate currently under the focal point
  const u = (focalX - curVp.drawX) / Math.max(1, curVp.drawW);
  const v = (focalY - curVp.drawY) / Math.max(1, curVp.drawH);

  const zeroNextVp = getDioramaViewport(cssW, cssH, 0, 0, clampedTo);
  const desiredDrawX = focalX - u * zeroNextVp.drawW;
  const desiredDrawY = focalY - v * zeroNextVp.drawH;

  const nextVp = getDioramaViewport(
    cssW,
    cssH,
    desiredDrawX - zeroNextVp.drawX,
    desiredDrawY - zeroNextVp.drawY,
    clampedTo
  );
  return { panX: nextVp.clampedPanX, panY: nextVp.clampedPanY, zoom: nextVp.zoom };
}

export function anchorToCanvasPx(
  id: GlowRooftopId,
  vp: ReturnType<typeof getDioramaViewport>
): Vec2 {
  const a = getRooftopAnchor(id);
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
  beacons: GlowBeacon[]
): GlowBeacon | null {
  const vp = getDioramaViewport(cssW, cssH, panX, panY, zoom);
  let best: GlowBeacon | null = null;
  let bestDist = 34;
  for (const b of beacons) {
    if (b.isOwn) continue;
    const [px, py] = anchorToCanvasPx(b.rooftopId, vp);
    const d = Math.hypot(cssX - px, cssY - py);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

/**
 * Unified V1 Handmade Paper NYC Diorama (Midnight & Exact Pixel-Aligned Daylight Twin):
 * Renders the full-bleed V1 paper diorama with unified 60fps interactive overlay:
 * - Rising 7Hz dry-brush smoke on ignited rooftops & breathing sage stars on pausing rooftops
 * - Emoji-carrying cross-bridge Star flights for mutual handshake knocks and replies
 * - Luminous connected bridge arcs once both sides exchange Emojis and unlock chat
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

  ctx.fillStyle = isDark ? '#161514' : '#ECE7DC';
  ctx.fillRect(0, 0, cssW, cssH);

  // 1. Unified V1 Midnight / V1 Daylight Paper Diorama Backdrop
  if (backdropImg && backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, imageFade));
    ctx.drawImage(backdropImg, vp.drawX, vp.drawY, vp.drawW, vp.drawH);
    ctx.restore();
  }

  const emberCol = '#D97757';
  const sageCol = isDark ? '#8AB393' : '#537A5B';
  const sageLight = isDark ? '#CDE7D2' : '#3E6346';
  const selfInk = isDark ? '#FAF9F5' : '#141413';
  const selfCore = isDark ? '#151413' : '#FAF9F5';
  const smokeCol = isDark ? '#F1EBE1' : '#3B3732';

  const selfPt = anchorToCanvasPx('west-village', vp);
  const selectedBeacon = beacons.find((b) => b.id === selectedBeaconId && !b.isOwn) ?? null;

  // 2. Active bridge arc to selected rooftop (solid warm sheen when connected, dashed while idle/pending)
  if (selectedBeacon) {
    const destPt = anchorToCanvasPx(selectedBeacon.rooftopId, vp);
    const arcLift = Math.max(46, Math.hypot(destPt[0] - selfPt[0], destPt[1] - selfPt[1]) * 0.28);
    const ctrl: Vec2 = [(selfPt[0] + destPt[0]) * 0.5, Math.min(selfPt[1], destPt[1]) - arcLift];
    const arcPts = sampleQuad(selfPt, ctrl, destPt, 34);
    const isConnected = selectedBeacon.connection.stage === 'connected';
    const arcColor =
      selectedBeacon.status === 'pausing'
        ? isDark
          ? '#9AC5A3'
          : '#497052'
        : isDark
          ? '#EC9F84'
          : '#C15F3C';

    ctx.save();
    if (!isConnected) {
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = reducedMotion ? 0 : -tSec * 14;
    }
    ctx.strokeStyle = arcColor;
    ctx.globalAlpha = isConnected ? 0.92 : 0.72;
    ctx.lineWidth = isConnected ? 2.4 : 1.9;
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.85)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    arcPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.restore();

    if (!reducedMotion && (isConnected || selectedBeacon.connection.stage === 'pending')) {
      const glideT = (tSec * 0.26) % 1;
      const gPt = quadPointAt(selfPt, ctrl, destPt, glideT);
      ctx.save();
      ctx.globalAlpha = Math.sin(glideT * Math.PI) * 0.92;
      drawOrganicPebble(ctx, gPt[0], gPt[1], 5.2, 4.8, 0, arcColor, 10);
      drawOrganicPebble(ctx, gPt[0], gPt[1], 2.4, 2.2, 0, '#FAF9F5', 11);
      ctx.restore();
    }
  }

  // 3. Your own Lower Manhattan anchor rooftop
  const ownBeacon = beacons.find((b) => b.isOwn);
  const selfAnchor = getRooftopAnchor('west-village');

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
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 7.4, 7.1, 0.1, ownCol, 21);
    drawOrganicPebble(ctx, selfPt[0] + 1, selfPt[1] - 1, 2.6, 2.4, 0, '#FAF9F5', 22);
  } else {
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 6.8, 6.5, 0, selfInk, 21);
    drawOrganicPebble(ctx, selfPt[0], selfPt[1], 2.7, 2.5, 0, selfCore, 22);
  }
  if (selfPt[0] >= -12 && selfPt[0] <= cssW + 12 && selfPt[1] >= 48 && selfPt[1] <= cssH - 24) {
    drawPillLabel(
      ctx,
      selfPt[0],
      selfPt[1] + (selfAnchor.labelDy ?? 24),
      hideOwnDistrict ? '你 · 远方' : selfAnchor.shortLabel,
      isDark,
      false,
      'clay',
      cssW
    );
  }

  // 4. Same-city neighbor rooftops
  beacons.forEach((b, idx) => {
    if (b.isOwn) return;
    const anchor = getRooftopAnchor(b.rooftopId);
    const [x, y] = anchorToCanvasPx(b.rooftopId, vp);
    const isSel = b.id === selectedBeaconId;
    const isConnected = b.connection.stage === 'connected';
    const isPending = b.connection.stage === 'pending';
    const pulse = reducedMotion ? 0 : Math.sin(tSec * 2.2 + idx * 1.35);

    const col = b.status === 'pausing' ? sageCol : emberCol;
    const r = isSel ? 8.8 : 6.4;

    ctx.save();
    ctx.globalAlpha = isSel || isConnected ? 0.36 + pulse * 0.05 : 0.24 + pulse * 0.04;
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

    if (isSel || isConnected) {
      drawStarSparks(
        ctx,
        x,
        y,
        r + 5,
        r + 17 + pulse * 1.8,
        7,
        b.status === 'pausing' ? sageLight : isDark ? '#F5B59C' : '#C15F3C',
        90 + idx * 11,
        isSel ? 0.94 : 0.72,
        reducedMotion ? 0 : tSec * 0.08
      );
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = selfInk;
        ctx.globalAlpha = 0.86;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(x, y, r + 4.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (b.status === 'pausing') {
      drawStarSparks(ctx, x, y, r + 3.5, r + 11 + pulse * 1.4, 5, sageLight, 110 + idx * 7, 0.72);
    }

    drawOrganicPebble(ctx, x, y, r, r * 0.94, 0.1, col, 60 + idx);
    drawOrganicPebble(ctx, x + 1.2, y - 1.2, r * 0.35, r * 0.33, 0, '#FAF9F5', 65 + idx);

    const lblText = isConnected
      ? `${anchor.shortLabel} · ${b.connection.peerEmoji ?? '✦'}`
      : isPending
        ? `${anchor.shortLabel} · 等回灯`
        : isSel && b.status === 'pausing'
          ? `${anchor.shortLabel} · 静候`
          : anchor.shortLabel;

    if (x >= -12 && x <= cssW + 12 && y >= 54 && y <= cssH - 24) {
      drawPillLabel(
        ctx,
        x + (anchor.labelDx ?? 0),
        y + (anchor.labelDy ?? -28),
        lblText,
        isDark,
        isSel || isConnected,
        b.status === 'pausing' ? 'sage' : 'clay',
        cssW
      );
    }
  });

  // 5. Active emoji-carrying cross-bridge star flights & landing dry-brush bloom!
  for (const f of flights) {
    const elapsed = nowMs - f.startedAtMs;
    if (elapsed < 0 || elapsed > f.durationMs + 1150) continue;
    const fromPt = anchorToCanvasPx(f.fromId, vp);
    const toPt = anchorToCanvasPx(f.toId, vp);
    const lift = Math.max(52, Math.hypot(toPt[0] - fromPt[0], toPt[1] - fromPt[1]) * 0.32);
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
      drawOrganicPebble(ctx, pos[0], pos[1], 8.5, 8.0, 0, f.color, 1110);
      drawOrganicPebble(ctx, pos[0], pos[1], 3.2, 3.0, 0, '#FAF9F5', 1111);

      // Floating emoji carried by the star across the Brooklyn Bridge!
      if (f.emoji) {
        ctx.save();
        ctx.font = '16px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.emoji, pos[0], pos[1] - 18);
        ctx.restore();
      }
    } else {
      const lp = Math.min(1, (elapsed - f.durationMs) / 1150);
      const easeOut = 1 - Math.pow(1 - lp, 3);
      const fade = 1 - lp;
      ctx.save();
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = fade * 0.88;
      ctx.lineWidth = 2.2 * (1 - lp * 0.4);
      ctx.beginPath();
      ctx.arc(toPt[0], toPt[1], 10 + easeOut * 36, 0, Math.PI * 2);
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
