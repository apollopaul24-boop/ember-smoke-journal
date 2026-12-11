import { useState } from 'react';
import { Check, Plus, SlidersHorizontal } from 'lucide-react';
import type { BurnMode, EmberSettings, PackPreset, ResolvedTheme } from '../types/ember';
import { formatDurationClock } from '../utils/analytics';
import { ClaudeSpotArt } from './ClaudeArt';
import { EditorialSlider, EditorialSlidingTrack } from './EditorialSlider';

interface PackViewProps {
  packs: PackPreset[];
  activePack: PackPreset;
  settings: EmberSettings;
  resolvedTheme: ResolvedTheme;
  accentColor: string;
  onUpdateSettings: (patch: Partial<EmberSettings>) => void;
  onSavePack: (pack: PackPreset, setActive?: boolean) => void;
  onOpenBackfill: () => void;
  onOpenPreferences: () => void;
}

function formatIntervalLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} 分`;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function PackView({
  packs,
  activePack,
  settings,
  resolvedTheme,
  accentColor,
  onUpdateSettings,
  onSavePack,
  onOpenBackfill,
  onOpenPreferences,
}: PackViewProps) {
  const [packDrawerOpen, setPackDrawerOpen] = useState(false);
  const [creatingPack, setCreatingPack] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTar, setNewTar] = useState('8');
  const [newNic, setNewNic] = useState('0.8');
  const [newPrice, setNewPrice] = useState('26');
  const [newSticks, setNewSticks] = useState('20');
  const [notice, setNotice] = useState<string | null>(null);

  const flashNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const handleCreatePack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const pack: PackPreset = {
      id: `custom_${Date.now()}`,
      name: cleanName,
      tarMg: Math.max(0.5, Number(newTar) || 8),
      nicotineMg: Math.max(0.1, Number(newNic) || 0.8),
      pricePerPack: Math.max(1, Number(newPrice) || 26),
      sticksPerPack: Math.max(1, Math.round(Number(newSticks) || 20)),
    };
    onSavePack(pack, true);
    setNewName('');
    setCreatingPack(false);
    setPackDrawerOpen(false);
    flashNotice(`已切换口粮为「${pack.name}」`);
  };

  return (
    <div className="flex flex-col gap-5 pb-6">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-editorial text-[26px] sm:text-[28px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
          口粮 · <span className="italic font-normal text-[var(--ink-secondary)]">Blend</span>
        </h1>
        <span className="text-[12px] text-[var(--ink-muted)]">口粮与燃烧节律</span>
      </div>

      {/* Fusion Settings Art Tile synced with active theme accent */}
      <div className="flex items-center justify-center rounded-[22px] bg-[var(--paper-oatmeal)] py-4">
        <ClaudeSpotArt
          variant="settings-dial"
          width={190}
          height={124}
          theme={resolvedTheme}
          accentColor={accentColor}
        />
      </div>

      {notice && (
        <div className="rounded-[14px] border border-[var(--clay-border)] bg-[var(--clay-tint)] px-4 py-2.5 text-[12.5px] text-[var(--ink-primary)]">
          {notice}
        </div>
      )}

      <div className="divide-y divide-[var(--paper-hairline)] border-y border-[var(--paper-hairline)]">
        {/* Active Pack Preset */}
        <div className="py-4">
          <button
            type="button"
            onClick={() => setPackDrawerOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div>
              <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">当前口粮</div>
              <div className="mt-0.5 text-[12.5px] text-[var(--ink-muted)] tabular-nums">
                {activePack.name} · 焦油 {activePack.tarMg}mg · 烟碱 {activePack.nicotineMg}mg · ¥{activePack.pricePerPack}
              </div>
            </div>
            <span className="whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3 py-1 text-[12px] text-[var(--ink-secondary)]">
              {packDrawerOpen ? '收起' : '更换'}
            </span>
          </button>

          {packDrawerOpen && (
            <div className="mt-3.5 space-y-2 rounded-[16px] bg-[var(--paper-recessed)] p-3">
              {packs.map((p) => {
                const active = p.id === activePack.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ activePackId: p.id });
                      setPackDrawerOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border border-[var(--clay-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)]'
                        : 'hover:bg-[var(--paper-canvas)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <div>
                      <div className="text-[13.5px] font-medium">{p.name}</div>
                      <div className="text-[11.5px] text-[var(--ink-muted)] tabular-nums">
                        焦油 {p.tarMg}mg · 烟碱 {p.nicotineMg}mg · ¥{p.pricePerPack}/{p.sticksPerPack}支
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-[var(--clay-primary)]" />}
                  </button>
                );
              })}

              {!creatingPack ? (
                <button
                  type="button"
                  onClick={() => setCreatingPack(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-dashed border-[var(--paper-strong)] py-2 text-[12.5px] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>新增自定义口粮</span>
                </button>
              ) : (
                <form onSubmit={handleCreatePack} className="space-y-2.5 rounded-[12px] bg-[var(--paper-canvas)] p-3">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="口粮名称（如：玉溪软、七星蓝莓）"
                    className="w-full rounded-[10px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3 py-2 text-[13px] text-[var(--ink-primary)]"
                  />
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    <label className="flex flex-col gap-1 text-[var(--ink-secondary)]">
                      <span>焦油 (mg)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={newTar}
                        onChange={(e) => setNewTar(e.target.value)}
                        className="rounded-[10px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-[var(--ink-primary)] tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[var(--ink-secondary)]">
                      <span>烟碱 (mg)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={newNic}
                        onChange={(e) => setNewNic(e.target.value)}
                        className="rounded-[10px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-[var(--ink-primary)] tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[var(--ink-secondary)]">
                      <span>单包价格 (¥)</span>
                      <input
                        type="number"
                        step="1"
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="rounded-[10px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-[var(--ink-primary)] tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[var(--ink-secondary)]">
                      <span>每包支数</span>
                      <input
                        type="number"
                        step="1"
                        value={newSticks}
                        onChange={(e) => setNewSticks(e.target.value)}
                        className="rounded-[10px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-[var(--ink-primary)] tabular-nums"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCreatingPack(false)}
                      className="whitespace-nowrap rounded-full px-3 py-1 text-[12px] text-[var(--ink-muted)]"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      className="whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-4 py-1 text-[12px] text-[var(--cta-ink)]"
                    >
                      保存并选用
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Daily Soft Quota — Tactile Theme-Reactive Slider */}
        <EditorialSlider
          label="每日柔和配额"
          description="超额仅温和提示，不制造焦虑"
          value={settings.dailyQuota}
          min={1}
          max={30}
          step={1}
          formatValue={(v) => `${v} 支`}
          marks={[
            { value: 1, label: '1' },
            { value: 8, label: '8 支' },
            { value: 15, label: '15' },
            { value: 20, label: '20' },
            { value: 30, label: '30' },
          ]}
          onChange={(dailyQuota) => onUpdateSettings({ dailyQuota })}
        />

        {/* Target Interval Reference — Tactile Theme-Reactive Slider */}
        <EditorialSlider
          label="理想间隔参考"
          description="用于觉察每次点燃间隔是否稳步拉长"
          value={settings.targetIntervalMin}
          min={15}
          max={240}
          step={5}
          formatValue={formatIntervalLabel}
          marks={[
            { value: 15, label: '15m' },
            { value: 60, label: '1h' },
            { value: 120, label: '2h' },
            { value: 180, label: '3h' },
            { value: 240, label: '4h' },
          ]}
          onChange={(targetIntervalMin) => onUpdateSettings({ targetIntervalMin })}
        />

        {/* Default Burn Ritual Mode — Spring Sliding Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">默认燃烧仪式</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">主舞台可随时一键切换</div>
          </div>
          <EditorialSlidingTrack<BurnMode>
            layoutGroupId="blend-burn-mode"
            value={settings.defaultMode}
            options={[
              { value: 'ritual', label: '2.8s 微仪式' },
              { value: 'live', label: '实时陪抽' },
            ]}
            onChange={(defaultMode) => onUpdateSettings({ defaultMode })}
          />
        </div>

        {/* Live Burn Duration — Second-Accurate Tactile Slider (01:00 – 10:00, step 1s) */}
        <EditorialSlider
          label="陪抽参考时长"
          description="精确到秒 · 切到后台仍按真实时间持续计时"
          value={settings.liveDurationSec}
          min={60}
          max={600}
          step={1}
          fineAdjustStep={1}
          formatValue={formatDurationClock}
          marks={[
            { value: 60, label: '1:00' },
            { value: 180, label: '3:00' },
            { value: 300, label: '5:00' },
            { value: 420, label: '7:00' },
            { value: 600, label: '10:00' },
          ]}
          onChange={(liveDurationSec) => onUpdateSettings({ liveDurationSec })}
        />
      </div>

      {/* Clean Bottom Actions + Quiet Pointer to Dedicated Preferences Drawer */}
      <div className="flex flex-col items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onOpenBackfill}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-6 py-2.5 text-[13.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] transition-colors"
        >
          <Plus className="h-4 w-4 text-[var(--clay-primary)]" />
          <span>补记过去一根</span>
        </button>

        <button
          type="button"
          onClick={onOpenPreferences}
          className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>前往「偏好设置」调整主题色、微拟音与数据备份</span>
        </button>
      </div>
    </div>
  );
}
