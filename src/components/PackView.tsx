import { useRef, useState } from 'react';
import { Check, Download, Plus, Upload } from 'lucide-react';
import type { BurnMode, EmberSettings, PackPreset, ResolvedTheme, ThemePreference } from '../types/ember';
import { ClaudeSpotArt } from './ClaudeArt';
import { soundEngine } from '../engine/soundEngine';

interface PackViewProps {
  packs: PackPreset[];
  activePack: PackPreset;
  settings: EmberSettings;
  resolvedTheme: ResolvedTheme;
  entriesCount: number;
  onUpdateSettings: (patch: Partial<EmberSettings>) => void;
  onSavePack: (pack: PackPreset, setActive?: boolean) => void;
  onOpenBackfill: () => void;
  onExportJson: () => string;
  onImportJson: (text: string) => { ok: boolean; error?: string; count?: number };
  onLoadSampleData: () => void;
  onClearAllEntries: () => void;
}

export function PackView({
  packs,
  activePack,
  settings,
  resolvedTheme,
  entriesCount,
  onUpdateSettings,
  onSavePack,
  onOpenBackfill,
  onExportJson,
  onImportJson,
  onLoadSampleData,
  onClearAllEntries,
}: PackViewProps) {
  const [packDrawerOpen, setPackDrawerOpen] = useState(false);
  const [creatingPack, setCreatingPack] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTar, setNewTar] = useState('8');
  const [newNic, setNewNic] = useState('0.8');
  const [newPrice, setNewPrice] = useState('26');
  const [newSticks, setNewSticks] = useState('20');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3500);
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
    flashNotice('ok', `已切换口粮为「${pack.name}」`);
  };

  const handleDownloadJson = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `ember-backup-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice('ok', '本地 JSON 备份已下载');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = onImportJson(text);
    if (res.ok) {
      flashNotice('ok', `已恢复 ${res.count ?? 0} 条记录`);
    } else {
      flashNotice('err', res.error ?? '导入失败');
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-5 pb-6">
      <h1 className="font-editorial text-[26px] sm:text-[28px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
        口粮 · <span className="italic font-normal text-[var(--ink-secondary)]">Blend</span>
      </h1>

      <div className="flex items-center justify-center rounded-[22px] bg-[var(--paper-oatmeal)] py-4">
        <ClaudeSpotArt variant="settings-dial" width={190} height={124} theme={resolvedTheme} />
      </div>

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

        {/* Appearance Theme Mode (Day / Night / System) */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">外观模式</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">日间羊皮纸 ↔ 深夜暖黑曜石</div>
          </div>
          <div className="inline-flex rounded-full bg-[var(--paper-recessed)] p-1 text-[12.5px]">
            {(
              [
                ['light', '日间'],
                ['dark', '夜间'],
                ['system', '自动'],
              ] as Array<[ThemePreference, string]>
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSettings({ theme: t })}
                className={`whitespace-nowrap rounded-full px-3 py-1 transition-colors ${
                  settings.theme === t
                    ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Daily Soft Quota */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">每日柔和配额</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">超额仅温和提示，不制造焦虑</div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ dailyQuota: Math.max(1, settings.dailyQuota - 1) })}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[15px] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
              aria-label="减少每日配额"
            >
              −
            </button>
            <span className="min-w-[56px] text-center text-[14.5px] font-medium tabular-nums text-[var(--ink-primary)]">
              {settings.dailyQuota} 支
            </span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ dailyQuota: Math.min(40, settings.dailyQuota + 1) })}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[15px] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
              aria-label="增加每日配额"
            >
              +
            </button>
          </div>
        </div>

        {/* Target Interval */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">理想间隔参考</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">用于觉察间隔是否稳步拉长</div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ targetIntervalMin: Math.max(30, settings.targetIntervalMin - 15) })
              }
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[15px] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
              aria-label="减少理想间隔"
            >
              −
            </button>
            <span className="min-w-[56px] text-center text-[14px] font-medium tabular-nums text-[var(--ink-primary)]">
              {settings.targetIntervalMin} 分
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ targetIntervalMin: Math.min(240, settings.targetIntervalMin + 15) })
              }
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] text-[15px] text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)]"
              aria-label="增加理想间隔"
            >
              +
            </button>
          </div>
        </div>

        {/* Default Burn Ritual Mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">默认燃烧仪式</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">主舞台可随时一键切换</div>
          </div>
          <div className="inline-flex rounded-full bg-[var(--paper-recessed)] p-1 text-[12.5px]">
            {(
              [
                ['ritual', '2.8s 微仪式'],
                ['live', '实时陪抽'],
              ] as Array<[BurnMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdateSettings({ defaultMode: m })}
                className={`whitespace-nowrap rounded-full px-3 py-1 transition-colors ${
                  settings.defaultMode === m
                    ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Burn Duration */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">陪抽参考时长</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">切到后台仍按真实时间持续计时</div>
          </div>
          <div className="inline-flex rounded-full bg-[var(--paper-recessed)] p-1 text-[12.5px]">
            {[3, 5, 7].map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => onUpdateSettings({ liveDurationMin: min })}
                className={`whitespace-nowrap rounded-full px-3 py-1 tabular-nums transition-colors ${
                  settings.liveDurationMin === min
                    ? 'bg-[var(--paper-surface)] font-medium text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {min} 分
              </button>
            ))}
          </div>
        </div>

        {/* Procedural Micro-Foley Switch */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">程序化微拟音</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">Web Audio 实时合成擦火、纸响与燃丝</div>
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
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.soundEnabled ? 'bg-[var(--clay-primary)]' : 'bg-[var(--paper-strong)]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                settings.soundEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Hand-Drawn Line Boil Toggle */}
        <div className="flex items-center justify-between gap-4 py-4">
          <div>
            <div className="text-[14.5px] font-medium text-[var(--ink-primary)]">手绘笔触呼吸（Line Boil）</div>
            <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">关闭后笔触保持静止，仅保留 60fps 烟雾流动</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!settings.reducedBoil}
            onClick={() => onUpdateSettings({ reducedBoil: !settings.reducedBoil })}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              !settings.reducedBoil ? 'bg-[var(--clay-primary)]' : 'bg-[var(--paper-strong)]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                !settings.reducedBoil ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Bottom Data & Backfill Actions */}
      <div className="flex flex-col items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onOpenBackfill}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-6 py-2.5 text-[13.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-recessed)] transition-colors"
        >
          <Plus className="h-4 w-4 text-[var(--clay-primary)]" />
          <span>补记过去一根</span>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[12.5px] text-[var(--ink-muted)]">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1 whitespace-nowrap hover:text-[var(--ink-primary)] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出本地 JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 whitespace-nowrap hover:text-[var(--ink-primary)] transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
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
              flashNotice('ok', '已载入 7 日示例节律数据，可前往「踪迹 · Trace」预览图表');
            }}
            className="whitespace-nowrap hover:text-[var(--ink-primary)] transition-colors"
          >
            载入示例数据
          </button>

          {entriesCount > 0 && (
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
              className={`whitespace-nowrap transition-colors ${
                confirmClear ? 'font-medium text-[var(--earth-error)]' : 'hover:text-[var(--earth-error)]'
              }`}
            >
              {confirmClear ? '再次点击确认清空' : '清空记录'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
