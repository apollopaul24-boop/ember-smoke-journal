import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import { drawOrganicPebble, drawPaperCutPoly, sampleCubic, type Vec2 } from '../engine/dryBrush';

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

function renderL4IconDataUrl(opts: {
  size: number;
  solidBg: string | null;
  sealColor: string;
  inkColor: string;
}): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = opts.size;
    canvas.height = opts.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 1. Solid opaque square ground for iOS apple-touch-icon (prevents black fill on transparent pixels)
    if (opts.solidBg) {
      ctx.fillStyle = opts.solidBg;
      ctx.fillRect(0, 0, opts.size, opts.size);
    } else {
      ctx.clearRect(0, 0, opts.size, opts.size);
    }

    ctx.save();
    ctx.scale(opts.size / 200, opts.size / 200);

    // Center & optically frame L4 seal inside the iOS squircle safe margin
    const innerScale = opts.solidBg ? 0.88 : 1.06;
    ctx.translate(100, opts.solidBg ? 102 : 98);
    ctx.scale(innerScale, innerScale);
    ctx.translate(-100, -100);

    // 2. Organic matte theme-synced pebble seal
    drawOrganicPebble(ctx, 100, 121, 66, 61, -0.16, opts.sealColor, 41);

    // 3. Diagonal borderless hand-cut white cigarette + physically warm yellow filter & terracotta ember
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

    // 4. Breakout calligraphic dry-brush smoke S-ribbon & two spark ticks
    const w1 = sampleCubic([122, 116], [132, 88], [84, 82], [94, 52], 44);
    const w2 = sampleCubic([94, 52], [104, 24], [146, 30], [134, 12], 40);
    drawSilkyStroke(ctx, w1.concat(w2.slice(1)), 13.8, opts.inkColor, 0.12, 0.44, 0.98);

    const t1 = sampleCubic([145, 86], [153, 79], [158, 76], [164, 72], 14);
    const t2 = sampleCubic([152, 104], [161, 102], [166, 101], [172, 100], 14);
    drawSilkyStroke(ctx, t1, 7.0, opts.inkColor, 0.2, 0.25, 0.92);
    drawSilkyStroke(ctx, t2, 6.5, opts.inkColor, 0.2, 0.25, 0.86);

    ctx.restore();
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function replaceHeadLink(selector: string, attrs: Record<string, string>): void {
  const head = document.head;
  if (!head) return;
  document.querySelectorAll(selector).forEach((el) => el.remove());
  const link = document.createElement('link');
  for (const [k, v] of Object.entries(attrs)) {
    link.setAttribute(k, v);
  }
  head.appendChild(link);
}

/**
 * Dynamically re-renders both:
 * 1. A solid 180×180 theme-matched `apple-touch-icon` PNG (so tapping "Add to Home Screen"
 *    in iOS Safari captures an app icon tailored to the user's active theme & Day/Night mode).
 * 2. A live 64×64 browser tab favicon that changes color immediately on theme switch.
 */
export function updateDynamicBrandIcons(
  palette: ThemePaletteDefinition,
  resolvedTheme: ResolvedTheme
): void {
  if (typeof document === 'undefined') return;
  const isDark = resolvedTheme === 'dark';
  const c = palette.colors;
  const sealColor = isDark ? c.nightStage : c.stage;
  const solidBg = isDark ? c.nightCanvas : c.oatmeal;
  const inkColor = isDark ? '#F4F2EC' : '#141413';

  const touchIconUrl = renderL4IconDataUrl({
    size: 180,
    solidBg,
    sealColor,
    inkColor,
  });
  if (touchIconUrl) {
    replaceHeadLink('link[rel="apple-touch-icon"]', {
      rel: 'apple-touch-icon',
      sizes: '180x180',
      href: touchIconUrl,
    });
  }

  const faviconUrl = renderL4IconDataUrl({
    size: 64,
    solidBg: null,
    sealColor,
    inkColor: '#141413',
  });
  if (faviconUrl) {
    replaceHeadLink('link[rel="icon"]', {
      rel: 'icon',
      type: 'image/png',
      sizes: '64x64',
      href: faviconUrl,
    });
  }
}
