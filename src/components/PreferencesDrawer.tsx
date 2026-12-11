import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, Pipette, Upload, X } from 'lucide-react';
import type { EmberSettings, ThemePaletteDefinition, ThemePreference } from '../types/ember';
import { CURATED_PALETTES, deriveCustomMattePalette, hexToHsl, hslToHex } from '../utils/themeEngine';
import { soundEngine } from '../engine/soundEngine';
import { EditorialSlidingTrack } from './EditorialSlider';

interface PreferencesDrawerProps {
  open: boolean;
  settings: EmberSettings;
  activePalette: ThemePaletteDefinition;
  entriesCount: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<EmberSettings>) => void;
  onExportJson: () => string;
  onImportJson: (text: string) => { ok: boolean; error?: string; count?: number };
  onLoadSampleData: () => void;
  onClearAllEntries: () => void;
}

export function PreferencesDrawer({
  open,
  settings,
  activePalette,
  entriesCount,
  onClose,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onLoadSampleData,
  onClearAllEntries,
}: PreferencesDrawerProps) {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const flashNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleDownloadJson = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ember-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice('ok', '本地 JSON 备份已下载');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = onImportJson(text);
    if (res.ok) flashNotice('ok', `已恢复 ${res.count ?? 0} 条记录`);
    else flashNotice('err', res.error ?? '导入失败');
    e.target.value = '';
  };

  const [customHue] = hexToHsl(settings.customHex);
  const customPreview = deriveCustomMattePalette(settings.customHex);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pref-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          style={{ backgroundColor: 'var(--backdrop-scrim)' }}
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preferences-title"
        >
          <motion.div
            key="pref-panel"
            initial={{ y: 36, opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="pb-safe flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-[var(--paper-hairline)] bg-[var(--paper-canvas)] shadow-[0_16px_48px_rgba(0,0,0,0.22)] sm:max-h-dvh sm:max-w-[440px] sm:rounded-none sm:rounded-l-[26px] sm:border-l sm:border-t-0"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--paper-hairline)] px-6 py-4">
              <div>
                <h2 id="preferences-title" className="font-editorial text-[21px] font-medium text-[var(--ink-primary)]">
                  偏好设置 · <span className="italic font-normal text-[var(--ink-secondary)]">Preferences</span>
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                  主题色彩、声音手感与本地隐私存档
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭偏好设置"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
              {notice && (
                <div
                  className={`rounded-[14px] px-4 py-2.5 text-[12.5px] ${
                    notice.type === 'ok'
                      ? 'border border-[var(--earth-sage)] bg-[var(--paper-oatmeal)] text-[var(--ink-primary)]'
                      : 'border border-[var(--clay-border)] bg-[var(--clay-tint)] text-[var(--earth-error)]'
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {/* SECTION 1: Appearance & Theme Studio */}
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    外观与主题 · Appearance
                  </h3>
                  <span className="text-[11.5px] text-[var(--ink-muted)]">
                    当前：{activePalette.name}
                  </span>
                </div>

                {/* Day / Night / Auto sliding track */}
                <div className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-4 py-3">
                  <div>
                    <div className="text-[14px] font-medium text-[var(--ink-primary)]">日夜模式</div>
                    <div className="text-[11.5px] text-[var(--ink-muted)]">纸感日间 ↔ 暖暗夜间</div>
                  </div>
                  <EditorialSlidingTrack<ThemePreference>
                    layoutGroupId="pref-theme-mode"
                    value={settings.theme}
                    options={[
                      { value: 'light', label: '日间' },
                      { value: 'dark', label: '夜间' },
                      { value: 'system', label: '自动' },
                    ]}
                    onChange={(theme) => onUpdateSettings({ theme })}
                  />
                </div>

                {/* Curated Edition 1 Palettes (Terracotta / Sage / Slate) */}
                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  {CURATED_PALETTES.map((p) => {
                    const selected = settings.paletteId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playSliderTick();
                          onUpdateSettings({ paletteId: p.id });
                        }}
                        className={`relative flex flex-col items-start rounded-[16px] border p-3 text-left transition-all ${
                          selected
                            ? 'border-[var(--clay-primary)] bg-[var(--clay-tint)]'
                            : 'border-[var(--paper-hairline)] bg-[var(--paper-surface)] hover:border-[var(--paper-strong)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="flex items-center gap-1">
                            <span
                              className="h-5 w-5 rounded-full border border-black/10"
                              style={{ backgroundColor: p.colors.stage }}
                            />
                            <span
                              className="h-3.5 w-3.5 -ml-2 rounded-full border border-white/60"
                              style={{ backgroundColor: p.colors.companion }}
                            />
                          </span>
                          {selected && <Check className="h-3.5 w-3.5 text-[var(--clay-primary)]" />}
                        </div>
                        <div className="mt-2.5 text-[13px] font-medium text-[var(--ink-primary)]">{p.name}</div>
                        <div className="font-editorial italic text-[12px] text-[var(--ink-muted)]">{p.enName}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Free Custom Color Claude-Matte Derivation Studio */}
                <div
                  className={`mt-3 rounded-[18px] border p-4 transition-colors ${
                    settings.paletteId === 'custom'
                      ? 'border-[var(--clay-primary)] bg-[var(--clay-tint)]'
                      : 'border-[var(--paper-hairline)] bg-[var(--paper-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Pipette className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                      <span className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                        自由取色 · 哑光智能派生
                      </span>
                    </div>
                    <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--paper-strong)]">
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{ backgroundColor: customPreview.colors.stage }}
                      />
                      <span className="font-mono">{customPreview.colors.stage}</span>
                      <input
                        type="color"
                        value={settings.customHex}
                        onChange={(e) =>
                          onUpdateSettings({ paletteId: 'custom', customHex: e.target.value })
                        }
                        className="sr-only"
                        aria-label="自由选择主题色"
                      />
                    </label>
                  </div>

                  {/* Silky Claude-Matte Hue Spectrum Slider */}
                  <div className="mt-3.5 py-1">
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={customHue}
                      onChange={(e) => {
                        const hue = Number(e.target.value);
                        onUpdateSettings({
                          paletteId: 'custom',
                          customHex: hslToHex(hue, 44, 54),
                        });
                      }}
                      aria-label="主题色相滑杆"
                      className="ember-hue-slider w-full cursor-pointer"
                      style={
                        {
                          background:
                            'linear-gradient(90deg, #C87B7B, #C89B6E, #B5B06B, #7EA383, #6E9BA0, #7088B0, #967DA8, #B87B94, #C87B7B)',
                          '--hue-thumb-fill': customPreview.colors.stage,
                        } as React.CSSProperties
                      }
                    />
                  </div>

                  {/* Derived 5-chip Matte Preview */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {[
                        customPreview.colors.canvas,
                        customPreview.colors.stage,
                        customPreview.colors.accent,
                        customPreview.colors.companion,
                        customPreview.colors.nightStage,
                      ].map((hex, i) => (
                        <span
                          key={i}
                          className="h-4 w-6 rounded-[5px] border border-[var(--paper-hairline)]"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[var(--ink-muted)]">自动柔和降噪，日夜皆宜</span>
                  </div>
                </div>
              </section>

              {/* SECTION 2: Sensory & Hand-Drawn Craft (Image 2 relocated cleanly!) */}
              <section>
                <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  感官与手绘动效 · Sensory
                </h3>

                <div className="divide-y divide-[var(--paper-hairline)] rounded-[18px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-4">
                  <div className="flex items-center justify-between gap-4 py-3.5">
                    <div>
                      <div className="text-[14px] font-medium text-[var(--ink-primary)]">程序化微拟音</div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                        Web Audio 实时合成擦火、纸响、滑杆与燃丝
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.soundEnabled}
                      onClick={() => {
                        const next = !settings.soundEnabled;
                        onUpdateSettings({ soundEnabled: next });
                        soundEngine.setEnabled(next);
                        if (next) soundEngine.playAshTap();
                      }}
                      className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                      style={{
                        backgroundColor: settings.soundEnabled
                          ? 'var(--clay-primary)'
                          : 'var(--paper-strong)',
                      }}
                    >
                      <span
                        className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                          settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-3.5">
                    <div>
                      <div className="text-[14px] font-medium text-[var(--ink-primary)]">
                        手绘笔触呼吸（Line Boil）
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                        关闭后笔触保持静止，仅保留 60fps 烟雾流动
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!settings.reducedBoil}
                      onClick={() => onUpdateSettings({ reducedBoil: !settings.reducedBoil })}
                      className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                      style={{
                        backgroundColor: !settings.reducedBoil
                          ? 'var(--clay-primary)'
                          : 'var(--paper-strong)',
                      }}
                    >
                      <span
                        className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                          !settings.reducedBoil ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* SECTION 3: Local Data Archive */}
              <section>
                <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  本地数据与备份 · Archive
                </h3>

                <div className="rounded-[18px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] p-4">
                  <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
                    所有记录仅保存在当前设备本地（当前共 <span className="tabular-nums font-medium text-[var(--ink-primary)]">{entriesCount}</span> 条），零云端追踪。
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-hover)] transition-colors"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                      <span>导出 JSON</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-hover)] transition-colors"
                    >
                      <Upload className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                      <span>导入备份</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleFileImport}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        onLoadSampleData();
                        flashNotice('ok', '已载入 7 日示例数据，可前往「踪迹 · Trace」预览');
                      }}
                      className="whitespace-nowrap rounded-full bg-[var(--paper-recessed)] px-3.5 py-1.5 text-[12px] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                    >
                      载入示例数据
                    </button>
                  </div>

                  {entriesCount > 0 && (
                    <div className="mt-3.5 border-t border-[var(--paper-hairline)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmClear) {
                            onClearAllEntries();
                            setConfirmClear(false);
                            flashNotice('ok', '已清空全部本地记录');
                          } else {
                            setConfirmClear(true);
                          }
                        }}
                        onBlur={() => setConfirmClear(false)}
                        className={`text-[12px] transition-colors ${
                          confirmClear
                            ? 'font-medium text-[var(--earth-error)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--earth-error)]'
                        }`}
                      >
                        {confirmClear ? '再次点击确认清空全部本地记录' : '清空全部记录'}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
