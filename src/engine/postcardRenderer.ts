import type { ThemePaletteDefinition } from '../types/ember';
import type { PostcardReportSummary } from '../utils/analytics';
import { formatMinutesChineseProse } from '../utils/analytics';
import { drawDryBrushStroke, drawOrganicPebble, drawPaperCutPoly, sampleCubic, type Vec2 } from './dryBrush';

export type PostcardPaperStyle = 'paper' | 'nocturne';

interface ProseLineSegment {
  text: string;
  accent?: boolean;
}

interface ProseLine {
  segments: ProseLineSegment[];
  stanzaBreakBefore?: boolean;
}

function drawSilkyStroke(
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

function drawL4PostageStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  sealColor: string,
  inkColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 200, size / 200);

  // Subtle hand-brushed wavy cancellation waves trailing left of the stamp
  for (let row = 0; row < 3; row++) {
    const yy = 92 + row * 22;
    const wave = sampleCubic([-118, yy], [-86, yy - 10], [-52, yy + 10], [-14, yy - 2], 18);
    drawDryBrushStroke(ctx, wave, {
      width: 3.2,
      seed: 901 + row * 5,
      color: inkColor,
      alpha: 0.22,
      bristles: 3,
      wobbleAmp: 0.35,
    });
  }

  // Organic L4 theme seal
  drawOrganicPebble(ctx, 100, 121, 66, 61, -0.16, sealColor, 41);

  // Diagonal borderless hand-cut white cigarette + warm yellow filter + terracotta ember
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

  // Breakout calligraphic dry-brush smoke S-ribbon & spark ticks
  const w1 = sampleCubic([122, 116], [132, 88], [84, 82], [94, 52], 44);
  const w2 = sampleCubic([94, 52], [104, 24], [146, 30], [134, 12], 40);
  drawSilkyStroke(ctx, w1.concat(w2.slice(1)), 13.8, inkColor, 0.12, 0.44, 0.96);

  const t1 = sampleCubic([145, 86], [153, 79], [158, 76], [164, 72], 14);
  const t2 = sampleCubic([152, 104], [161, 102], [166, 101], [172, 100], 14);
  drawSilkyStroke(ctx, t1, 7.0, inkColor, 0.2, 0.25, 0.9);
  drawSilkyStroke(ctx, t2, 6.5, inkColor, 0.2, 0.25, 0.84);

  ctx.restore();
}

function buildPostcardProseLines(report: PostcardReportSummary): ProseLine[] {
  const periodWord = report.days === 7 ? '这一周' : '这三十天';
  const lines: ProseLine[] = [];

  // Stanza 1: Count & reduction
  if (report.periodCount === 0) {
    lines.push({ segments: [{ text: `${periodWord}，` }] });
    lines.push({ segments: [{ text: '你保持着彻底的宁静。', accent: true }] });
  } else if (report.countDelta !== null && report.countDelta < 0) {
    lines.push({
      segments: [
        { text: `${periodWord}，你少点了 ` },
        { text: `${Math.abs(report.countDelta)}`, accent: true },
        { text: ' 根。' },
      ],
    });
  } else if (report.countDelta !== null && report.countDelta === 0) {
    lines.push({
      segments: [
        { text: `${periodWord}，步调依然平稳（` },
        { text: `${report.periodCount}`, accent: true },
        { text: ' 根）。' },
      ],
    });
  } else {
    lines.push({
      segments: [
        { text: `${periodWord}，你认真觉察了 ` },
        { text: `${report.periodCount}`, accent: true },
        { text: ' 根。' },
      ],
    });
  }

  // Stanza 2: Interval pacing
  if (report.intervalDeltaMin !== null && report.intervalDeltaMin > 0) {
    lines.push({ segments: [{ text: '每次等待，' }], stanzaBreakBefore: true });
    lines.push({
      segments: [
        { text: '多留出了 ' },
        { text: `${report.intervalDeltaMin}`, accent: true },
        { text: ' 分钟。' },
      ],
    });
  } else if (report.avgIntervalMin !== null) {
    lines.push({ segments: [{ text: '每次点燃之间，' }], stanzaBreakBefore: true });
    lines.push({
      segments: [
        { text: '平均留白 ' },
        { text: formatMinutesChineseProse(report.avgIntervalMin), accent: true },
        { text: '。' },
      ],
    });
  } else {
    lines.push({ segments: [{ text: '每一次觉察，' }], stanzaBreakBefore: true });
    lines.push({ segments: [{ text: '都在慢慢拉长呼吸的距离。' }] });
  }

  // Stanza 3: Longest quiet span
  if (report.longestQuietMin !== null) {
    lines.push({ segments: [{ text: '最安静的一段空档，' }], stanzaBreakBefore: true });
    lines.push({
      segments: [
        { text: '长达 ' },
        { text: formatMinutesChineseProse(report.longestQuietMin), accent: true },
        { text: '。' },
      ],
    });
  } else if (report.peakHour !== null) {
    lines.push({ segments: [{ text: '最容易手痒的时刻，' }], stanzaBreakBefore: true });
    lines.push({
      segments: [
        { text: '停留在 ' },
        { text: `${String(report.peakHour).padStart(2, '0')}:00`, accent: true },
        { text: ' 前后。' },
      ],
    });
  } else {
    lines.push({ segments: [{ text: '把更多时间，' }], stanzaBreakBefore: true });
    lines.push({ segments: [{ text: '轻轻留给风与纸页。' }] });
  }

  return lines;
}

