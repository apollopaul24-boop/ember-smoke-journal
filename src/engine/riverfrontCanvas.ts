import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import type { GlowBeacon, GlowRooftopId } from './glowService';
import {
  drawDryBrushStroke,
  drawOrganicPebble,
  drawPaperCutPoly,
  mulberry32,
  type Vec2,
} from './dryBrush';

export interface RooftopAnchor {
  id: GlowRooftopId;
  /** Logical coordinate inside 680x680 virtual scene */
  x: number;
  y: number;
  shortLabel: string;
}

export interface RippleFlight {
  from: Vec2;
  to: Vec2;
  color: string;
  startedAtMs: number;
  durationMs: number;
}

interface IsoBuildingSpec {
  id?: GlowRooftopId;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  windows: number;
  seed: number;
  spire?: boolean;
  shortLabel?: string;
}

const SCENE_W = 680;
const SCENE_H = 620;

const MANHATTAN_BUILDINGS: IsoBuildingSpec[] = [
  { id: 'midtown', x: 64, y: 262, w: 38, d: 30, h: 132, windows: 7, seed: 901, spire: true, shortLabel: 'Midtown' },
  { x: 132, y: 282, w: 42, d: 32, h: 92, windows: 5, seed: 903 },
  { id: 'les', x: 198, y: 308, w: 46, d: 34, h: 72, windows: 4, seed: 904, shortLabel: 'LES' },
  { id: 'soho', x: 118, y: 394, w: 58, d: 42, h: 56, windows: 6, seed: 905, shortLabel: 'SoHo' },
  { id: 'west-village', x: 44, y: 468, w: 56, d: 44, h: 46, windows: 4, seed: 906, shortLabel: '你 · 西村' },
  { x: 170, y: 472, w: 50, d: 38, h: 42, windows: 3, seed: 907 },
  { x: 90, y: 566, w: 64, d: 46, h: 34, windows: 3, seed: 908 },
];

const BROOKLYN_BUILDINGS: IsoBuildingSpec[] = [
  { id: 'williamsburg', x: 486, y: 292, w: 56, d: 40, h: 46, windows: 5, seed: 910, shortLabel: 'Williamsburg' },
  { x: 566, y: 342, w: 56, d: 40, h: 40, windows: 4, seed: 911 },
  { id: 'dumbo', x: 448, y: 442, w: 66, d: 46, h: 50, windows: 6, seed: 912, shortLabel: 'DUMBO' },
  { x: 546, y: 508, w: 60, d: 44, h: 36, windows: 3, seed: 913 },
  { id: 'brooklyn-heights', x: 414, y: 578, w: 64, d: 46, h: 32, windows: 3, seed: 914, shortLabel: 'BK Heights' },
];

function roofCenterOf(b: IsoBuildingSpec): Vec2 {
  return [b.x + (b.w + b.d) * 0.5, b.y - b.h + (b.d * 0.32 - b.w * 0.35) * 0.5];
}

export const ROOFTOP_ANCHORS: Record<GlowRooftopId, RooftopAnchor> = (() => {
  const map = {} as Record<GlowRooftopId, RooftopAnchor>;
  for (const b of [...MANHATTAN_BUILDINGS, ...BROOKLYN_BUILDINGS]) {
    if (!b.id) continue;
    const [x, y] = roofCenterOf(b);
    map[b.id] = { id: b.id, x, y, shortLabel: b.shortLabel ?? b.id };
  }
  return map;
})();

function sampleQuad(p0: Vec2, p1: Vec2, p2: Vec2, steps = 28): Vec2[] {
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

function drawPolygonWithStroke(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  fill: string,
  stroke?: string,
  lineWidth = 1.2
) {
  drawPaperCutPoly(ctx, pts, fill);
  if (!stroke) return;
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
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
      width: 2.0,
      color,
      alpha,
      seed: seed + i * 7,
      bristles: 2,
      wobbleAmp: 0.35,
    });
  }
}

