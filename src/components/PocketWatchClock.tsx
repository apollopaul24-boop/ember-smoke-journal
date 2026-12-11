import { useEffect, useRef } from 'react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import type { ActivePauseTimer } from '../engine/pauseTimer';
import { evaluatePauseTimer } from '../engine/pauseTimer';
import {
  getStopwatchElapsedMs,
  isStopwatchRunning,
  type StopwatchState,
} from '../engine/stopwatch';
import {
  drawDryBrushStroke,
  drawInkTick,
  drawOrganicPebble,
  drawPaperCutPoly,
  mulberry32,
  type Vec2,
} from '../engine/dryBrush';

export type PocketWatchDisplayMode = 'auto' | 'countdown' | 'stopwatch';

export const CELEBRATION_DURATION_MS = 2650;

interface PocketWatchClockProps {
  size?: number;
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  /** Display priority: 'auto' follows active timer/stopwatch or real local time */
  displayMode?: PocketWatchDisplayMode;
  /** Active craving-pause countdown timer (null when idle) */
  activeTimer: ActivePauseTimer | null;
  /** Optional wall-clock chronograph stopwatch state */
  stopwatch?: StopwatchState | null;
  /** Progress [0..1] toward target interval when idle */
  intervalProgress: number;
  /** Wall-clock timestamp when countdown-complete celebration began (replays on foreground return) */
  celebrationStartedAtMs?: number | null;
  reducedMotion?: boolean;
  className?: string;
}

function sampleArc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  steps = 22,
  seed = 1,
  wobble = 0.045
): Vec2[] {
  const rand = mulberry32(seed);
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAngle + (endAngle - startAngle) * u;
    const w = 1 + (rand() - 0.5) * wobble + Math.sin(u * Math.PI * 3 + seed) * (wobble * 0.35);
    pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]);
  }
  return pts;
}

function drawFacetedDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rot: number,
  fill: string,
  seed = 43
): void {
  const rand = mulberry32(seed);
  const pts: Vec2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const rad = r * (0.94 + rand() * 0.11);
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  drawPaperCutPoly(ctx, pts, fill);
}

function drawWedgeSector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
  fill: string,
  seed = 45
): void {
  const sweep = endAngle - startAngle;
  if (Math.abs(sweep) < 0.015) return;
  const rand = mulberry32(seed);
  const steps = Math.max(8, Math.round(Math.abs(sweep) * 9));
  const pts: Vec2[] = [[cx, cy]];
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + sweep * (i / steps);
    const rad = r * (0.965 + (rand() - 0.5) * 0.04);
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  drawPaperCutPoly(ctx, pts, fill);
}

/**
 * Approved Concept C1 ("陶土怀表破框" — Pocket Watch Breakout):
 * Sibling to the L4 Brand Logo: borderless matte theme pebble housing + breakout dry-brush
 * pocket-watch crown loop + faceted off-white paper dial + REAL wall-clock precision movement.
 *
 * Supports three exact real-time faces:
 * - Everyday idle: real local wall-clock Hour + Minute + live Second sweep + faint interval wedge.
 * - Countdown: shrinking matte remaining wedge + bold progress hand + real remaining second hand.
 * - Chronograph stopwatch: 60-tick mechanical dial + clockwise millisecond-accurate second sweep
 *   + smooth minute accumulator hand + current-minute sector sweep.
 */
