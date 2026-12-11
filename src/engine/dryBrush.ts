export type Vec2 = [number, number];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleCubic(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, steps = 36): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

/**
 * Borderless organic Matisse paper-cut pebble (zero outline, zero gradient).
 */
export function drawOrganicPebble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  fill: string,
  seed = 1,
  boilJitter = 0
): void {
  const rand = mulberry32(seed);
  const pts: Vec2[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const wobble = 0.89 + rand() * 0.22 + (rand() - 0.5) * boilJitter;
    const x = Math.cos(a) * rx * wobble;
    const y = Math.sin(a) * ry * wobble;
    const rxp = x * Math.cos(rot) - y * Math.sin(rot);
    const ryp = x * Math.sin(rot) + y * Math.cos(rot);
    pts.push([cx + rxp, cy + ryp]);
  }
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % count];
    const midX = (p0[0] + p1[0]) / 2;
    const midY = (p0[1] + p1[1]) / 2;
    if (i === 0) {
      const prev = pts[count - 1];
      ctx.moveTo((prev[0] + p0[0]) / 2, (prev[1] + p0[1]) / 2);
    }
    ctx.quadraticCurveTo(p0[0], p0[1], midX, midY);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/**
 * Borderless faceted hand-cut paper polygon (NO black outline).
 */
