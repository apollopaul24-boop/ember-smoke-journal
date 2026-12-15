import { useEffect, useMemo, useRef, useState } from 'react';
import type { ResolvedTheme, SmokeEntry, ThemePaletteDefinition } from '../types/ember';
import { buildHourlyRhythm } from '../utils/analytics';
import { drawDryBrushStroke, drawOrganicPebble, sampleCubic } from '../engine/dryBrush';
import { soundEngine } from '../engine/soundEngine';

interface HourlyInkStaffProps {
  entries: SmokeEntry[];
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  periodLabel: string;
}

/**
 * Approved Concept T1 ("五线谱墨点星带" — 24-Hour Ink-Dot Musical Staff):
 * Hand-drawn dry-brush 24h staff line with frequency-scaled Matisse paper-cut pebbles,
 * automatic peak span arcs, tap-to-inspect hour detail, and full Day/Night + 4-theme sync.
 */
export function HourlyInkStaff({ entries, theme, palette, periodLabel }: HourlyInkStaffProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasW, setCanvasW] = useState(340);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const rhythm = useMemo(() => buildHourlyRhythm(entries), [entries]);

  useEffect(() => {
    setSelectedHour(null);
  }, [periodLabel]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.max(240, Math.round(el.getBoundingClientRect().width));
      setCanvasW(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const hCss = 136;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasW * dpr);
    canvas.height = Math.round(hCss * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = theme === 'dark';
    const c = palette.colors;
    const stageColor = isDark ? c.nightStage : c.stage;
    const accentColor = isDark ? c.nightAccent : c.accent;
    const accentDeep = isDark ? c.nightAccentDeep : c.accentDeep;
    const paperHighlight = isDark ? '#1E1D1A' : '#FAF9F5';
    const mutedInk = isDark ? '#847E75' : '#8C867C';
    const lowPebble = isDark ? '#787269' : '#7E786E';
    const emptyDot = isDark ? '#3E3A35' : '#CFC8BC';
    const selectRingInk = isDark ? '#F4F2EC' : '#141413';

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasW, hCss);

    const padX = 14;
    const x0 = padX;
    const x1 = canvasW - padX;
    const yMid = 78;
    const xOf = (hr: number) => x0 + (hr / 23) * (x1 - x0);

    // 1. Whisper-soft 3-line musical staff guides
    drawDryBrushStroke(ctx, [[x0, yMid], [x1, yMid]], {
      width: 1.8,
      seed: 12,
      alpha: isDark ? 0.32 : 0.28,
      color: mutedInk,
      bristles: 3,
      wobbleAmp: 0.28,
    });
    drawDryBrushStroke(ctx, [[x0, yMid - 21], [x1, yMid - 21]], {
      width: 1.0,
      seed: 13,
      alpha: isDark ? 0.14 : 0.13,
      color: mutedInk,
      bristles: 2,
      wobbleAmp: 0.2,
    });
    drawDryBrushStroke(ctx, [[x0, yMid + 21], [x1, yMid + 21]], {
      width: 1.0,
      seed: 14,
      alpha: isDark ? 0.14 : 0.13,
      color: mutedInk,
      bristles: 2,
      wobbleAmp: 0.2,
    });

    // 2. Peak span hand-brushed arcs & quiet labels
    if (rhythm.maxCount > 0) {
      for (const span of rhythm.peakSpans) {
        const ax = Math.max(x0 + 4, xOf(span.startHour) - 8);
        const bx = Math.min(x1 - 4, xOf(span.endHour) + 8);
        const midX = (ax + bx) / 2;
        const arcW = Math.max(22, bx - ax);
        const left = Math.max(x0 + 2, midX - arcW / 2);
        const right = Math.min(x1 - 2, midX + arcW / 2);

        drawDryBrushStroke(
          ctx,
          sampleCubic([left, 34], [left + arcW * 0.25, 22], [right - arcW * 0.25, 22], [right, 34], 18),
          {
            width: 1.9,
            seed: 40 + span.startHour,
            alpha: 0.78,
            color: accentDeep,
            bristles: 3,
            wobbleAmp: 0.25,
          }
        );

        ctx.fillStyle = accentDeep;
        ctx.font = '500 10.5px "Inter", "Noto Sans SC", -apple-system, sans-serif';
        ctx.textAlign = 'center';
        const clampedTextX = Math.max(32, Math.min(canvasW - 32, midX));
        ctx.fillText(span.label, clampedTextX, 15);
      }
    }

    // 3. 24 Hourly hand-cut pebbles scaled smoothly to maxCount
    const maxC = Math.max(1, rhythm.maxCount);
    const stepPx = (x1 - x0) / 23;
    const maxRadius = Math.min(11.5, Math.max(7.2, stepPx * 0.62));

    for (let h = 0; h < 24; h++) {
      const cnt = rhythm.counts[h];
      const x = xOf(h);
      const isSelected = selectedHour === h;

      if (cnt === 0) {
        drawOrganicPebble(ctx, x, yMid, 1.9, 1.8, 0.2, emptyDot, 100 + h);
        if (isSelected) {
          ctx.beginPath();
          ctx.strokeStyle = selectRingInk;
          ctx.lineWidth = 1.25;
          ctx.globalAlpha = 0.6;
          ctx.arc(x, yMid, 5.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        continue;
      }

      const ratio = cnt / maxC;
      const r = 3.4 + ratio * (maxRadius - 3.4);
      const yLift = yMid - ratio * 18;
      const fill = ratio >= 0.72 ? accentColor : ratio >= 0.38 ? stageColor : lowPebble;

      if (isSelected) {
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = selectRingInk;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.75;
        ctx.arc(x, yLift, r + 3.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      drawOrganicPebble(ctx, x, yLift, r, r * 0.92, ((h % 3) - 1) * 0.22, fill, 200 + h);

      // Subtle paper-cut eye inside high-density pebbles (matches T1 concept art)
      if (ratio >= 0.72 && r >= 6.4) {
        drawOrganicPebble(ctx, x + 0.8, yLift - 0.8, r * 0.38, r * 0.34, 0.1, paperHighlight, 300 + h);
      }
    }

    // 4. Bottom literary hour axis
    ctx.fillStyle = mutedInk;
    ctx.font = '500 10px "Inter", "Noto Sans SC", -apple-system, sans-serif';
    const marks: Array<[number, string, CanvasTextAlign]> = [
      [0, '子夜 00', 'left'],
      [6, '清晨 06', 'center'],
      [12, '正午 12', 'center'],
      [18, '傍晚 18', 'center'],
      [23, '24:00', 'right'],
    ];
    for (const [hr, label, align] of marks) {
      ctx.textAlign = align;
      ctx.fillText(label, xOf(hr), 124);
    }

    ctx.restore();
  }, [canvasW, rhythm, theme, palette, selectedHour]);

  const handleStaffClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const padX = 14;
    const relX = Math.max(0, Math.min(rect.width - padX * 2, e.clientX - rect.left - padX));
    const hour = Math.max(0, Math.min(23, Math.round((relX / Math.max(1, rect.width - padX * 2)) * 23)));
    soundEngine.playSliderTick();
    setSelectedHour((prev) => (prev === hour ? null : hour));
  };

  const rightHint = useMemo(() => {
    if (selectedHour !== null) {
      const cnt = rhythm.counts[selectedHour];
      const hStr = `${String(selectedHour).padStart(2, '0')}:00–${String((selectedHour + 1) % 24).padStart(2, '0')}:00`;
      return cnt > 0 ? `${hStr} · ${cnt} 支` : `${hStr} · 很安静`;
    }
    if (rhythm.total === 0) return '点选任意时刻可查看';
    if (rhythm.peakSpans.length > 0) {
      const fmtSpan = (s: (typeof rhythm.peakSpans)[number]) =>
        s.startHour === s.endHour
          ? `${String(s.startHour).padStart(2, '0')}:00`
          : `${String(s.startHour).padStart(2, '0')}–${String((s.endHour + 1) % 24).padStart(2, '0')}点`;
      return `高发 · ${rhythm.peakSpans.map(fmtSpan).join(' / ')}`;
    }
    return `${periodLabel}全天分布`;
  }, [selectedHour, rhythm, periodLabel]);

  return (
    <div className="rounded-[22px] bg-[var(--paper-oatmeal)] px-5 py-4">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-medium text-[var(--ink-primary)]">24 小时点燃节律</h2>
        <span className="truncate text-[11.5px] tabular-nums text-[var(--ink-muted)]">{rightHint}</span>
      </div>

      <div ref={containerRef} className="w-full">
        <canvas
          ref={canvasRef}
          onClick={handleStaffClick}
          style={{ width: '100%', height: 136 }}
          className="block cursor-pointer touch-manipulation select-none"
          role="img"
          aria-label={`24 小时点燃节律五线谱墨点星带，${rightHint}`}
        />
      </div>

      {rhythm.total === 0 && (
        <p className="mt-1 text-center text-[11.5px] text-[var(--ink-muted)]">
          积累几次记录后，这里会浮现你一天中最容易手痒的时刻
        </p>
      )}
    </div>
  );
}
