import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, Sparkles, Wind, X } from 'lucide-react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import {
  GLOW_MAX_TEXT_LEN,
  IS_GLOW_DEMO_MODE,
  countLiveGlowBeacons,
  type GlowBeacon,
  type GlowPrefs,
} from '../engine/glowService';
import {
  ROOFTOP_ANCHORS,
  getRiverfrontTransform,
  hitTestRooftop,
  renderRiverfrontScene,
  type RippleFlight,
} from '../engine/riverfrontCanvas';
import { soundEngine } from '../engine/soundEngine';
import { formatTimeHHMM } from '../utils/analytics';

interface NightWindowModalProps {
  open: boolean;
  beacons: GlowBeacon[];
  prefs: GlowPrefs;
  theme: ResolvedTheme;
  palette: ThemePaletteDefinition;
  reducedMotion?: boolean;
  onClose: () => void;
  onToggleHideDistrict: () => void;
  onPublishNote: (opts: { text: string; status: 'ignited' | 'pausing' }) => GlowBeacon | null;
  onSendRipple: (id: string) => boolean;
  onDismissBeacon: (id: string) => void;
  onReceiveSimulatedEcho: () => void;
  onResetDemo: () => void;
  onTriggerDemoWatchRipple: (fromDistrict: string) => void;
}