export function PocketWatchClock({
  size = 56,
  theme,
  palette,
  displayMode = 'auto',
  activeTimer,
  stopwatch = null,
  intervalProgress,
  celebrationStartedAtMs = null,
  reducedMotion = false,
  className = '',
}: PocketWatchClockProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const haloCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    size,
    theme,
    palette,
    displayMode,
    activeTimer,
    stopwatch,
    intervalProgress,
    celebrationStartedAtMs,
    reducedMotion,
  });

  propsRef.current = {
    size,
    theme,
    palette,
    displayMode,
    activeTimer,
    stopwatch,
    intervalProgress,
    celebrationStartedAtMs,
    reducedMotion,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let lastDrawMs = 0;

    const drawFrame = (nowPerf: number) => {
      const {
        size: curSize,
        theme: curTheme,
        palette: curPalette,
        displayMode: curMode,
        activeTimer: curTimer,
        stopwatch: curSw,
        intervalProgress: curIntervalProg,
        celebrationStartedAtMs: curCelebStart,
        reducedMotion: curReduced,
      } = propsRef.current;

      const nowMsPre = Date.now();
      const isCelebrating =
        curCelebStart !== null &&
        nowMsPre >= curCelebStart &&
        nowMsPre - curCelebStart <= CELEBRATION_DURATION_MS;
      const swRunning = Boolean(curSw && isStopwatchRunning(curSw));
      const frameBudget = isCelebrating ? 16 : curSize >= 96 || swRunning ? 28 : 50;
      if (lastDrawMs > 0 && nowPerf - lastDrawMs < frameBudget) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawMs = nowPerf;

      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const targetPx = Math.round(curSize * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const nowMs = Date.now();
      const nowDate = new Date(nowMs);
      const isDark = curTheme === 'dark';
      const c = curPalette.colors;

      const stageColor = isDark ? c.nightStage : c.stage;
      const accentColor = isDark ? c.nightAccent : c.accent;
      const inkColor = isDark ? '#F4F2EC' : '#141413';
      const paperColor = isDark ? '#F2EEE6' : '#FAF9F5';
      const cardInk = '#141413';

      const timerStatus = curTimer ? evaluatePauseTimer(curTimer, nowMs) : null;
      const isCountdownActive = Boolean(timerStatus && !timerStatus.isFinished);
      const swElapsedMs = curSw ? getStopwatchElapsedMs(curSw, nowMs) : 0;

      // Resolve visual face mode cleanly
      const resolvedFace: 'stopwatch' | 'countdown' | 'clock' =
        curMode === 'stopwatch'
          ? 'stopwatch'
          : curMode === 'countdown'
            ? isCountdownActive
              ? 'countdown'
              : 'clock'
            : isCountdownActive
              ? 'countdown'
              : swRunning || swElapsedMs > 0
                ? 'stopwatch'
                : 'clock';

      const isAnimatedActive =
        (resolvedFace === 'countdown' && isCountdownActive) ||
        (resolvedFace === 'stopwatch' && swRunning);

      const boilStep = curReduced ? 0 : Math.floor(nowMs / 280) % 2;
      const beatMs = resolvedFace === 'stopwatch' ? swElapsedMs % 1000 : nowMs % 1000;
      const secPulse =
        isAnimatedActive && !curReduced
          ? Math.pow(Math.max(0, Math.cos((beatMs / 1000) * Math.PI * 2)), 4)
          : 0;

      const topA = -Math.PI / 2;
      const cx = 101;
      const cy = 115;

      const celebElapsedSec = isCelebrating && curCelebStart !== null ? (nowMs - curCelebStart) / 1000 : -1;
      const celebBounceScale =
        !curReduced && celebElapsedSec >= 0 && celebElapsedSec < 0.56
          ? 1 + Math.sin((celebElapsedSec / 0.56) * Math.PI) * 0.085
          : 1;

      ctx.save();
      ctx.scale((curSize * dpr) / 200, (curSize * dpr) / 200);
      ctx.clearRect(0, 0, 200, 200);
      if (celebBounceScale !== 1) {
        ctx.translate(100, 108);
        ctx.scale(celebBounceScale, celebBounceScale);
        ctx.translate(-100, -108);
      }

      // 1. Top breakout pocket-watch crown neck & dry-brush loop
      drawPaperCutPoly(
        ctx,
        [
          [91, 44],
          [111, 43],
          [113, 57],
          [89, 58],
        ],
        accentColor
      );
      const crownLoop = sampleArc(101, 31, 16, 14, Math.PI * 0.85, Math.PI * 2.15, 22, 101, 0.045);
      drawDryBrushStroke(ctx, crownLoop, {
        width: 8.6,
        seed: 102 + (isAnimatedActive ? boilStep : 0),
        color: inkColor,
        bristles: 5,
        taperStart: 0.08,
        taperEnd: 0.08,
      });

      // Chronograph side pusher nub on upper-left shoulder (balanced opposite the upper-right kinetic ticks)
      if (resolvedFace === 'stopwatch') {
        drawInkTick(ctx, 64, 56, 52, 44, 7.6, 108, 0.92, accentColor);
      }

      // 2. Organic matte theme-synced pebble watch body
      drawOrganicPebble(ctx, 100, 114, 67, 64, -0.14, stageColor, 41);

      // 3. Tilted borderless hand-cut off-white paper dial face
      drawFacetedDisc(ctx, cx, cy, 45, 11, -0.18, paperColor, 43);

      // 4. Real-time matte sector wedge inside dial
      if (celebElapsedSec >= 0 && celebElapsedSec < 1.35) {
        // Gentle warm matte completion bloom across the dial face
        const bloomFade = Math.pow(1 - celebElapsedSec / 1.35, 1.5);
        ctx.save();
        ctx.globalAlpha = bloomFade * (isDark ? 0.34 : 0.25);
        drawOrganicPebble(ctx, cx, cy, 41, 40, -0.1, accentColor, 46);
        ctx.restore();
      }
      if (resolvedFace === 'stopwatch') {
        // Clockwise current-minute progress sweep (0 -> 60s)
        const secFrac = (swElapsedMs % 60000) / 60000;
        if (secFrac > 0.004) {
          ctx.save();
          ctx.globalAlpha = isDark ? 0.36 : 0.28;
          drawWedgeSector(ctx, cx, cy, 40.5, topA, topA + secFrac * Math.PI * 2, accentColor, 45);
          ctx.restore();
        }
      } else if (resolvedFace === 'countdown' && timerStatus) {
        const wedgeEnd = topA + timerStatus.remainingRatio * Math.PI * 2;
        ctx.save();
        ctx.globalAlpha = isDark ? 0.44 : 0.34;
        drawWedgeSector(ctx, cx, cy, 40.5, topA, wedgeEnd, accentColor, 45);
        ctx.restore();
      } else if (curIntervalProg > 0.015) {
        const clamped = Math.min(1, Math.max(0, curIntervalProg));
        const wedgeEnd = topA + clamped * Math.PI * 2;
        ctx.save();
        ctx.globalAlpha = isDark ? 0.28 : 0.22;
        drawWedgeSector(ctx, cx, cy, 40.5, topA, wedgeEnd, accentColor, 45);
        ctx.restore();
      }

      // 5. Dial ticks (60-second chronograph chapter ring at >= 96px in stopwatch mode!)
      if (curSize >= 96 && resolvedFace === 'stopwatch') {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 0; i < 60; i++) {
          const a = topA + (i / 60) * Math.PI * 2;
          const isQuarter = i % 15 === 0;
          const isFive = i % 5 === 0;
          const rOut = 39.2;
          const rIn = isQuarter ? 30.2 : isFive ? 33.4 : 36.2;
          if (isFive) {
            drawInkTick(
              ctx,
              cx + Math.cos(a) * rOut,
              cy + Math.sin(a) * rOut,
              cx + Math.cos(a) * rIn,
              cy + Math.sin(a) * rIn,
              isQuarter ? 4.4 : 2.8,
              220 + i,
              isQuarter ? 0.92 : 0.62,
              cardInk
            );
          } else {
            ctx.beginPath();
            ctx.strokeStyle = cardInk;
            ctx.globalAlpha = 0.28;
            ctx.lineWidth = 1.45;
            ctx.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
            ctx.lineTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
            ctx.stroke();
          }
        }
        ctx.restore();
      } else if (curSize >= 96) {
        for (let i = 0; i < 12; i++) {
          const a = topA + (i / 12) * Math.PI * 2;
          const isMajor = i % 3 === 0;
          const rOut = 38.5;
          const rIn = isMajor ? 30.5 : 34.5;
          drawInkTick(
            ctx,
            cx + Math.cos(a) * rOut,
            cy + Math.sin(a) * rOut,
            cx + Math.cos(a) * rIn,
            cy + Math.sin(a) * rIn,
            isMajor ? 4.4 : 2.6,
            200 + i,
            isMajor ? 0.88 : 0.46,
            cardInk
          );
        }
      } else {
        drawInkTick(ctx, cx, 77, cx, 86, 5.2, 51, 0.9, cardInk);
        drawInkTick(ctx, 138, cy, 130, cy, 4.6, 52, 0.72, cardInk);
        drawInkTick(ctx, cx, 152, cx, 144, 4.6, 53, 0.72, cardInk);
        drawInkTick(ctx, 64, cy, 72, cy, 4.6, 54, 0.72, cardInk);
      }

      // 6. Real wall-clock precision hands!
      if (resolvedFace === 'stopwatch') {
        const secAngle = topA + ((swElapsedMs % 60000) / 60000) * Math.PI * 2;
        const minAngle = topA + (((swElapsedMs / 60000) % 60) / 60) * Math.PI * 2;

        // Bold charcoal minute accumulator hand (starts at 12 o'clock)
        drawInkTick(
          ctx,
          cx,
          cy,
          cx + Math.cos(minAngle) * 23.5,
          cy + Math.sin(minAngle) * 23.5,
          6.8,
          55,
          0.92,
          cardInk
        );

        // Precision clockwise accent chronograph second sweep hand
        drawInkTick(
          ctx,
          cx - Math.cos(secAngle) * 8.5,
          cy - Math.sin(secAngle) * 8.5,
          cx + Math.cos(secAngle) * 36.5,
          cy + Math.sin(secAngle) * 36.5,
          3.8,
          56,
          0.98,
          accentColor
        );
      } else if (resolvedFace === 'countdown' && timerStatus) {
        const remainAngle = topA + timerStatus.remainingRatio * Math.PI * 2;
        const remSecondsInMin = (timerStatus.remainingMs % 60000) / 1000;
        const secAngle = topA + (remSecondsInMin / 60) * Math.PI * 2;

        drawInkTick(
          ctx,
          cx,
          cy,
          cx + Math.cos(remainAngle) * 31.5,
          cy + Math.sin(remainAngle) * 31.5,
          6.8,
          55,
          0.96,
          cardInk
        );

        drawInkTick(
          ctx,
          cx - Math.cos(secAngle) * 7,
          cy - Math.sin(secAngle) * 7,
          cx + Math.cos(secAngle) * 35.5,
          cy + Math.sin(secAngle) * 35.5,
          3.8,
          56,
          0.96,
          accentColor
        );
      } else {
        const ms = nowDate.getMilliseconds();
        const sec = nowDate.getSeconds() + (curReduced ? 0 : ms / 1000);
        const min = nowDate.getMinutes() + sec / 60;
        const hour12 = (nowDate.getHours() % 12) + min / 60;

        const hourAngle = topA + (hour12 / 12) * Math.PI * 2;
        const minAngle = topA + (min / 60) * Math.PI * 2;
        const secAngle = topA + (sec / 60) * Math.PI * 2;

        drawInkTick(
          ctx,
          cx,
          cy,
          cx + Math.cos(hourAngle) * 21.5,
          cy + Math.sin(hourAngle) * 21.5,
          7.4,
          55,
          0.96,
          cardInk
        );
        drawInkTick(
          ctx,
          cx,
          cy,
          cx + Math.cos(minAngle) * 32.5,
          cy + Math.sin(minAngle) * 32.5,
          5.2,
          56,
          0.92,
          cardInk
        );
        drawInkTick(
          ctx,
          cx - Math.cos(secAngle) * 6.5,
          cy - Math.sin(secAngle) * 6.5,
          cx + Math.cos(secAngle) * 35,
          cy + Math.sin(secAngle) * 35,
          3.0,
          58,
          0.92,
          accentColor
        );
      }

      // Center pin pebble
      drawOrganicPebble(ctx, cx, cy, 6.0, 5.7, 0.2, accentColor, 57);

      // 7. Upper-right breakout dry-brush kinetic ticks
      const pulseBoost = secPulse * 3.5;
      const tickAlpha = isAnimatedActive ? 0.88 + secPulse * 0.1 : 0.72;
      drawInkTick(
        ctx,
        154,
        62,
        169 + pulseBoost * 0.8,
        48 - pulseBoost * 0.8,
        isAnimatedActive ? 7.2 : 5.8,
        61 + (isAnimatedActive ? boilStep : 0),
        tickAlpha,
        inkColor
      );
      drawInkTick(
        ctx,
        166,
        82,
        182 + pulseBoost,
        76 - pulseBoost * 0.3,
        isAnimatedActive ? 6.4 : 5.2,
        62 + (isAnimatedActive ? boilStep : 0),
        tickAlpha * 0.9,
        inkColor
      );
      if (isAnimatedActive) {
        drawInkTick(
          ctx,
          140,
          44,
          148 + pulseBoost * 0.4,
          29 - pulseBoost * 0.9,
          5.8,
          63 + boilStep,
          0.8 + secPulse * 0.18,
          accentColor
        );
      }

      ctx.restore();

      // 8. Companion outer halo canvas: hand-drawn matte ripples + radiating dry-brush star sparks
      const haloCanvas = haloCanvasRef.current;
      if (haloCanvas) {
        const haloSize = Math.round(curSize * 2.35);
        const haloPx = Math.round(haloSize * dpr);
        if (haloCanvas.width !== haloPx || haloCanvas.height !== haloPx) {
          haloCanvas.width = haloPx;
          haloCanvas.height = haloPx;
        }
        const hctx = haloCanvas.getContext('2d');
        if (hctx) {
          hctx.save();
          hctx.clearRect(0, 0, haloPx, haloPx);
          if (celebElapsedSec >= 0 && celebElapsedSec <= CELEBRATION_DURATION_MS / 1000) {
            hctx.scale((haloSize * dpr) / 470, (haloSize * dpr) / 470);
            const hcx = 235;
            const hcy = 248;

            // Ripple 1: Primary dry-brush theme ring blooming gracefully outward (0.0s -> 2.15s)
            const r1Prog = Math.min(1, celebElapsedSec / 2.15);
            if (r1Prog < 1) {
              const r1Ease = 1 - Math.pow(1 - r1Prog, 3);
              const r1Radius = 74 + r1Ease * 108;
              const r1Alpha = Math.pow(1 - r1Prog, 1.45) * (isDark ? 0.82 : 0.72);
              const r1Pts = sampleArc(hcx, hcy, r1Radius, r1Radius * 0.96, -Math.PI * 0.65, Math.PI * 1.42, 42, 301, 0.032);
              drawDryBrushStroke(hctx, r1Pts, {
                width: Math.max(2.0, 6.4 - r1Ease * 3.8),
                seed: 302,
                color: accentColor,
                alpha: r1Alpha,
                bristles: 5,
                taperStart: 0.12,
                taperEnd: 0.14,
              });
            }

            // Ripple 2: Secondary whisper ring delayed +0.24s (skipped in reducedMotion)
            if (!curReduced && celebElapsedSec > 0.24) {
              const r2Prog = Math.min(1, (celebElapsedSec - 0.24) / 2.3);
              if (r2Prog < 1) {
                const r2Ease = 1 - Math.pow(1 - r2Prog, 2.8);
                const r2Radius = 68 + r2Ease * 96;
                const r2Alpha = Math.pow(1 - r2Prog, 1.55) * (isDark ? 0.58 : 0.52);
                const r2Pts = sampleArc(hcx, hcy, r2Radius, r2Radius * 1.03, Math.PI * 0.15, Math.PI * 2.02, 36, 305, 0.036);
                drawDryBrushStroke(hctx, r2Pts, {
                  width: Math.max(1.6, 4.6 - r2Ease * 2.6),
                  seed: 306,
                  color: stageColor,
                  alpha: r2Alpha,
                  bristles: 4,
                  taperStart: 0.14,
                  taperEnd: 0.16,
                });
              }
            }

            // 7 Radiating dry-brush star sparks ("干笔星芒", 0.06s -> 1.95s)
            if (!curReduced && celebElapsedSec > 0.05 && celebElapsedSec < 2.0) {
              const spProg = Math.min(1, (celebElapsedSec - 0.05) / 1.92);
              const spEase = 1 - Math.pow(1 - spProg, 3);
              const fadeIn = Math.min(1, (celebElapsedSec - 0.05) / 0.14);
              const fadeOut = Math.pow(1 - spProg, 1.5);
              const spAlpha = fadeIn * fadeOut * 0.92;
              const sparkAngles = [-2.22, -1.52, -0.76, -0.08, 0.68, 1.56, 2.48];

              sparkAngles.forEach((angle, idx) => {
                const innerR = 80 + spEase * (64 + (idx % 2) * 14);
                const len = (18 + (idx % 3) * 7) * (1 - spProg * 0.42);
                const outerR = innerR + len;
                const isAccent = idx % 2 === 1;
                drawInkTick(
                  hctx,
                  hcx + Math.cos(angle) * innerR,
                  hcy + Math.sin(angle) * innerR,
                  hcx + Math.cos(angle) * outerR,
                  hcy + Math.sin(angle) * outerR,
                  Math.max(2.0, (isAccent ? 5.2 : 4.4) * (1 - spProg * 0.35)),
                  320 + idx * 7,
                  spAlpha,
                  isAccent ? accentColor : inkColor
                );
              });
            }
          }
          hctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const haloSize = Math.round(size * 2.35);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas
        ref={haloCanvasRef}
        style={{ width: haloSize, height: haloSize }}
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      />
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="relative z-10 block shrink-0"
      />
    </span>
  );
}