export function drawPaperCutPoly(ctx: CanvasRenderingContext2D, points: Vec2[], fill: string): void {
  if (points.length < 3) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export interface DryBrushOptions {
  width?: number;
  seed?: number;
  taperStart?: number;
  taperEnd?: number;
  alpha?: number;
  color?: string;
  bristles?: number;
  wobbleAmp?: number;
}

/**
 * Multi-bristle dry-brush charcoal ink stroke (#141413) with organic hand wobble
 * and subtle dry-brush bristle grain — tuned for real-time 60fps Canvas 2D.
 */
export function drawDryBrushStroke(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  opts: DryBrushOptions = {}
): void {
  if (pts.length < 2) return;
  const {
    width = 6.5,
    seed = 11,
    taperStart = 0.08,
    taperEnd = 0.22,
    alpha = 0.95,
    color = '#141413',
    bristles = 7,
    wobbleAmp = 0.55,
  } = opts;

  const rand = mulberry32(seed);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  const n = pts.length;
  for (let b = 0; b < bristles; b++) {
    const frac = bristles === 1 ? 0 : b / (bristles - 1) - 0.5;
    const isEdge = Math.abs(frac) > 0.34;
    ctx.globalAlpha = isEdge ? alpha * (0.34 + rand() * 0.36) : alpha * (0.64 + rand() * 0.3);
    ctx.lineWidth = Math.max(0.85, (width / bristles) * (isEdge ? 1.55 : 2.65));

    let drawing = false;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[i > 0 ? i - 1 : 0];
      const next = pts[i < n - 1 ? i + 1 : n - 1];
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const prog = i / (n - 1);
      let taper = 1;
      if (taperEnd > 0 && prog > 1 - taperEnd) {
        taper = Math.max(0.16, (1 - prog) / taperEnd);
      } else if (taperStart > 0 && prog < taperStart) {
        taper = 0.45 + (prog / taperStart) * 0.55;
      }

      const jitter = Math.sin(i * 0.42 + b * 2.3 + seed) * wobbleAmp + (rand() - 0.5) * wobbleAmp;
      const offset = frac * width * taper + jitter;
      const x = p[0] + nx * offset;
      const y = p[1] + ny * offset;

      const skip = isEdge && rand() > 0.87;
      if (skip) {
        drawing = false;
      } else if (!drawing) {
        ctx.moveTo(x, y);
        drawing = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawInkTick(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width = 5.4,
  seed = 77,
  alpha = 0.94,
  color = '#141413'
): void {
  const r = mulberry32(seed);
  const mx = (x0 + x1) / 2 + (r() - 0.5) * 4.5;
  const my = (y0 + y1) / 2 + (r() - 0.5) * 4.5;
  const pts = sampleCubic([x0, y0], [mx, my], [mx, my], [x1, y1], 12);
  drawDryBrushStroke(ctx, pts, { width, seed, taperEnd: 0.35, alpha, color, bristles: 6 });
}

/**
 * Seamless tapering multi-bristle dry-brush calligraphy ribbon with zero segment joints.
 * Supports both daylight charcoal ink and dark-mode luminous alabaster smoke.
 */
export function drawContinuousSmokeRibbon(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  baseWidth: number,
  seed: number,
  baseAlpha = 0.94,
  inkRgb: [number, number, number] = [20, 20, 19],
  widthMultipliers?: number[]
): void {
  if (pts.length < 4) return;
  const n = pts.length;
  const startY = pts[0][1];
  const endY = pts[n - 1][1];
  const rand = mulberry32(seed);
  const [r, g, bCol] = inkRgb;

  const normals: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[i > 0 ? i - 1 : 0];
    const next = pts[i < n - 1 ? i + 1 : n - 1];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    normals.push([-dy / len, dx / len]);
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const leftEdge: Vec2[] = [];
  const rightEdge: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const mult = widthMultipliers ? (widthMultipliers[i] ?? 1) : 1;
    const pressure =
      (u < 0.08 ? 0.55 + (u / 0.08) * 0.45 : Math.pow(1 - u, 0.72) * (0.92 + Math.sin(u * 9) * 0.14)) *
      mult;
    const half = Math.max(0.5, baseWidth * 0.46 * pressure);
    const [nx, ny] = normals[i];
    leftEdge.push([pts[i][0] + nx * half, pts[i][1] + ny * half]);
    rightEdge.push([pts[i][0] - nx * half, pts[i][1] - ny * half]);
  }

  const coreGrad = ctx.createLinearGradient(0, startY, 0, endY);
  coreGrad.addColorStop(0, `rgba(${r}, ${g}, ${bCol}, ${baseAlpha * 0.92})`);
  coreGrad.addColorStop(0.45, `rgba(${r}, ${g}, ${bCol}, ${baseAlpha * 0.76})`);
  coreGrad.addColorStop(0.78, `rgba(${r}, ${g}, ${bCol}, ${baseAlpha * 0.38})`);
  coreGrad.addColorStop(1, `rgba(${r}, ${g}, ${bCol}, 0)`);

  ctx.beginPath();
  ctx.moveTo(leftEdge[0][0], leftEdge[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(leftEdge[i][0], leftEdge[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
  ctx.closePath();
  ctx.fillStyle = coreGrad;
  ctx.fill();

  const bristles = 6;
  for (let b = 0; b < bristles; b++) {
    const frac = b / (bristles - 1) - 0.5;
    const strandAlpha = Math.abs(frac) > 0.3 ? baseAlpha * 0.42 : baseAlpha * 0.58;
    const strandGrad = ctx.createLinearGradient(0, startY, 0, endY);
    strandGrad.addColorStop(0, `rgba(${r}, ${g}, ${bCol}, ${strandAlpha})`);
    strandGrad.addColorStop(0.55, `rgba(${r}, ${g}, ${bCol}, ${strandAlpha * 0.72})`);
    strandGrad.addColorStop(0.88, `rgba(${r}, ${g}, ${bCol}, ${strandAlpha * 0.22})`);
    strandGrad.addColorStop(1, `rgba(${r}, ${g}, ${bCol}, 0)`);

    ctx.strokeStyle = strandGrad;
    ctx.lineWidth = Math.max(0.9, baseWidth * (Math.abs(frac) > 0.3 ? 0.14 : 0.2));
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const mult = widthMultipliers ? (widthMultipliers[i] ?? 1) : 1;
      const taper = Math.pow(1 - u, 0.7) * mult;
      const jitter = Math.sin(i * 0.36 + b * 2.7 + seed) * 0.65 + (rand() - 0.5) * 0.35;
      const offset = frac * baseWidth * taper + jitter;
      const x = pts[i][0] + normals[i][0] * offset;
      const y = pts[i][1] + normals[i][1] * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}
