import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, RefreshCw, Share2, X } from 'lucide-react';
import type { ResolvedTheme, SmokeEntry, ThemePaletteDefinition } from '../types/ember';
import { buildPostcardReport, toLocalDateKey } from '../utils/analytics';
import { renderPostcardPng, type PostcardPaperStyle } from '../engine/postcardRenderer';
import { soundEngine } from '../engine/soundEngine';
import { EditorialSlidingTrack } from './EditorialSlider';

interface PostcardModalProps {
  open: boolean;
  initialDays?: 7 | 30;
  entries: SmokeEntry[];
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  onClose: () => void;
}

export function PostcardModal({
  open,
  initialDays = 7,
  entries,
  theme,
  palette,
  onClose,
}: PostcardModalProps) {
  const [days, setDays] = useState<7 | 30>(initialDays);
  const [paperStyle, setPaperStyle] = useState<PostcardPaperStyle>(theme === 'dark' ? 'nocturne' : 'paper');
  const [noteIndex, setNoteIndex] = useState(0);
  const [customQuote, setCustomQuote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDays(initialDays);
      setPaperStyle(theme === 'dark' ? 'nocturne' : 'paper');
      setNoteIndex(0);
      setCustomQuote('');
      setSaveFeedback(null);
    }
  }, [open, initialDays, theme]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const report = useMemo(() => buildPostcardReport(entries, days, Date.now()), [entries, days]);

  const activeQuote = useMemo(() => {
    if (customQuote.trim()) return customQuote.trim();
    if (report.notes.length > 0) {
      return report.notes[noteIndex % report.notes.length].text;
    }
    return '慢一点，把节奏还给自己';
  }, [customQuote, report.notes, noteIndex]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void renderPostcardPng({
      report,
      palette,
      paperStyle,
      quoteText: activeQuote,
    }).then(({ dataUrl, blob }) => {
      if (cancelled) return;
      setPreviewUrl(dataUrl);
      setRenderedBlob(blob);
    });
    return () => {
      cancelled = true;
    };
  }, [open, report, palette, paperStyle, activeQuote]);

  const handleSaveOrShare = async () => {
    soundEngine.playSliderTick();
    if (!previewUrl) return;
    const filename = `ember-postcard-${days}d-${toLocalDateKey(Date.now())}.png`;

    // Prefer native iOS/Android Share Sheet with File so users can tap "存储图像" straight to Photos
    if (renderedBlob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([renderedBlob], filename, { type: 'image/png' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `Ember · ${days === 7 ? '周报' : '月报'}明信片`,
          });
          setSaveFeedback('已唤起系统分享，可直接存储至相册');
          return;
        }
      } catch (err) {
        // User canceled share sheet -> return silently; otherwise fall back to download
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    // Universal direct PNG download fallback (desktop & browsers without file share)
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setSaveFeedback('已下载高清明信片（1080×1440 PNG）');
  };

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="postcard-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--backdrop-scrim)] backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="postcard-modal-title"
        >
          <motion.div
            key="postcard-sheet"
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="pb-safe max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[26px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-5 pt-5 pb-6 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.28)] sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="postcard-modal-title"
                  className="font-editorial text-[21px] font-medium leading-tight text-[var(--ink-primary)]"
                >
                  余烬明信片 · <span className="italic font-normal text-[var(--ink-secondary)]">Postcard</span>
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                  长按图片或点击下方，保存 1080×1440 高清明信片
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭明信片预览"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Period & Paper Style Controls */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <EditorialSlidingTrack<'7' | '30'>
                layoutGroupId="postcard-period"
                value={String(days) as '7' | '30'}
                options={[
                  { value: '7', label: '近 7 日' },
                  { value: '30', label: '近 30 日' },
                ]}
                onChange={(v) => {
                  soundEngine.playSliderTick();
                  setDays(v === '30' ? 30 : 7);
                  setNoteIndex(0);
                }}
              />

              <EditorialSlidingTrack<PostcardPaperStyle>
                layoutGroupId="postcard-paper"
                value={paperStyle}
                options={[
                  { value: 'paper', label: '暖白纸' },
                  { value: 'nocturne', label: '暗夜纸' },
                ]}
                onChange={(v) => {
                  soundEngine.playSliderTick();
                  setPaperStyle(v);
                }}
              />
            </div>

            {/* Live Rendered High-DPI Postcard Image (supports native iOS long-press to save!) */}
            <div className="mt-4 flex justify-center">
              <div className="w-full max-w-[290px] overflow-hidden rounded-[20px] border border-[var(--paper-hairline)] bg-[var(--paper-oatmeal)] aspect-[3/4] flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`Ember ${days === 7 ? '近 7 日' : '近 30 日'}极简明信片`}
                    className="block h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-[12px] text-[var(--ink-muted)]">正在排版明信片…</span>
                )}
              </div>
            </div>

            {/* Footer Quote Picker / Custom One-Liner */}
            <div className="mt-4 flex items-center gap-2 rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-3.5 py-2">
              <input
                id="postcard-quote-input"
                name="postcardQuote"
                type="text"
                value={customQuote}
                onChange={(e) => setCustomQuote(e.target.value)}
                maxLength={24}
                placeholder={`底款一言：${activeQuote}`}
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                aria-label="自定义明信片底款一言"
              />
              {report.notes.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    setCustomQuote('');
                    setNoteIndex((i) => (i + 1) % report.notes.length);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--paper-recessed)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
                  title="切换本期记录过的其他一言"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>换一句</span>
                </button>
              )}
            </div>

            {saveFeedback && (
              <div className="mt-3 flex items-center justify-center gap-1.5 text-[12px] font-medium text-[var(--clay-deep)]">
                <Check className="h-3.5 w-3.5" />
                <span>{saveFeedback}</span>
              </div>
            )}

            {/* Save / Share Primary CTA */}
            <button
              type="button"
              onClick={handleSaveOrShare}
              disabled={!previewUrl}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-6 text-[14.5px] font-medium tracking-[0.02em] text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] active:scale-[0.985] disabled:opacity-50 transition"
            >
              {canShareFiles ? <Share2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              <span>保存明信片</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
