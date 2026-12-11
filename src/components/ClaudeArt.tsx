import { useEffect, useRef } from 'react';
import type { ResolvedTheme } from '../types/ember';
import {
  drawDryBrushStroke,
  drawInkTick,
  drawOrganicPebble,
  drawPaperCutPoly,
  sampleCubic,
  type Vec2,
} from '../engine/dryBrush';

export type SpotArtVariant =
  | 'daily-card'
  | 'trend-steps'
  | 'settings-dial'
  | 'pause-quota'
  | 'calm-empty';

interface ClaudeSpotArtProps {
  variant: SpotArtVariant;
  width?: number;
  height?: number;
  theme?: ResolvedTheme;
  className?: string;
}

/**
 * Renders genuine borderless Matisse paper-cut + multi-bristle dry-brush ink
 * editorial spot illustrations on Canvas 2D — tuned for both Day Parchment & Night Obsidian.
 */
export function ClaudeSpotArt({
  variant,
  width = 128,
  height = 112,
  theme = 'light',
  className = '',
}: ClaudeSpotArtProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = theme === 'dark';
    const ink = isDark ? '#F0ECE3' : '#141413';
    const paper = isDark ? '#F2EEE6' : '#FAF9F5';
    const cardInk = '#141413'; // strokes drawn directly on the off-white paper slip stay charcoal

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const sx = width / 160;
    const sy = height / 140;
    const s = Math.min(sx, sy);
    ctx.translate(width / 2, height / 2);
    ctx.scale(s, s);

    if (variant === 'daily-card') {
      ctx.save();
      ctx.rotate(-0.08);
      drawPaperCutPoly(
        ctx,
        [
          [-32, -46],
          [20, -48],
          [34, -34],
          [32, 34],
          [-34, 36],
        ],
        paper
      );
      drawDryBrushStroke(ctx, sampleCubic([-18, -22], [-4, -24], [8, -21], [16, -23], 14), {
        width: 3.4,
        seed: 12,
        color: cardInk,
        bristles: 4,
      });
      drawDryBrushStroke(ctx, sampleCubic([-18, -6], [-6, -7], [-2, -5], [2, -6], 10), {
        width: 3.2,
        seed: 13,
        color: cardInk,
        bristles: 4,
      });
      drawPaperCutPoly(
        ctx,
        [
          [6, -9],
          [22, -10],
          [22, -3],
          [6, -2],
        ],
        '#D97757'
      );
      drawDryBrushStroke(ctx, sampleCubic([-18, 10], [-4, 9], [8, 11], [18, 9], 14), {
        width: 3.2,
        seed: 14,
        color: cardInk,
        bristles: 4,
      });
      ctx.restore();

      drawInkTick(ctx, 32, -46, 38, -56, 3.2, 18, 0.94, ink);
      drawInkTick(ctx, 40, -38, 49, -43, 3.0, 19, 0.94, ink);

      // Left hollow dry-brush hand
      drawDryBrushStroke(ctx, sampleCubic([-68, 52], [-54, 24], [-46, 6], [-28, 12], 22), {
        width: 3.4,
        seed: 21,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([-28, 12], [-22, 18], [-28, 28], [-40, 38], 18), {
        width: 3.2,
        seed: 22,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([-44, 54], [-34, 42], [-28, 34], [-34, 28], 16), {
        width: 3.0,
        seed: 25,
        color: ink,
        bristles: 4,
      });
      // Right hollow dry-brush hand
      drawDryBrushStroke(ctx, sampleCubic([68, 50], [54, 22], [44, 4], [26, 10], 22), {
        width: 3.4,
        seed: 23,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([26, 10], [20, 16], [26, 28], [40, 38], 18), {
        width: 3.2,
        seed: 24,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([44, 52], [34, 40], [28, 32], [34, 26], 16), {
        width: 3.0,
        seed: 26,
        color: ink,
        bristles: 4,
      });
    } else if (variant === 'trend-steps') {
      drawPaperCutPoly(
        ctx,
        [
          [-48, 36],
          [-48, 16],
          [-22, 16],
          [-22, -2],
          [4, -2],
          [4, -20],
          [32, -20],
          [32, -38],
          [52, -38],
          [50, 36],
        ],
        paper
      );
      drawDryBrushStroke(ctx, sampleCubic([-54, 24], [-12, 22], [22, 0], [46, -34], 28), {
        width: 5.2,
        seed: 31,
        color: isDark ? '#D97757' : '#141413',
        bristles: 6,
      });
      drawInkTick(ctx, 30, -36, 48, -36, 4.6, 32, 0.94, isDark ? '#D97757' : '#141413');
      drawInkTick(ctx, 48, -36, 46, -18, 4.6, 33, 0.94, isDark ? '#D97757' : '#141413');
    } else if (variant === 'settings-dial') {
      drawOrganicPebble(ctx, -6, 2, 46, 42, -0.22, '#D97757', 41);
      drawPaperCutPoly(
        ctx,
        [
          [-26, -24],
          [8, -28],
          [28, -10],
          [24, 22],
          [-10, 28],
          [-30, 8],
        ],
        paper
      );
      drawInkTick(ctx, -20, 4, -14, 3, 2.4, 42, 0.94, cardInk);
      drawInkTick(ctx, -16, -11, -11, -7, 2.4, 43, 0.94, cardInk);
      drawInkTick(ctx, -2, -19, -2, -13, 2.4, 44, 0.94, cardInk);
      drawInkTick(ctx, 13, -12, 8, -7, 2.4, 45, 0.94, cardInk);
      drawInkTick(ctx, -3, 6, 10, -7, 3.2, 46, 0.94, cardInk);

      drawDryBrushStroke(ctx, sampleCubic([62, 18], [46, -8], [28, -26], [12, -18], 24), {
        width: 3.4,
        seed: 47,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([12, -18], [8, -10], [20, -2], [36, 4], 18), {
        width: 3.2,
        seed: 48,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([16, 4], [28, 8], [38, 18], [26, 24], 18), {
        width: 3.0,
        seed: 49,
        color: ink,
        bristles: 4,
      });
      drawDryBrushStroke(ctx, sampleCubic([44, 48], [32, 34], [18, 26], [8, 18], 20), {
        width: 3.4,
        seed: 50,
        color: ink,
        bristles: 5,
      });
    } else if (variant === 'pause-quota') {
      drawPaperCutPoly(
        ctx,
        [
          [-26, -40],
          [-8, -41],
          [-9, 4],
          [-25, 5],
        ],
        paper
      );
      drawPaperCutPoly(
        ctx,
        [
          [6, -41],
          [24, -40],
          [23, 5],
          [7, 4],
        ],
        paper
      );
      drawDryBrushStroke(ctx, sampleCubic([-44, 34], [-12, 34], [18, 30], [42, 10], 26), {
        width: 4.6,
        seed: 51,
        color: ink,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([12, 14], [28, 10], [46, 2], [54, -8], 18), {
        width: 4.2,
        seed: 52,
        color: ink,
        bristles: 5,
      });
    } else {
      drawOrganicPebble(ctx, 0, 2, 42, 32, -0.18, '#D97757', 61);
      drawDryBrushStroke(ctx, sampleCubic([-44, 8], [-12, 20], [18, 8], [46, -12], 26), {
        width: 5.2,
        seed: 62,
        color: ink,
        bristles: 6,
      });
    }

    ctx.restore();
  }, [variant, width, height, theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className={`block shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Exact approved L4 Brand Logo ("陶土印章破框"):
 * Organic dusty terracotta pebble seal (#D88469) + diagonal -22° borderless hand-cut white cigarette
 * with warm yellow cork filter (#EAC06E) + burnt terracotta ember notch (#B64C2C) +
 * breakout calligraphic dry-brush smoke S-ribbon & two spark ticks (adapts cleanly to Dark Mode!).
 */
function drawSilkyMicroBrush(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  maxWidth: number,
  color: string,
  startTaper: number,
  endTaper: number,
  alpha: number
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  const widthAt = (prog: number) => {
    let f = 1.0;
    if (prog < startTaper) {
      f = 0.36 + 0.64 * Math.sin((prog / startTaper) * Math.PI * 0.5);
    } else if (prog > 1 - endTaper) {
      f = Math.max(0.16, Math.pow((1 - prog) / endTaper, 0.85));
    }
    return maxWidth * f * (0.92 + 0.14 * Math.sin(prog * Math.PI * 1.4));
  };

  const segs = 18;
  const step = Math.max(2, Math.floor(pts.length / segs));
  for (let k = 0; k < segs; k++) {
    const s = Math.max(0, k * step - 1);
    const e = k === segs - 1 ? pts.length : Math.min(pts.length, (k + 1) * step + 2);
    const prog = (k + 0.5) / segs;
    ctx.globalAlpha = alpha * (prog > 0.8 ? 1 - (prog - 0.8) * 1.4 : 1);
    ctx.lineWidth = Math.max(2.4, widthAt(prog));
    ctx.beginPath();
    for (let i = s; i < e; i++) {
      if (i === s) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function EmberLogoMark({
  size = 34,
  theme = 'light',
  className = '',
}: {
  size?: number;
  theme?: ResolvedTheme;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = theme === 'dark';
    const inkColor = isDark ? '#F4F2EC' : '#141413';

    ctx.save();
    ctx.scale((size * dpr) / 200, (size * dpr) / 200);
    ctx.clearRect(0, 0, 200, 200);

    // Optical framing: tighten bounding box and anchor the terracotta seal cleanly so its
    // visual center of gravity sits right on the cap-height midline of "Ember" while the
    // rising smoke wisp delicately extends upward above the cap-line.
    ctx.translate(98, 96);
    ctx.scale(1.12, 1.12);
    ctx.translate(-100, -100);

    // 1. Organic matte dusty terracotta pebble seal
    drawOrganicPebble(ctx, 100, 121, 66, 61, -0.16, '#D88469', 41);

    // 2. Diagonal borderless hand-cut white cigarette stub + warm yellow cork filter + ember notch
    ctx.save();
    ctx.translate(90, 134);
    ctx.rotate(-0.38);
    drawPaperCutPoly(
      ctx,
      [
        [-52, -15],
        [34, -14],
        [30, 0],
        [35, 13.5],
        [-50, 15.5],
      ],
      '#FAF9F5'
    );
    drawPaperCutPoly(
      ctx,
      [
        [-52, -15],
        [-16, -14.6],
        [-15, 14.8],
        [-50, 15.5],
      ],
      '#EAC06E'
    );
    drawOrganicPebble(ctx, 37, -0.5, 11.5, 12.5, 0.15, '#B64C2C', 42);
    ctx.restore();

    // 3. Breakout calligraphic dry-brush smoke S-ribbon
    const w1 = sampleCubic([122, 116], [132, 88], [84, 82], [94, 52], 44);
    const w2 = sampleCubic([94, 52], [104, 24], [146, 30], [134, 12], 40);
    const wisp = w1.concat(w2.slice(1));
    drawSilkyMicroBrush(ctx, wisp, 13.8, inkColor, 0.12, 0.44, 0.98);

    // 4. Two dry-brush spark marks near upper-right edge
    const t1 = sampleCubic([145, 86], [153, 79], [158, 76], [164, 72], 14);
    const t2 = sampleCubic([152, 104], [161, 102], [166, 101], [172, 100], 14);
    drawSilkyMicroBrush(ctx, t1, 7.0, inkColor, 0.2, 0.25, 0.92);
    drawSilkyMicroBrush(ctx, t2, 6.5, inkColor, 0.2, 0.25, 0.86);

    ctx.restore();
  }, [size, theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Optically calibrated brand lockup (L4 Terracotta Seal + Newsreader "Ember").
 * Aligns the visual center of mass of the terracotta seal dead-center with the cap-height
 * of "Ember" (accounting for the empty descender space under "Ember" and circular optical
 * overshoot) while the rising dry-brush smoke floats gracefully above the cap line.
 */
export function EmberBrandLockup({
  size = 'mobile',
  theme = 'light',
}: {
  size?: 'mobile' | 'desktop';
  theme?: ResolvedTheme;
}) {
  const isDesktop = size === 'desktop';
  return (
    <span className="inline-flex items-center gap-[4px]">
      <EmberLogoMark
        size={isDesktop ? 36 : 33}
        theme={theme}
        className={isDesktop ? '-translate-y-[5.5px]' : '-translate-y-[4.5px]'}
      />
      <span
        className={`font-editorial font-semibold leading-none tracking-[-0.025em] text-[var(--ink-primary)] ${
          isDesktop ? 'text-[25px]' : 'text-[23px]'
        }`}
      >
        Ember
      </span>
    </span>
  );
}
