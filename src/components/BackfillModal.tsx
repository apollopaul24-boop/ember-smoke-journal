import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { soundEngine } from '../engine/soundEngine';
import { DEFAULT_CONTEXT_TAGS } from '../utils/analytics';

interface BackfillModalProps {
  open: boolean;
  initialTimestamp?: number;
  customTags: string[];
  onClose: () => void;
  onConfirm: (params: { timestamp: number; tag?: string }) => void;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BackfillModal({ open, initialTimestamp, customTags, onClose, onConfirm }: BackfillModalProps) {
  const [dateTimeStr, setDateTimeStr] = useState(() =>
    toDatetimeLocalValue(initialTimestamp ?? Date.now() - 20 * 60000)
  );
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setDateTimeStr(toDatetimeLocalValue(initialTimestamp ?? Date.now() - 20 * 60000));
    setSelectedTag(undefined);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialTimestamp, onClose]);

  const allTags = [
    ...DEFAULT_CONTEXT_TAGS,
    ...customTags.filter((t) => !(DEFAULT_CONTEXT_TAGS as readonly string[]).includes(t)),
  ];

  const handleQuickOffset = (minutesAgo: number) => {
    soundEngine.playSliderTick();
    setDateTimeStr(toDatetimeLocalValue(Date.now() - minutesAgo * 60000));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(dateTimeStr).getTime();
    const ts = Number.isFinite(parsed) ? Math.min(Date.now(), parsed) : Date.now();
    soundEngine.playAshTap();
    onConfirm({ timestamp: ts, tag: selectedTag });
    setSelectedTag(undefined);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="backfill-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ backgroundColor: 'var(--backdrop-scrim)' }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="backfill-title"
        >
          <motion.form
            key="backfill-sheet"
            initial={{ y: 24, opacity: 0.92, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-[24px] border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] p-5 shadow-[0_14px_36px_-8px_rgba(0,0,0,0.28)]"
          >
            <div className="flex items-center justify-between">
              <h2 id="backfill-title" className="font-editorial text-[21px] font-medium text-[var(--ink-primary)]">
                补记一根 · <span className="italic font-normal text-[var(--ink-secondary)]">Backfill</span>
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">静默补录时间点，跳过燃烧演出并自动重算间隔。</p>

            <div className="mt-4 flex flex-wrap gap-2">
              {[
                ['15 分钟前', 15],
                ['30 分钟前', 30],
                ['1 小时前', 60],
                ['2 小时前', 120],
              ].map(([label, mins]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={() => handleQuickOffset(mins as number)}
                  className="whitespace-nowrap rounded-full bg-[var(--paper-oatmeal)] px-3 py-1 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                >
                  {label as string}
                </button>
              ))}
            </div>

            <div className="mt-3.5">
              <label className="block text-[12px] font-medium text-[var(--ink-secondary)]">时间点</label>
              <input
                type="datetime-local"
                required
                value={dateTimeStr}
                max={toDatetimeLocalValue(Date.now())}
                onChange={(e) => setDateTimeStr(e.target.value)}
                className="mt-1.5 w-full rounded-[14px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3.5 py-2.5 text-[14px] text-[var(--ink-primary)] tabular-nums"
              />
            </div>

            <div className="mt-4">
              <label className="block text-[12px] font-medium text-[var(--ink-secondary)]">情境标签（可选）</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {allTags.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        setSelectedTag(active ? undefined : tag);
                      }}
                      className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] transition-colors ${
                        active
                          ? 'border border-[var(--clay-border)] bg-[var(--clay-tint)] font-medium text-[var(--clay-deep)]'
                          : 'border border-transparent bg-[var(--paper-recessed)] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="whitespace-nowrap rounded-full px-4 py-2 text-[13px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
              >
                取消
              </button>
              <button
                type="submit"
                className="whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-5 py-2 text-[13px] font-medium text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] transition-colors"
              >
                确认补记
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