/**
 * Renders the approved R4 Minimalist Letterpress Postcard ("极简白纸明信片") onto a
 * crisp 1080×1440 (3:4 portrait) PNG data URL ready for iOS Share Sheet / camera roll save.
 */
export async function renderPostcardPng(opts: {
  report: PostcardReportSummary;
  palette: ThemePaletteDefinition;
  paperStyle: PostcardPaperStyle;
  quoteText: string;
}): Promise<{ dataUrl: string; blob: Blob | null }> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } catch {
      // Proceed gracefully if fonts API rejects
    }
  }

  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  const isDark = opts.paperStyle === 'nocturne';
  const c = opts.palette.colors;

  const outerBg = isDark ? c.nightCanvas : c.oatmeal;
  const cardBg = isDark ? c.nightSurface : '#FFFFFF';
  const borderCol = isDark ? c.nightHairline : c.hairline;
  const inkPrimary = isDark ? '#F4F2EC' : c.inkPrimary;
  const inkMuted = isDark ? '#8C857B' : c.inkMuted;
  const accentText = isDark ? c.nightAccentDeep : c.accentDeep;
  const sealColor = isDark ? c.nightStage : c.stage;
  const stampInk = isDark ? '#F4F2EC' : '#141413';

  // 1. Quiet archival mat frame around the physical letterpress postcard
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, W, H);

  const mX = 64;
  const mY = 72;
  const cardW = W - mX * 2;
  const cardH = H - mY * 2;
  const r = 42;

  // Soft warm paper elevation
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0,0,0,0.42)' : 'rgba(31, 30, 29, 0.08)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.roundRect(mX, mY, cardW, cardH, r);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Crisp 1.5px letterpress card hairline
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mX, mY, cardW, cardH, r);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const innerX = mX + 86;
  const innerRight = mX + cardW - 86;

  // 2. Top-left Postcard Kicker & Date Range
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = inkMuted;
  ctx.font = '500 26px "Inter", "Noto Sans SC", -apple-system, sans-serif';
  ctx.fillText(opts.report.kickerLabel, innerX, mY + 132);

  ctx.font = '400 24px "Inter", "Noto Sans SC", -apple-system, sans-serif';
  ctx.globalAlpha = 0.8;
  ctx.fillText(opts.report.dateRangeLabel, innerX, mY + 174);
  ctx.globalAlpha = 1;

  // 3. Top-right Hand-Drawn L4 Postage Seal Stamp
  drawL4PostageStamp(ctx, innerRight - 166, mY + 72, 166, sealColor, stampInk);

  // 4. Center Poetic 3-Stanza Serif Prose (with ~55% calm gallery negative space!)
  const lines = buildPostcardProseLines(opts.report);
  const proseFont = '500 54px "Newsreader", "Noto Serif SC", "Songti SC", Georgia, serif';
  ctx.font = proseFont;

  const lineH = 92;
  const stanzaGap = 24;
  const breakCount = lines.filter((l) => l.stanzaBreakBefore).length;
  const totalProseH = lines.length * lineH + breakCount * stanzaGap;
  let cursorY = mY + Math.round((cardH - totalProseH) * 0.48) + 40;

  lines.forEach((line, idx) => {
    if (idx > 0 && line.stanzaBreakBefore) {
      cursorY += stanzaGap;
    }
    let cursorX = innerX;
    for (const seg of line.segments) {
      ctx.fillStyle = seg.accent ? accentText : inkPrimary;
      ctx.fillText(seg.text, cursorX, cursorY);
      cursorX += ctx.measureText(seg.text).width;
    }
    cursorY += lineH;
  });

  // Subtle savings footnote when user smoked fewer sticks than previous period
  if (opts.report.savedCost > 0) {
    ctx.fillStyle = inkMuted;
    ctx.font = '400 25px "Inter", "Noto Sans SC", -apple-system, sans-serif';
    ctx.fillText(`较上期多留出 ¥${opts.report.savedCost.toFixed(1)}`, innerX, cursorY + 12);
  }

  // 5. Dashed Postcard Footer Divider
  const footerLineY = mY + cardH - 186;
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = isDark ? c.nightStrong : c.strong;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(innerX, footerLineY);
  ctx.lineTo(innerRight, footerLineY);
  ctx.stroke();
  ctx.restore();

  // 6. Bottom-left Featured 「此刻一言」Quote + Bottom-right Ember Wordmark
  const cleanQuote = opts.quoteText.trim() || '慢一点，把节奏还给自己';
  const quoted = `“${cleanQuote.replace(/^[“"「]+|[”"」]+$/g, '')}”`;

  ctx.textAlign = 'left';
  ctx.fillStyle = inkMuted;
  ctx.font = '400 28px "Newsreader", "Noto Serif SC", "Songti SC", Georgia, serif';
  const maxQuoteW = cardW - 172 - 220;
  let displayQuote = quoted;
  while (ctx.measureText(displayQuote).width > maxQuoteW && displayQuote.length > 6) {
    displayQuote = displayQuote.slice(0, -3) + '…”';
  }
  ctx.fillText(displayQuote, innerX, footerLineY + 76);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkPrimary;
  ctx.font = '600 34px "Newsreader", Georgia, serif';
  ctx.fillText('Ember', innerRight, footerLineY + 72);

  ctx.fillStyle = inkMuted;
  ctx.font = '400 21px "Inter", "Noto Sans SC", -apple-system, sans-serif';
  ctx.fillText('余烬节律', innerRight, footerLineY + 106);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1)
  );
  return { dataUrl, blob };
}
