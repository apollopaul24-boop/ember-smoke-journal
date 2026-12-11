import { useEffect, useRef } from 'react';
import {
  drawDryBrushStroke,
  drawInkTick,
  drawOrganicPebble,
  drawPaperCutPoly,
  sampleCubic,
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
  className?: string;
}

/**
 * Renders genuine borderless Matisse paper-cut + multi-bristle dry-brush charcoal ink (#141413)
 * editorial spot illustrations on Canvas 2D — zero stiff geometric outlines, zero 3D gradients.
 */
export function ClaudeSpotArt({ variant, width = 128, height = 112, className = '' }: ClaudeSpotArtProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const sx = width / 160;
    const sy = height / 140;
    const s = Math.min(sx, sy);
    ctx.translate(width / 2, height / 2);
    ctx.scale(s, s);

    if (variant === 'daily-card') {
      // Recipe 3: Two hollow dry-brush ink hands presenting a tilted hand-cut white daily slip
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
        '#FAF9F5'
      );
      // Interior loose ink lines + 1 signature terracotta highlight stroke
      drawDryBrushStroke(ctx, sampleCubic([-18, -22], [-4, -24], [8, -21], [16, -23], 14), {
        width: 3.4,
        seed: 12,
        bristles: 4,
      });
      drawDryBrushStroke(ctx, sampleCubic([-18, -6], [-6, -7], [-2, -5], [2, -6], 10), {
        width: 3.2,
        seed: 13,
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
        bristles: 4,
      });
      ctx.restore();

      // Tiny spark ticks top right
      drawInkTick(ctx, 32, -46, 38, -56, 3.2, 18);
      drawInkTick(ctx, 40, -38, 49, -43, 3.0, 19);

      // Left hollow dry-brush hand (delicate Style C presenting hand)
      drawDryBrushStroke(ctx, sampleCubic([-68, 52], [-54, 24], [-46, 6], [-28, 12], 22), {
        width: 3.4,
        seed: 21,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([-28, 12], [-22, 18], [-28, 28], [-40, 38], 18), {
        width: 3.2,
        seed: 22,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([-44, 54], [-34, 42], [-28, 34], [-34, 28], 16), {
        width: 3.0,
        seed: 25,
        bristles: 4,
      });
      // Right hollow dry-brush hand
      drawDryBrushStroke(ctx, sampleCubic([68, 50], [54, 22], [44, 4], [26, 10], 22), {
        width: 3.4,
        seed: 23,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([26, 10], [20, 16], [26, 28], [40, 38], 18), {
        width: 3.2,
        seed: 24,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([44, 52], [34, 40], [28, 32], [34, 26], 16), {
        width: 3.0,
        seed: 26,
        bristles: 4,
      });
    } else if (variant === 'trend-steps') {
      // Rising borderless hand-cut paper steps + bold dry-brush upward ink arrow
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
        '#FAF9F5'
      );
      drawDryBrushStroke(ctx, sampleCubic([-54, 24], [-12, 22], [22, 0], [46, -34], 28), {
        width: 5.2,
        seed: 31,
        bristles: 6,
      });
      drawInkTick(ctx, 30, -36, 48, -36, 4.6, 32);
      drawInkTick(ctx, 48, -36, 46, -18, 4.6, 33);
    } else if (variant === 'settings-dial') {
      // Fusion Settings: terracotta pebble + faceted hand-cut white dial + poised open-line hand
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
        '#FAF9F5'
      );
      // Clean hand-drawn dial ticks + terracotta/ink indicator needle
      drawInkTick(ctx, -20, 4, -14, 3, 2.4, 42);
      drawInkTick(ctx, -16, -11, -11, -7, 2.4, 43);
      drawInkTick(ctx, -2, -19, -2, -13, 2.4, 44);
      drawInkTick(ctx, 13, -12, 8, -7, 2.4, 45);
      drawInkTick(ctx, -3, 6, 10, -7, 3.2, 46);
      // Delicate open-line Anthropic hand adjusting dial from lower-right
      drawDryBrushStroke(ctx, sampleCubic([62, 18], [46, -8], [28, -26], [12, -18], 24), {
        width: 3.4,
        seed: 47,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([12, -18], [8, -10], [20, -2], [36, 4], 18), {
        width: 3.2,
        seed: 48,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([16, 4], [28, 8], [38, 18], [26, 24], 18), {
        width: 3.0,
        seed: 49,
        bristles: 4,
      });
      drawDryBrushStroke(ctx, sampleCubic([44, 48], [32, 34], [18, 26], [8, 18], 20), {
        width: 3.4,
        seed: 50,
        bristles: 5,
      });
    } else if (variant === 'pause-quota') {
      // Twin faceted hand-cut pause strips + gentle open dry-brush ink palm
      drawPaperCutPoly(
        ctx,
        [
          [-26, -40],
          [-8, -41],
          [-9, 4],
          [-25, 5],
        ],
        '#FAF9F5'
      );
      drawPaperCutPoly(
        ctx,
        [
          [6, -41],
          [24, -40],
          [23, 5],
          [7, 4],
        ],
        '#FAF9F5'
      );
      drawDryBrushStroke(ctx, sampleCubic([-44, 34], [-12, 34], [18, 30], [42, 10], 26), {
        width: 4.6,
        seed: 51,
        bristles: 5,
      });
      drawDryBrushStroke(ctx, sampleCubic([12, 14], [28, 10], [46, 2], [54, -8], 18), {
        width: 4.2,
        seed: 52,
        bristles: 5,
      });
    } else {
      // calm-empty: solitary matte terracotta pebble + resting continuous ink curl
      drawOrganicPebble(ctx, 0, 2, 42, 32, -0.18, '#D97757', 61);
      drawDryBrushStroke(ctx, sampleCubic([-44, 8], [-12, 20], [18, 8], [46, -12], 26), {
        width: 5.2,
        seed: 62,
        bristles: 6,
      });
    }

    ctx.restore();
  }, [variant, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className={`block shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

/** Signature Claude-inspired hand-cut terracotta spark emblem beside "Ember" */
export function EmberSparkMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12.2 2.2C13 7.7 14.6 9.8 21.4 11.4C15.1 12.8 13.2 14.8 11.8 21.8C11 15.3 9.2 13.2 2.6 12C9 10.5 10.8 8.4 12.2 2.2Z"
        fill="#D97757"
      />
    </svg>
  );
}