export function getRiverfrontTransform(cssW: number, cssH: number, panX: number) {
  const scale = Math.max(cssW / SCENE_W, cssH / SCENE_H);
  const drawW = SCENE_W * scale;
  const drawH = SCENE_H * scale;
  const maxPan = Math.max(42, (drawW - cssW) * 0.5 + 34);
  const clampedPan = Math.max(-maxPan, Math.min(maxPan, panX));
  const offsetX = (cssW - drawW) * 0.5 + clampedPan;
  const offsetY = (cssH - drawH) * 0.5;
  return { scale, offsetX, offsetY, maxPan, clampedPan };
}

/**
 * Hit-tests pointer coordinates (in CSS pixels relative to canvas) against all active beacons.
 */
export function hitTestRooftop(
  cssX: number,
  cssY: number,
  cssW: number,
  cssH: number,
  panX: number,
  beacons: GlowBeacon[]
): GlowBeacon | null {
  const { scale, offsetX, offsetY } = getRiverfrontTransform(cssW, cssH, panX);
  const sx = (cssX - offsetX) / scale;
  const sy = (cssY - offsetY) / scale;

  let best: GlowBeacon | null = null;
  let bestDist = 48; // generous touch hit target in virtual scene coords
  for (const b of beacons) {
    const anchor = ROOFTOP_ANCHORS[b.rooftopId];
    if (!anchor) continue;
    const dist = Math.hypot(sx - anchor.x, sy - anchor.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return best;
}

/**
 * Approved Concept A4 ("立体折纸河岸微缩城" — Isometric Pop-Up Paper NYC Riverfront):
 * Real-time animated hand-cut Lower Manhattan + East River + Brooklyn Bridge + Brooklyn rooftops
 * with rising 7Hz dry-brush smoke on ignited roofs, pulsing sage stars on pausing roofs,
 * and cross-bridge companion star flights. Fully synced to Day/Night & all 4 palettes.
 */
export function renderRiverfrontScene(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  opts: {
    nowMs: number;
    theme: ResolvedTheme;
    palette: ThemePaletteDefinition;
    beacons: GlowBeacon[];
    selectedBeaconId: string | null;
    panX: number;
    flights: RippleFlight[];
    reducedMotion?: boolean;
    hideOwnDistrict?: boolean;
  }
) {
  const {
    nowMs,
    theme,
    palette,
    beacons,
    selectedBeaconId,
    panX,
    flights,
    reducedMotion = false,
    hideOwnDistrict = false,
  } = opts;

  const isDark = theme === 'dark';
  const c = palette.colors;
  const tSec = nowMs / 1000;
  const boilStep = reducedMotion ? 0 : Math.floor(nowMs / 150) % 3;

  // Cohesive theme-aware material palette (matte warm paper by day, obsidian charcoal by night)
  const skyBg = isDark ? '#1A1918' : '#EDE9DF';
  const riverBg = isDark ? '#121110' : '#DED9CC';
  const bankBg = isDark ? '#23211F' : '#F6F4EC';
  const bankStroke = isDark ? 'rgba(244,242,236,0.11)' : 'rgba(110,104,95,0.22)';

  const bTop = isDark ? '#3D3934' : '#FAF9F5';
  const bLeft = isDark ? '#312E2A' : '#EDE9DF';
  const bRight = isDark ? '#272421' : '#E3DEC9';
  const bStroke = isDark ? 'rgba(244,242,236,0.09)' : 'rgba(98,92,82,0.22)';
  const winGlow = isDark ? 'rgba(236, 198, 146, 0.36)' : 'rgba(148, 134, 114, 0.25)';

  const bridgeDeckCol = isDark ? '#9E978B' : '#6F685E';
  const bridgeTowerFill = isDark ? '#49443E' : '#DDD7C9';
  const bridgeCableCol = isDark ? '#B8B1A5' : '#857E73';

  const emberCol = '#D97757'; // Sacred warm ember invariant
  const sageCol = isDark ? '#88AD8F' : '#5F8266';
  const sageLight = isDark ? '#C5E1CA' : '#4C6E53';
  const ashCol = isDark ? '#9E978C' : '#968F84';
  const selfInk = isDark ? '#F4F2EC' : '#141413';
  const selfCore = isDark ? '#1A1918' : '#FAF9F5';
  const labelMuted = isDark ? '#B9B2A7' : '#655F56';
  const labelActive = isDark ? '#F4F2EC' : '#1F1E1D';
  const smokeCol = isDark ? '#E7DFD3' : '#6F6A62';

  const { scale, offsetX, offsetY } = getRiverfrontTransform(cssW, cssH, panX);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = skyBg;
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // 1. Ambient night stars or soft paper sky horizon lines
  const starRand = mulberry32(888);
  if (isDark) {
    for (let i = 0; i < 24; i++) {
      const sx = 20 + starRand() * (SCENE_W - 40);
      const sy = 18 + starRand() * 168;
      const tw = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(tSec * (1.2 + (i % 4) * 0.4) + i);
      drawOrganicPebble(ctx, sx, sy, 1.8, 1.8, 0, '#B5AEA2', 800 + i);
      ctx.save();
      ctx.globalAlpha = 0.26 * tw;
      ctx.fillStyle = '#F4F2EC';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    drawDryBrushStroke(ctx, [[46, 86], [190, 78], [340, 88]], {
      width: 1.5,
      color: '#B5AEA2',
      alpha: 0.28,
      seed: 801,
      bristles: 2,
    });
    drawDryBrushStroke(ctx, [[420, 62], [540, 56], [634, 66]], {
      width: 1.4,
      color: '#B5AEA2',
      alpha: 0.24,
      seed: 802,
      bristles: 2,
    });
  }

  // 2. East River diagonal channel + gentle drifting dry-brush water ripples
  drawPaperCutPoly(
    ctx,
    [
      [352, 178],
      [476, 178],
      [372, SCENE_H + 40],
      [182, SCENE_H + 40],
    ],
    riverBg
  );
  const drift = reducedMotion ? 0 : (tSec * 8) % 36;
  for (let i = 0; i < 12; i++) {
    const ry = 206 + i * 36 + drift;
    const progress = (ry - 178) / (SCENE_H - 150);
    const rx = 412 - progress * 136;
    drawDryBrushStroke(ctx, [[rx - 28, ry], [rx + 28, ry + 1.5]], {
      width: 1.3,
      color: isDark ? '#706A61' : '#AAA396',
      alpha: 0.22,
      seed: 820 + i,
      bristles: 1,
    });
  }

  // 3. Lower Manhattan (left bank) & Brooklyn (right bank) matte paper grounds
  drawPolygonWithStroke(
    ctx,
    [
      [-60, 192],
      [356, 192],
      [196, SCENE_H + 40],
      [-60, SCENE_H + 40],
    ],
    bankBg,
    bankStroke,
    1.5
  );
  drawPolygonWithStroke(
    ctx,
    [
      [468, 192],
      [SCENE_W + 60, 192],
      [SCENE_W + 60, SCENE_H + 40],
      [368, SCENE_H + 40],
    ],
    bankBg,
    bankStroke,
    1.5
  );

  // 4. Hand-cut isometric paper buildings
  const drawBuilding = (b: IsoBuildingSpec) => {
    const { x, y, w, d, h, windows, seed, spire } = b;
    const top: Vec2[] = [
      [x, y - h],
      [x + w, y - h - w * 0.35],
      [x + w + d, y - h - w * 0.35 + d * 0.32],
      [x + d, y - h + d * 0.32],
    ];
    const left: Vec2[] = [
      [x, y - h],
      [x + d, y - h + d * 0.32],
      [x + d, y + d * 0.32],
      [x, y],
    ];
    const right: Vec2[] = [
      [x + d, y - h + d * 0.32],
      [x + w + d, y - h - w * 0.35 + d * 0.32],
      [x + w + d, y - w * 0.35 + d * 0.32],
      [x + d, y + d * 0.32],
    ];
    drawPolygonWithStroke(ctx, left, bLeft, bStroke, 1.1);
    drawPolygonWithStroke(ctx, right, bRight, bStroke, 1.1);
    drawPolygonWithStroke(ctx, top, bTop, bStroke, 1.15);

    if (windows > 0) {
      const r2 = mulberry32(seed);
      ctx.save();
      ctx.fillStyle = winGlow;
      for (let i = 0; i < windows; i++) {
        const wy = y - h + 13 + r2() * Math.max(10, h - 22);
        const wx = x + d + 6 + r2() * Math.max(8, w - 12);
        ctx.fillRect(wx, wy, 4.2, 3.2);
      }
      ctx.restore();
    }

    if (spire) {
      const rc = roofCenterOf(b);
      drawDryBrushStroke(ctx, [rc, [rc[0], rc[1] - 40]], {
        width: 2.0,
        color: isDark ? '#9E978B' : '#7D766C',
        alpha: 0.62,
        seed: 902,
        bristles: 1,
      });
    }
  };

  MANHATTAN_BUILDINGS.forEach(drawBuilding);
  BROOKLYN_BUILDINGS.forEach(drawBuilding);

  // 5. Hand-drawn Brooklyn Bridge (two Gothic stone towers + catenary cables)
  const brLeft: Vec2 = [214, 444];
  const brRight: Vec2 = [462, 422];
  drawDryBrushStroke(ctx, [brLeft, [338, 422], brRight], {
    width: 3.4,
    color: bridgeDeckCol,
    alpha: 0.72,
    seed: 920,
    bristles: 2,
  });
  const towers: Vec2[] = [
    [278, 432],
    [404, 420],
  ];
  towers.forEach(([tx, ty]) => {
    drawPolygonWithStroke(
      ctx,
      [
        [tx - 8, ty + 14],
        [tx + 8, ty + 14],
        [tx + 6, ty - 40],
        [tx - 6, ty - 40],
      ],
      bridgeTowerFill,
      bStroke,
      1.2
    );
  });
  const cat1 = sampleQuad(brLeft, [248, 424], [278, 392], 14);
  const cat2 = sampleQuad([278, 392], [341, 430], [404, 382], 18);
  const cat3 = sampleQuad([404, 382], [434, 412], brRight, 14);
  [cat1, cat2, cat3].forEach((pts, i) => {
    drawDryBrushStroke(ctx, pts, {
      width: 1.5,
      color: bridgeCableCol,
      alpha: 0.56,
      seed: 925 + i,
      bristles: 1,
    });
  });

  // 6. Selected connection arc leaping gracefully over Brooklyn Bridge
  const selfAnchor = ROOFTOP_ANCHORS['west-village'];
  const selectedBeacon = beacons.find((b) => b.id === selectedBeaconId) ?? null;
  if (selectedBeacon && selectedBeacon.rooftopId !== 'west-village') {
    const dest = ROOFTOP_ANCHORS[selectedBeacon.rooftopId];
    if (dest) {
      const fromPt: Vec2 = [selfAnchor.x, selfAnchor.y];
      const toPt: Vec2 = [dest.x, dest.y];
      const ctrl: Vec2 = [(fromPt[0] + toPt[0]) * 0.5, Math.min(fromPt[1], toPt[1]) - 118];
      const arcPts = sampleQuad(fromPt, ctrl, toPt, 30);
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = reducedMotion ? 0 : -tSec * 18;
      ctx.strokeStyle =
        selectedBeacon.status === 'pausing'
          ? isDark
            ? 'rgba(154, 194, 161, 0.72)'
            : 'rgba(84, 122, 92, 0.65)'
          : isDark
            ? 'rgba(232, 148, 120, 0.68)'
            : 'rgba(193, 95, 60, 0.62)';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      arcPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. Your own anchor rooftop (West Village)
  const ownBeacon = beacons.find((b) => b.isOwn);
  const selfSelected = ownBeacon && ownBeacon.id === selectedBeaconId;
  drawOrganicPebble(ctx, selfAnchor.x, selfAnchor.y, 15, 14, 0, selfInk, 940);
  ctx.save();
  ctx.globalAlpha = isDark ? 0.16 : 0.1;
  ctx.fillStyle = selfInk;
  ctx.beginPath();
  ctx.arc(selfAnchor.x, selfAnchor.y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (ownBeacon) {
    const ownCol = ownBeacon.status === 'pausing' ? sageCol : emberCol;
    if (selfSelected) {
      drawStarSparks(ctx, selfAnchor.x, selfAnchor.y, 15, 28, 7, ownCol, 943, 0.85, tSec * 0.12);
    }
    drawOrganicPebble(ctx, selfAnchor.x, selfAnchor.y, 9.5, 9, 0.1, ownCol, 941);
    drawOrganicPebble(ctx, selfAnchor.x + 1, selfAnchor.y - 1, 3.2, 3, 0, '#FAF9F5', 942);
  } else {
    drawOrganicPebble(ctx, selfAnchor.x, selfAnchor.y, 8, 7.6, 0, selfInk, 941);
    drawOrganicPebble(ctx, selfAnchor.x, selfAnchor.y, 3.2, 3, 0, selfCore, 942);
  }
  ctx.fillStyle = labelActive;
  ctx.font = '600 16px "Inter", "Noto Sans SC", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hideOwnDistrict ? '你 · 远方' : '你 · 西村', selfAnchor.x + 2, selfAnchor.y + 30);

  // 8. Other rooftop beacons (animated smoke on ignited, breathing stars on pausing, quiet ash on afterglow)
  beacons.forEach((b, idx) => {
    if (b.isOwn) return;
    const anchor = ROOFTOP_ANCHORS[b.rooftopId];
    if (!anchor) return;
    const isSel = b.id === selectedBeaconId;
    const pulse = reducedMotion ? 0 : Math.sin(tSec * 2.2 + idx * 1.4);

    if (b.status === 'afterglow') {
      const r = isSel ? 9 : 6;
      ctx.save();
      ctx.globalAlpha = isSel ? 0.3 : 0.16;
      drawOrganicPebble(ctx, anchor.x, anchor.y, r * 2.1, r * 2, 0, ashCol, 950 + idx);
      ctx.restore();
      if (isSel) {
        ctx.save();
        ctx.strokeStyle = labelActive;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(anchor.x, anchor.y, r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawOrganicPebble(ctx, anchor.x, anchor.y, r, r * 0.92, 0.2, ashCol, 955 + idx);
      ctx.fillStyle = isSel ? labelActive : labelMuted;
      ctx.font = `${isSel ? '600 16px' : '500 14.5px'} "Inter", "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(anchor.shortLabel, anchor.x, anchor.y + 26);
      return;
    }

    const col = b.status === 'pausing' ? sageCol : emberCol;
    const r = isSel ? 11.5 : 8.5;

    // Flat matte paper halo
    ctx.save();
    ctx.globalAlpha = isSel ? 0.28 + pulse * 0.05 : 0.18 + pulse * 0.04;
    drawOrganicPebble(ctx, anchor.x, anchor.y, r * 2.35, r * 2.2, 0, col, 960 + idx);
    ctx.restore();

    if (b.status === 'pausing') {
      const sparkOuter = isSel ? 31 + pulse * 2.5 : 22 + pulse * 2;
      drawStarSparks(
        ctx,
        anchor.x,
        anchor.y,
        r + 5,
        sparkOuter,
        isSel ? 7 : 5,
        sageLight,
        970 + idx * 11,
        isSel ? 0.9 : 0.58,
        reducedMotion ? 0 : tSec * 0.08
      );
    } else {
      // Rising 7Hz calligraphic dry-brush smoke ribbon above ignited rooftop!
      const sway1 = reducedMotion ? -7 : Math.sin(tSec * 1.9 + idx) * 8 - 4;
      const sway2 = reducedMotion ? 6 : Math.cos(tSec * 1.5 + idx) * 9 + 4;
      const sway3 = reducedMotion ? -2 : Math.sin(tSec * 1.3 + idx + 1.2) * 7;
      drawDryBrushStroke(
        ctx,
        [
          [anchor.x, anchor.y - 8],
          [anchor.x + sway1, anchor.y - 25],
          [anchor.x + sway2, anchor.y - 44],
          [anchor.x + sway3, anchor.y - 60],
        ],
        {
          width: isSel ? 2.6 : 2.1,
          color: smokeCol,
          alpha: isSel ? 0.68 : 0.48,
          seed: 980 + idx * 5 + boilStep,
          bristles: 2,
          wobbleAmp: 0.4,
        }
      );
      if (isSel) {
        drawStarSparks(ctx, anchor.x, anchor.y, r + 5, 28 + pulse * 2, 6, emberCol, 990 + idx, 0.78);
      }
    }

    if (isSel) {
      ctx.save();
      ctx.strokeStyle = labelActive;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawOrganicPebble(ctx, anchor.x, anchor.y, r, r * 0.94, 0.1, col, 965 + idx);
    drawOrganicPebble(ctx, anchor.x + 1.4, anchor.y - 1.4, r * 0.34, r * 0.32, 0, '#FAF9F5', 968 + idx);

    // Non-overlapping roof label
    const labelOffsetY = b.rooftopId === 'dumbo' ? 46 : 28;
    const labelText = isSel && b.status === 'pausing' ? `${anchor.shortLabel} · 静候` : anchor.shortLabel;
    ctx.fillStyle = isSel ? labelActive : labelMuted;
    ctx.font = `${isSel ? '600 16.5px' : '500 15px'} "Inter", "Noto Sans SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(labelText, anchor.x + (b.rooftopId === 'dumbo' ? 8 : 0), anchor.y + labelOffsetY);
  });

  // 9. Active cross-bridge companion star flights & landing ripples!
  for (const f of flights) {
    const elapsed = nowMs - f.startedAtMs;
    if (elapsed < 0 || elapsed > f.durationMs + 1100) continue;
    const ctrl: Vec2 = [(f.from[0] + f.to[0]) * 0.5, Math.min(f.from[1], f.to[1]) - 118];

    if (elapsed <= f.durationMs) {
      const p = elapsed / f.durationMs;
      const eased = 1 - Math.pow(1 - p, 2.4);
      const pos = quadPointAt(f.from, ctrl, f.to, eased);

      // Soft tail
      for (let k = 1; k <= 5; k++) {
        const tp = Math.max(0, eased - k * 0.038);
        const tailPos = quadPointAt(f.from, ctrl, f.to, tp);
        ctx.save();
        ctx.globalAlpha = (1 - k / 6) * 0.55;
        drawOrganicPebble(ctx, tailPos[0], tailPos[1], 5.5 - k * 0.7, 5 - k * 0.6, 0, f.color, 1100 + k);
        ctx.restore();
      }
      drawOrganicPebble(ctx, pos[0], pos[1], 8, 7.6, 0, f.color, 1110);
      drawOrganicPebble(ctx, pos[0], pos[1], 3.4, 3.2, 0, '#FAF9F5', 1111);
    } else {
      // Landing dry-brush ripple ring + expanding star bloom on recipient roof!
      const lp = Math.min(1, (elapsed - f.durationMs) / 1100);
      const easeOut = 1 - Math.pow(1 - lp, 3);
      const fade = 1 - lp;
      ctx.save();
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = fade * 0.8;
      ctx.lineWidth = 2.6 * (1 - lp * 0.4);
      ctx.beginPath();
      ctx.arc(f.to[0], f.to[1], 14 + easeOut * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawStarSparks(
        ctx,
        f.to[0],
        f.to[1],
        14 + easeOut * 16,
        28 + easeOut * 34,
        7,
        f.color,
        1120,
        fade * 0.88,
        easeOut * 0.35
      );
    }
  }

  // Subtle accent border glow matching current theme palette at bottom of canvas
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = isDark ? c.nightAccent : c.accent;
  ctx.fillRect(0, SCENE_H - 12, SCENE_W, 12);
  ctx.restore();

  ctx.restore();
}
