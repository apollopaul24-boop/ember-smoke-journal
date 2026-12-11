import { useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CONTEXT_TAGS } from '../utils/analytics';

interface BackfillModalProps {
  open: boolean;
  customTags: string[];
  onClose: () => void;
  onConfirm: (params: { timestamp: number; tag?: string }) => void;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BackfillModal({ open, customTags, onClose, onConfirm }: BackfillModalProps) {
  const [dateTimeStr, setDateTimeStr] = useState(() => toDatetimeLocalValue(Date.now() - 20 * 60000));
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);

  if (!open) return null;

  const allTags = [
    ...DEFAULT_CONTEXT_TAGS,
    ...customTags.filter((t) => !(DEFAULT_CONTEXT_TAGS as readonly string[]).includes(t)),
  ];

  const handleQuickOffset = (minutesAgo: number) => {
    setDateTimeStr(toDatetimeLocalValue(Date.now() - minutesAgo * 60000));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(dateTimeStr).getTime();
    const ts = Number.isFinite(parsed) ? Math.min(Date.now(), parsed) : Date.now();
    onConfirm({ timestamp: ts, tag: selectedTag });
    setSelectedTag(undefined);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/35 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="backfill-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] rounded-[24px] border border-[#E6E1D6] bg-[#FAF9F5] p-5 shadow-[0_12px_32px_-8px_rgba(31,30,29,0.18)]"
      >
        <div className="flex items-center justify-between">
          <h2 id="backfill-title" className="font-editorial text-[20px] font-medium text-[#1F1E1D]">
            补记一根
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8C867C] hover:bg-[#EBE7DF] hover:text-[#1F1E1D]"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-[12.5px] text-[#8C867C]">静默补录时间点，跳过燃烧演出并自动重算间隔。</p>

        {/* Quick Offset Chips */}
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
              className="whitespace-nowrap rounded-full bg-[#F1EDE4] px-3 py-1 text-[12px] text-[#5C5852] hover:bg-[#E6E1D6] hover:text-[#1F1E1D]"
            >
              {label as string}
            </button>
          ))}
        </div>

        <div className="mt-3.5">
          <label className="block text-[12px] font-medium text-[#5C5852]">时间点</label>
          <input
            type="datetime-local"
            required
            value={dateTimeStr}
            max={toDatetimeLocalValue(Date.now())}
            onChange={(e) => setDateTimeStr(e.target.value)}
            className="mt-1.5 w-full rounded-[14px] border border-[#E6E1D6] bg-white px-3.5 py-2.5 text-[14px] text-[#1F1E1D] tabular-nums"
          />
        </div>

        <div className="mt-4">
          <label className="block text-[12px] font-medium text-[#5C5852]">情境标签（可选）</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {allTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(active ? undefined : tag)}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] transition-colors ${
                    active
                      ? 'border border-[#E8C3B3] bg-[#FAF0EB] font-medium text-[#C15F3C]'
                      : 'border border-transparent bg-[#F2EFE9] text-[#5C5852] hover:bg-[#EBE7DF]'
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
            className="whitespace-nowrap rounded-full px-4 py-2 text-[13px] text-[#8C867C] hover:text-[#1F1E1D]"
          >
            取消
          </button>
          <button
            type="submit"
            className="whitespace-nowrap rounded-full bg-[#1F1E1D] px-5 py-2 text-[13px] font-medium text-[#FAF9F5] hover:bg-[#343230]"
          >
            确认补记
          </button>
        </div>
      </form>
    </div>
  );
}
