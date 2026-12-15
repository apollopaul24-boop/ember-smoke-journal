import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, RotateCcw, Sparkles, Sun, Wind, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import {
  GLOW_MAX_TEXT_LEN,
  IS_GLOW_DEMO_MODE,
  countLiveGlowBeacons,
  type GlowBeacon,
  type GlowPrefs,
} from '../engine/glowService';
import {
  getDioramaViewport,
  getPaperMapAssetUrl,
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
  const [mapTheme, setMapTheme] = useState<ResolvedTheme>(theme);
  const [zoom, setZoom] = useState(1.04);
  const [draft, setDraft] = useState('');
  const [ownStatus, setOwnStatus] = useState<'ignited' | 'pausing'>('ignited');
  const [echoNotice, setEchoNotice] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 390, h: 720 });

  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const flightsRef = useRef<RippleFlight[]>([]);
  const echoTimersRef = useRef<number[]>([]);

  // Preload both V1 (midnight) and V4 (daylight) handmade paper dioramas smoothly
  const imagesRef = useRef<{
    dark: HTMLImageElement | null;
    light: HTMLImageElement | null;
    loadedAt: Record<ResolvedTheme, number>;
  }>({
    dark: null,
    light: null,
    loadedAt: { dark: 0, light: 0 },
  });

  useEffect(() => {
    if (!open) return;
    setMapTheme(theme);
    setZoom(1.04);
    panRef.current = { x: 0, y: 0 };
  }, [open, theme]);

  useEffect(() => {
    if (!open) return;
    (['dark', 'light'] as const).forEach((mode) => {
      if (imagesRef.current[mode]) return;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        imagesRef.current.loadedAt[mode] = performance.now();
      };
      img.src = getPaperMapAssetUrl(mode);
      imagesRef.current[mode] = img;
    });
  }, [open]);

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

  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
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
    mapTheme,
    zoom,
    reducedMotion,
    hideDistrict: prefs.hideDistrict,
    canvasSize,
  });
  propsRef.current = {
    beacons,
    selectedId,
    mapTheme,
    zoom,
    reducedMotion,
    hideDistrict: prefs.hideDistrict,
    canvasSize,
  };

  // Unified 60fps Canvas loop: full-bleed V1/V4 paper diorama + live dry-brush smoke, stars & bridge flights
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
        mapTheme: curMapTheme,
        zoom: curZoom,
        reducedMotion: curReduced,
        hideDistrict: curHide,
        canvasSize: curSize,
      } = propsRef.current;

      const hasFlights = flightsRef.current.length > 0;
      const budget = hasFlights ? 16 : curReduced ? 110 : 32;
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
        flightsRef.current = flightsRef.current.filter((f) => nowMs - f.startedAtMs <= f.durationMs + 1200);
        const img = imagesRef.current[curMapTheme];
        const loadedAt = imagesRef.current.loadedAt[curMapTheme];
        const fade = loadedAt > 0 ? Math.min(1, (nowPerf - loadedAt) / 260) : img?.complete ? 1 : 0;

        renderRiverfrontScene(ctx, curSize.w, curSize.h, dpr, {
          nowMs,
          mapTheme: curMapTheme,
          backdropImg: img,
          imageFade: fade,
          beacons: curBeacons,
          selectedBeaconId: curSel,
          panX: panRef.current.x,
          panY: panRef.current.y,
          zoom: curZoom,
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
  const isMapDark = mapTheme === 'dark';

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panRef.current.x,
      startPanY: panRef.current.y,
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
    const vp = getDioramaViewport(
      canvasSize.w,
      canvasSize.h,
      drag.startPanX + dx,
      drag.startPanY + dy,
      zoom
    );
    panRef.current = { x: vp.clampedPanX, y: vp.clampedPanY };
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
        panRef.current.x,
        panRef.current.y,
        zoom,
        mapTheme,
        beacons
      );
      if (hit) {
        soundEngine.playSliderTick();
        setSelectedId(hit.id);
      }
    }
  };

  const handleToggleZoom = () => {
    soundEngine.playSliderTick();
    setZoom((z) => {
      const next = z > 1.2 ? 1.04 : 1.42;
      const vp = getDioramaViewport(canvasSize.w, canvasSize.h, panRef.current.x, panRef.current.y, next);
      panRef.current = { x: vp.clampedPanX, y: vp.clampedPanY };
      return next;
    });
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
    flightsRef.current.push({
      fromId: 'west-village',
      toId: selectedBeacon.rooftopId,
      color: selectedBeacon.status === 'pausing' ? (isMapDark ? '#9AC5A3' : '#4E7557') : '#D97757',
      startedAtMs: Date.now(),
      durationMs: 920,
    });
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
    setEchoNotice('已点亮你的纸楼屋顶 · 河对岸片刻后或许会有回响');

    if (IS_GLOW_DEMO_MODE) {
      const t1 = window.setTimeout(() => {
        flightsRef.current.push({
          fromId: 'dumbo',
          toId: 'west-village',
          color: isMapDark ? '#9AC5A3' : '#4E7557',
          startedAtMs: Date.now(),
          durationMs: 960,
        });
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--backdrop-scrim)] backdrop-blur-[3px] sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="night-window-title"
        >
          {/* Full-bleed V1 / V4 Handmade Paper Diorama Container */}
          <motion.div
            key="night-window-sheet"
            ref={stageRef}
            initial={{ opacity: 0, y: 28, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className={`relative flex h-[88dvh] max-h-[780px] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[28px] border shadow-[0_28px_64px_-20px_rgba(0,0,0,0.42)] sm:h-[750px] sm:rounded-[28px] ${
              isMapDark
                ? 'border-white/12 bg-[#161514] text-[#F4F2EC]'
                : 'border-black/10 bg-[#ECE7DC] text-[#1F1E1D]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Full-bleed 60fps Paper Diorama Canvas */}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              style={{ width: '100%', height: '100%', touchAction: 'none' }}
              className="absolute inset-0 z-0 block cursor-grab active:cursor-grabbing select-none"
              role="img"
              aria-label={`纽约东河${isMapDark ? '午夜' : '白昼'}手工纸雕沙盘，此刻 ${liveCount} 处亮灯天台`}
            />

            {/* Soft Top & Bottom Editorial Scrims (preserve 80%+ crisp paper artwork) */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28"
              style={{
                background: isMapDark
                  ? 'linear-gradient(180deg, rgba(16,15,14,0.82) 0%, rgba(16,15,14,0.42) 58%, rgba(16,15,14,0) 100%)'
                  : 'linear-gradient(180deg, rgba(246,243,234,0.92) 0%, rgba(246,243,234,0.52) 60%, rgba(246,243,234,0) 100%)',
              }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-72"
              style={{
                background: isMapDark
                  ? 'linear-gradient(0deg, rgba(16,15,14,0.95) 0%, rgba(16,15,14,0.74) 55%, rgba(16,15,14,0) 100%)'
                  : 'linear-gradient(0deg, rgba(246,243,234,0.96) 0%, rgba(246,243,234,0.78) 55%, rgba(246,243,234,0) 100%)',
              }}
            />

            {/* Floating Top Chrome */}
            <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 px-4 pt-4">
              <div className="pointer-events-auto">
                <div className="flex items-center gap-2">
                  <h2
                    id="night-window-title"
                    className={`font-editorial text-[21px] font-medium leading-tight ${
                      isMapDark ? 'text-[#F4F2EC]' : 'text-[#141413]'
                    }`}
                  >
                    夜窗 ·{' '}
                    <span className={`italic font-normal ${isMapDark ? 'text-[#C2BCB2]' : 'text-[#6A645B]'}`}>
                      Glow
                    </span>
                  </h2>
                  {IS_GLOW_DEMO_MODE && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium backdrop-blur-md ${
                        isMapDark
                          ? 'bg-[#D97757]/22 text-[#F3B097] border border-[#D97757]/35'
                          : 'bg-[#F4E5DE]/90 text-[#964527] border border-[#E2C3B4]'
                      }`}
                    >
                      NYC · 演示
                    </span>
                  )}
                </div>
                <p className={`mt-0.5 text-[11px] ${isMapDark ? 'text-[#C4BEB3]/80' : 'text-[#5C574F]/85'}`}>
                  街区级模糊坐标 · 拖拽细看纸雕东河
                </p>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                {/* Day / Night Twin Paper Diorama Switcher */}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    setMapTheme((m) => (m === 'dark' ? 'light' : 'dark'));
                  }}
                  className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium backdrop-blur-md transition-colors ${
                    isMapDark
                      ? 'border-white/14 bg-[#1C1B19]/75 text-[#E8E2D7] hover:bg-[#2A2825]/85'
                      : 'border-black/10 bg-[#FAF9F5]/85 text-[#3F3B35] hover:bg-white'
                  }`}
                  title="切换白昼 / 午夜手工纸雕沙盘"
                  aria-label="切换白昼或午夜纸雕沙盘"
                >
                  {isMapDark ? <Moon className="h-3.5 w-3.5 text-[#E8C29B]" /> : <Sun className="h-3.5 w-3.5 text-[#C15F3C]" />}
                  <span>{isMapDark ? '午夜' : '白昼'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleZoom}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    isMapDark
                      ? 'border-white/14 bg-[#1C1B19]/75 text-[#DCD6CC] hover:bg-[#2A2825]/85'
                      : 'border-black/10 bg-[#FAF9F5]/85 text-[#47433D] hover:bg-white'
                  }`}
                  title={zoom > 1.2 ? '还原全景' : '放大细看纸雕街区'}
                  aria-label={zoom > 1.2 ? '还原全景' : '放大细看纸雕街区'}
                >
                  {zoom > 1.2 ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    isMapDark
                      ? 'border-white/14 bg-[#1C1B19]/75 text-[#DCD6CC] hover:bg-[#2A2825]/85'
                      : 'border-black/10 bg-[#FAF9F5]/85 text-[#47433D] hover:bg-white'
                  }`}
                  aria-label="关闭夜窗电台"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Bottom Floating Translucent Editorial Dock */}
            <div className="pb-safe pointer-events-none relative z-20 mt-auto flex flex-col gap-2 px-4 pb-4">
              {/* Quiet Status Pills */}
              <div className="pointer-events-auto flex items-center justify-between gap-2 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    onToggleHideDistrict();
                  }}
                  className={`rounded-full px-2.5 py-1 backdrop-blur-md transition-colors ${
                    isMapDark
                      ? 'bg-[#171614]/68 text-[#DDD7CC] border border-white/10'
                      : 'bg-[#FAF9F5]/82 text-[#45403A] border border-black/8'
                  }`}
                >
                  {prefs.hideDistrict ? '你：隐为远方' : '你：下城 · 显街区'}
                </button>

                <span
                  className={`rounded-full px-2.5 py-1 tabular-nums backdrop-blur-md ${
                    isMapDark
                      ? 'bg-[#171614]/68 text-[#DDD7CC] border border-white/10'
                      : 'bg-[#FAF9F5]/82 text-[#45403A] border border-black/8'
                  }`}
                >
                  此刻 {liveCount} 处亮灯
                </span>
              </div>

              {/* Active Rooftop Glass Paper Card */}
              {selectedBeacon ? (
                <div
                  className={`pointer-events-auto rounded-[22px] border px-4 py-3.5 backdrop-blur-md ${
                    isMapDark
                      ? 'border-white/12 bg-[#181715]/84 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.55)]'
                      : 'border-black/9 bg-white/88 shadow-[0_14px_30px_-18px_rgba(20,20,19,0.22)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className={`truncate tabular-nums ${isMapDark ? 'text-[#BDB7AC]' : 'text-[#6D675E]'}`}>
                      {formatTimeHHMM(selectedBeacon.createdAtMs)} · {selectedBeacon.districtCn}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                        selectedBeacon.status === 'pausing'
                          ? isMapDark
                            ? 'bg-[#7D9C82]/22 text-[#BEDAC4]'
                            : 'bg-[#E6EFE8] text-[#3B5B42]'
                          : selectedBeacon.status === 'ignited'
                            ? isMapDark
                              ? 'bg-[#D97757]/22 text-[#F5B59D]'
                              : 'bg-[#F4E6DF] text-[#9A482A]'
                            : isMapDark
                              ? 'bg-white/8 text-[#B2ACA1]'
                              : 'bg-[#EFECE3] text-[#7A746A]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          selectedBeacon.status === 'pausing'
                            ? 'bg-[#7D9C82]'
                            : selectedBeacon.status === 'ignited'
                              ? 'bg-[#D97757]'
                              : 'bg-[#9C958A]'
                        }`}
                      />
                      {selectedBeacon.status === 'pausing'
                        ? `静候中${selectedBeacon.pauseRemainingMin ? ` · ${selectedBeacon.pauseRemainingMin}m` : ''}`
                        : selectedBeacon.status === 'ignited'
                          ? `点燃${selectedBeacon.tag ? ` · ${selectedBeacon.tag}` : ''}`
                          : '24h 余温'}
                    </span>
                  </div>

                  <p
                    className={`font-editorial mt-2 text-[15.5px] leading-[1.6] ${
                      isMapDark ? 'text-[#F4F2EC]' : 'text-[#1F1E1D]'
                    }`}
                  >
                    “{selectedBeacon.text}”
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    {selectedBeacon.isOwn ? (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] tabular-nums ${
                          isMapDark ? 'bg-white/8 text-[#CFC9BE]' : 'bg-[#F0EEE6] text-[#58534B]'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#D97757]" />
                        <span>已收到 {selectedBeacon.ripplesCount} 次隔空星芒</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRippleSelected}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11.5px] font-medium transition-all active:scale-[0.97] ${
                          selectedBeacon.status === 'pausing'
                            ? isMapDark
                              ? 'border-[#7D9C82]/45 bg-[#7D9C82]/22 text-[#C8E3CE] hover:bg-[#7D9C82]/30'
                              : 'border-[#C6DBC9] bg-[#E7F0E8] text-[#3B5B42] hover:bg-[#DCEADB]'
                            : isMapDark
                              ? 'border-[#D97757]/45 bg-[#D97757]/22 text-[#F6B7A0] hover:bg-[#D97757]/30'
                              : 'border-[#E3C5B6] bg-[#F4E6DF] text-[#9A482A] hover:bg-[#EEDAD0]'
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

                    <div className={`flex items-center gap-1.5 text-[11px] ${isMapDark ? 'text-[#9F988D]' : 'text-[#7F786E]'}`}>
                      <button
                        type="button"
                        onClick={handleSelectNextRooftop}
                        className={`whitespace-nowrap rounded-full px-2 py-1 transition-colors ${
                          isMapDark ? 'hover:bg-white/8 hover:text-[#F4F2EC]' : 'hover:bg-black/5 hover:text-[#141413]'
                        }`}
                      >
                        换座天台
                      </button>
                      <button
                        type="button"
                        onClick={handleDismissSelected}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 transition-colors ${
                          isMapDark ? 'hover:bg-white/8 hover:text-[#F4F2EC]' : 'hover:bg-black/5 hover:text-[#141413]'
                        }`}
                        title="轻轻吹散这张纸条"
                      >
                        <Wind className="h-3 w-3" />
                        <span>吹散</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`pointer-events-auto flex flex-col items-center rounded-[22px] border px-4 py-5 text-center backdrop-blur-md ${
                    isMapDark ? 'border-white/12 bg-[#181715]/84' : 'border-black/9 bg-white/88'
                  }`}
                >
                  <p className="font-editorial text-[15px]">东河两岸此刻一片静谧</p>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      onResetDemo();
                    }}
                    className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11.5px] ${
                      isMapDark ? 'border-white/15 bg-white/8 text-[#E8E2D7]' : 'border-black/10 bg-[#FAF9F5] text-[#45403A]'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>重新点亮演示夜窗</span>
                  </button>
                </div>
              )}

              {/* Compact Demo Pocket Watch Companion Trigger */}
              {IS_GLOW_DEMO_MODE && (
                <div
                  className={`pointer-events-auto flex items-center justify-between gap-2 rounded-[14px] border px-3 py-1.5 text-[11px] backdrop-blur-md ${
                    isMapDark
                      ? 'border-white/10 bg-[#1A1917]/78 text-[#BDB7AC]'
                      : 'border-black/8 bg-[#FAF9F5]/84 text-[#5E5850]'
                  }`}
                >
                  <span className="truncate">{echoNotice ?? '演示联动：体验河对岸轻点「陪你」穿透回主舞台怀表'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      onTriggerDemoWatchRipple(selectedBeacon?.districtCn ?? 'DUMBO 河岸');
                    }}
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-opacity hover:opacity-90 ${
                      isMapDark ? 'bg-[#D97757]/25 text-[#F6B7A0]' : 'bg-[#F4E6DF] text-[#9A482A]'
                    }`}
                  >
                    试看怀表涟漪
                  </button>
                </div>
              )}

              {/* Bottom Rooftop Composer */}
              <form
                onSubmit={handleSubmitNote}
                className={`pointer-events-auto flex items-center gap-1.5 rounded-full border py-1.5 pr-1.5 pl-2 backdrop-blur-md ${
                  isMapDark
                    ? 'border-white/14 bg-[#1E1C1A]/90 text-[#F4F2EC]'
                    : 'border-black/10 bg-[#FAF9F5]/94 text-[#1F1E1D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSliderTick();
                    setOwnStatus((s) => (s === 'ignited' ? 'pausing' : 'ignited'));
                  }}
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    ownStatus === 'pausing'
                      ? isMapDark
                        ? 'bg-[#7D9C82]/25 text-[#C3DFCA]'
                        : 'bg-[#E6EFE8] text-[#3B5B42]'
                      : isMapDark
                        ? 'bg-[#D97757]/25 text-[#F6B7A0]'
                        : 'bg-[#F4E6DF] text-[#9A482A]'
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
                  placeholder="在你的纸楼屋顶留一盏今夜灯火…"
                  aria-label="在你的纸楼屋顶留一盏今夜灯火"
                  className={`min-w-0 flex-1 bg-transparent px-1 text-[12px] focus:outline-none ${
                    isMapDark
                      ? 'text-[#F4F2EC] placeholder:text-[#968F84]'
                      : 'text-[#1F1E1D] placeholder:text-[#847D73]'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11.5px] font-medium transition disabled:opacity-40 ${
                    isMapDark
                      ? 'bg-[#F4F2EC] text-[#161514] hover:bg-white'
                      : 'bg-[#141413] text-[#FAF9F5] hover:bg-[#2A2927]'
                  }`}
                >
                  点亮
                </button>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