export function NightWindowModal({
  open,
  beacons,
  prefs,
  theme,
  palette,
  reducedMotion = false,
  onClose,
  onToggleHideDistrict,
  onPublishNote,
  onSendRipple,
  onDismissBeacon,
  onReceiveSimulatedEcho,
  onResetDemo,
  onTriggerDemoWatchRipple,
}: NightWindowModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(() => beacons[0]?.id ?? null);
  const [draft, setDraft] = useState('');
  const [ownStatus, setOwnStatus] = useState<'ignited' | 'pausing'>('ignited');
  const [echoNotice, setEchoNotice] = useState<string | null>(null);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 380, h: 288 });

  const panXRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPan: number;
    moved: boolean;
  } | null>(null);
  const flightsRef = useRef<RippleFlight[]>([]);
  const echoTimersRef = useRef<number[]>([]);

  // Keep selected beacon valid when list changes
  useEffect(() => {
    if (!beacons.length) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !beacons.some((b) => b.id === selectedId)) {
      setSelectedId(beacons[0].id);
    }
  }, [beacons, selectedId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      echoTimersRef.current.forEach((id) => window.clearTimeout(id));
      echoTimersRef.current = [];
    };
  }, []);

  // Measure canvas container cleanly when open
  useEffect(() => {
    if (!open) return;
    const el = canvasWrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const propsRef = useRef({
    beacons,
    selectedId,
    theme,
    palette,
    reducedMotion,
    hideDistrict: prefs.hideDistrict,
    canvasSize,
  });
  propsRef.current = {
    beacons,
    selectedId,
    theme,
    palette,
    reducedMotion,
    hideDistrict: prefs.hideDistrict,
    canvasSize,
  };

  // Real-time 60fps isometric NYC riverfront canvas loop while modal is open
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let rafId = 0;
    let lastDraw = 0;

    const tick = (nowPerf: number) => {
      const {
        beacons: curBeacons,
        selectedId: curSel,
        theme: curTheme,
        palette: curPalette,
        reducedMotion: curReduced,
        hideDistrict: curHide,
        canvasSize: curSize,
      } = propsRef.current;

      const hasFlights = flightsRef.current.length > 0;
      const budget = hasFlights ? 16 : curReduced ? 120 : 32;
      if (lastDraw > 0 && nowPerf - lastDraw < budget) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDraw = nowPerf;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(curSize.w * dpr);
      const targetH = Math.round(curSize.h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const nowMs = Date.now();
        // Prune finished flights
        flightsRef.current = flightsRef.current.filter((f) => nowMs - f.startedAtMs <= f.durationMs + 1150);
        renderRiverfrontScene(ctx, curSize.w, curSize.h, dpr, {
          nowMs,
          theme: curTheme,
          palette: curPalette,
          beacons: curBeacons,
          selectedBeaconId: curSel,
          panX: panXRef.current,
          flights: flightsRef.current,
          reducedMotion: curReduced,
          hideOwnDistrict: curHide,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  const selectedBeacon = useMemo(
    () => beacons.find((b) => b.id === selectedId) ?? beacons[0] ?? null,
    [beacons, selectedId]
  );

  const liveCount = useMemo(() => countLiveGlowBeacons(beacons), [beacons]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPan: panXRef.current,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }
    const { clampedPan } = getRiverfrontTransform(canvasSize.w, canvasSize.h, drag.startPan + dx);
    panXRef.current = clampedPan;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!drag.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const hit = hitTestRooftop(
        e.clientX - rect.left,
        e.clientY - rect.top,
        rect.width,
        rect.height,
        panXRef.current,
        beacons
      );
      if (hit) {
        soundEngine.playSliderTick();
        setSelectedId(hit.id);
      }
    }
  };

  const handleSelectNextRooftop = useCallback(() => {
    if (beacons.length <= 1) return;
    soundEngine.playSliderTick();
    const idx = beacons.findIndex((b) => b.id === selectedBeacon?.id);
    const next = beacons[(idx + 1) % beacons.length];
    if (next) setSelectedId(next.id);
  }, [beacons, selectedBeacon]);

  const handleRippleSelected = () => {
    if (!selectedBeacon || selectedBeacon.isOwn) return;
    const did = onSendRipple(selectedBeacon.id);
    const from = ROOFTOP_ANCHORS['west-village'];
    const to = ROOFTOP_ANCHORS[selectedBeacon.rooftopId];
    if (from && to) {
      flightsRef.current.push({
        from: [from.x, from.y],
        to: [to.x, to.y],
        color: selectedBeacon.status === 'pausing' ? '#85A98C' : '#D97757',
        startedAtMs: Date.now(),
        durationMs: 920,
      });
    }
    if (did) {
      soundEngine.playTimerChime();
    } else {
      soundEngine.playSliderTick();
    }
  };

  const handleDismissSelected = () => {
    if (!selectedBeacon) return;
    soundEngine.playAshTap();
    const idx = beacons.findIndex((b) => b.id === selectedBeacon.id);
    const remaining = beacons.filter((b) => b.id !== selectedBeacon.id);
    onDismissBeacon(selectedBeacon.id);
    if (remaining.length > 0) {
      setSelectedId(remaining[idx % remaining.length].id);
    } else {
      setSelectedId(null);
    }
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const created = onPublishNote({ text: draft, status: ownStatus });
    if (!created) return;
    soundEngine.playIgniteSpark();
    setDraft('');
    setSelectedId(created.id);
    setEchoNotice('已点亮你的楼顶夜窗 · 片刻后河对岸或许会有回响');

    // Demo mode: simulate a gentle return star leaping across Brooklyn Bridge 2.2s later
    if (IS_GLOW_DEMO_MODE) {
      const t1 = window.setTimeout(() => {
        const from = ROOFTOP_ANCHORS['dumbo'];
        const to = ROOFTOP_ANCHORS['west-village'];
        if (from && to) {
          flightsRef.current.push({
            from: [from.x, from.y],
            to: [to.x, to.y],
            color: '#85A98C',
            startedAtMs: Date.now(),
            durationMs: 960,
          });
        }
        soundEngine.playTimerChime();
        onReceiveSimulatedEcho();
        setEchoNotice('✦ 收到来自 DUMBO 河岸的一次回响');
      }, 2200);
      echoTimersRef.current.push(t1);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="night-window-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--backdrop-scrim)] backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="night-window-title"
        >
          <motion.div
            key="night-window-sheet"
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="pb-safe max-h-[92dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[26px] border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-5 pt-5 pb-5 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.32)] sm:rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    id="night-window-title"
                    className="font-editorial text-[22px] font-medium leading-tight text-[var(--ink-primary)]"
                  >
                    夜窗 · <span className="italic font-normal text-[var(--ink-secondary)]">Glow</span>
                  </h2>
                  {IS_GLOW_DEMO_MODE && (
                    <span className="rounded-full bg-[var(--clay-tint)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--clay-deep)]">
                      NYC · 演示
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
                  同城街区模糊坐标 · 绝不暴露门牌 · 零私信
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onToggleHideDistrict();
                  }}
                  className="whitespace-nowrap rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
                  title="切换是否显示所属模糊街区"
                >
                  {prefs.hideDistrict ? '隐为远方' : '显街区'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                  aria-label="关闭夜窗电台"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* A4 Isometric Pop-Up Paper Riverfront Map */}
            <div
              ref={canvasWrapRef}
              className="relative mt-3.5 h-[276px] w-full overflow-hidden rounded-[22px] border border-[var(--paper-hairline)] bg-[var(--paper-oatmeal)] sm:h-[296px]"
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                style={{ width: '100%', height: '100%', touchAction: 'none' }}
                className="block cursor-grab active:cursor-grabbing select-none"
                role="img"
                aria-label={`纽约东河立体折纸同城地图，此刻 ${liveCount} 处亮灯天台`}
              />

              <div className="pointer-events-none absolute top-2.5 left-3 right-3 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                <span className="font-editorial italic opacity-85">Lower Manhattan</span>
                <span className="font-editorial italic opacity-85">Brooklyn</span>
              </div>

              <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                <span>轻点任意天台 · 左右拖览东河</span>
                <span className="tabular-nums">{liveCount} 处亮灯</span>
              </div>
            </div>

            {/* Active Rooftop Note Card */}
            {selectedBeacon ? (
              <div className="mt-3.5 rounded-[20px] border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] px-4 py-3.5">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="truncate text-[var(--ink-muted)] tabular-nums">
                    {formatTimeHHMM(selectedBeacon.createdAtMs)} · {selectedBeacon.districtCn}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      selectedBeacon.status === 'pausing'
                        ? 'bg-[var(--earth-sage)] text-[var(--earth-sage-ink)]'
                        : selectedBeacon.status === 'ignited'
                          ? 'bg-[var(--clay-tint)] text-[var(--clay-deep)]'
                          : 'bg-[var(--paper-recessed)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selectedBeacon.status === 'pausing'
                          ? 'bg-[#6F9477]'
                          : selectedBeacon.status === 'ignited'
                            ? 'bg-[#D97757]'
                            : 'bg-[var(--ink-muted)]'
                      }`}
                    />
                    {selectedBeacon.status === 'pausing'
                      ? `静候中${selectedBeacon.pauseRemainingMin ? ` · 还剩 ${selectedBeacon.pauseRemainingMin}m` : ''}`
                      : selectedBeacon.status === 'ignited'
                        ? `点燃${selectedBeacon.tag ? ` · ${selectedBeacon.tag}` : ''}`
                        : '24h 余温'}
                  </span>
                </div>

                <p className="font-editorial mt-2.5 text-[16px] leading-[1.65] text-[var(--ink-primary)]">
                  “{selectedBeacon.text}”
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {selectedBeacon.isOwn ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--paper-recessed)] px-3 py-1.5 text-[12px] text-[var(--ink-secondary)] tabular-nums">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--clay-primary)]" />
                      <span>已收到 {selectedBeacon.ripplesCount} 次隔空星芒</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRippleSelected}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-all active:scale-[0.97] ${
                        selectedBeacon.status === 'pausing'
                          ? 'bg-[var(--earth-sage)] text-[var(--ink-primary)] hover:opacity-90'
                          : 'bg-[var(--clay-tint)] text-[var(--clay-deep)] border border-[var(--clay-border)] hover:opacity-90'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {selectedBeacon.hasRippledByMe
                          ? `已送去星芒 · ${selectedBeacon.ripplesCount}`
                          : selectedBeacon.status === 'pausing'
                            ? `顺着大桥送去星芒 · ${selectedBeacon.ripplesCount}`
                            : `隔空借一点光 · ${selectedBeacon.ripplesCount}`}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
                    <button
                      type="button"
                      onClick={handleSelectNextRooftop}
                      className="whitespace-nowrap rounded-full px-2 py-1 hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                    >
                      换座天台
                    </button>
                    <button
                      type="button"
                      onClick={handleDismissSelected}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors"
                      title="轻轻吹散这张纸条"
                    >
                      <Wind className="h-3 w-3" />
                      <span>吹散</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3.5 flex flex-col items-center rounded-[20px] bg-[var(--paper-canvas)] px-4 py-6 text-center">
                <p className="font-editorial text-[15px] text-[var(--ink-primary)]">河岸此刻一片静谧</p>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onResetDemo();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-surface)] px-3.5 py-1.5 text-[12px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重新点亮演示夜窗</span>
                </button>
              </div>
            )}

            {/* Demo experience trigger for C1 Pocket Watch cross-river companion ripple */}
            {IS_GLOW_DEMO_MODE && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[14px] bg-[var(--paper-recessed)]/75 px-3.5 py-2 text-[11.5px]">
                <span className="truncate text-[var(--ink-secondary)]">
                  {echoNotice ?? '演示联动：体验河对岸轻点「陪你」穿透回主舞台怀表'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onTriggerDemoWatchRipple(selectedBeacon?.districtCn ?? 'DUMBO 河岸');
                  }}
                  className="shrink-0 whitespace-nowrap rounded-full bg-[var(--paper-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--clay-deep)] shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:opacity-90"
                >
                  试看怀表涟漪
                </button>
              </div>
            )}

            {/* Bottom Note Composer to light up own rooftop */}
            <form onSubmit={handleSubmitNote} className="mt-3 flex items-center gap-1.5 rounded-full border border-[var(--paper-hairline)] bg-[var(--paper-canvas)] py-1.5 pr-1.5 pl-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSliderTick();
                  setOwnStatus((s) => (s === 'ignited' ? 'pausing' : 'ignited'));
                }}
                className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  ownStatus === 'pausing'
                    ? 'bg-[var(--earth-sage)] text-[var(--earth-sage-ink)]'
                    : 'bg-[var(--clay-tint)] text-[var(--clay-deep)]'
                }`}
                title="切换你楼顶的灯火状态"
              >
                {ownStatus === 'pausing' ? '静候' : '点燃'}
              </button>
              <input
                id="night-window-note-input"
                name="nightWindowNote"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={GLOW_MAX_TEXT_LEN}
                placeholder="在你的楼顶留一盏今夜灯火（36字内）…"
                aria-label="在你的楼顶留一盏今夜灯火"
                className="min-w-0 flex-1 bg-transparent px-1 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="shrink-0 whitespace-nowrap rounded-full bg-[var(--cta-bg)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--cta-ink)] hover:bg-[var(--cta-hover)] disabled:opacity-40 transition"
              >
                点亮
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
