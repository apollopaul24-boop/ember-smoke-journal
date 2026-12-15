import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, RotateCcw, Send, Sparkles, Sun, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ResolvedTheme, ThemePaletteDefinition } from '../types/ember';
import {
  GLOW_GREETING_EMOJIS,
  GLOW_MAX_CHAT_LEN,
  IS_GLOW_DEMO_MODE,
  countLiveGlowBeacons,
  generateDemoPeerReply,
  pickDemoReplyEmoji,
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
  onInitiateKnock: (id: string, emoji: string) => boolean;
  onAcceptKnockWithEmoji: (id: string, peerEmoji: string) => boolean;
  onSendChatMessage: (id: string, sender: 'me' | 'peer', text: string) => boolean;
  onResetBeaconConnection: (id: string) => void;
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
  onInitiateKnock,
  onAcceptKnockWithEmoji,
  onSendChatMessage,
  onResetBeaconConnection,
  onResetDemo,
  onTriggerDemoWatchRipple,
}: NightWindowModalProps) {
  const neighborBeacons = useMemo(() => beacons.filter((b) => !b.isOwn), [beacons]);
  const [selectedId, setSelectedId] = useState<string | null>(() => neighborBeacons[0]?.id ?? null);
  const [mapTheme, setMapTheme] = useState<ResolvedTheme>(theme);
  const [zoom, setZoom] = useState(1.04);
  const [chatDraft, setChatDraft] = useState('');
  const [peerTypingForId, setPeerTypingForId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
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
  const timersRef = useRef<number[]>([]);

  // Preload unified V1 Midnight & V1 Daylight pixel-aligned twins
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
    if (!neighborBeacons.length) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !neighborBeacons.some((b) => b.id === selectedId)) {
      setSelectedId(neighborBeacons[0].id);
    }
  }, [neighborBeacons, selectedId]);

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
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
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
        const fade = loadedAt > 0 ? Math.min(1, (nowPerf - loadedAt) / 220) : img?.complete ? 1 : 0;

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
    () => neighborBeacons.find((b) => b.id === selectedId) ?? neighborBeacons[0] ?? null,
    [neighborBeacons, selectedId]
  );

  // Auto-scroll chat history to newest message
  const msgCount = selectedBeacon?.connection.messages.length ?? 0;
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [msgCount, selectedBeacon?.id, peerTypingForId]);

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
    if (neighborBeacons.length <= 1) return;
    soundEngine.playSliderTick();
    const idx = neighborBeacons.findIndex((b) => b.id === selectedBeacon?.id);
    const next = neighborBeacons[(idx + 1) % neighborBeacons.length];
    if (next) setSelectedId(next.id);
  }, [neighborBeacons, selectedBeacon]);

  /**
   * Step 1 & 2 (Demo reproducible):
   * Send Star + Emoji knock across Brooklyn Bridge -> 1.7s later peer accepts & flies back an Emoji -> Chat unlocks!
   */
  const handleSendEmojiStar = (emoji: string) => {
    if (!selectedBeacon || selectedBeacon.connection.stage !== 'idle') return;
    const targetId = selectedBeacon.id;
    const targetRoof = selectedBeacon.rooftopId;
    const isPausing = selectedBeacon.status === 'pausing';

    const ok = onInitiateKnock(targetId, emoji);
    if (!ok) return;

    soundEngine.playIgniteSpark();
    flightsRef.current.push({
      fromId: 'west-village',
      toId: targetRoof,
      color: isPausing ? (isMapDark ? '#9AC5A3' : '#4E7557') : '#D97757',
      emoji,
      startedAtMs: Date.now(),
      durationMs: 920,
    });

    if (IS_GLOW_DEMO_MODE) {
      const replyEmoji = pickDemoReplyEmoji(targetRoof, emoji);
      const tAccept = window.setTimeout(() => {
        flightsRef.current.push({
          fromId: targetRoof,
          toId: 'west-village',
          color: isPausing ? (isMapDark ? '#9AC5A3' : '#4E7557') : '#D97757',
          emoji: replyEmoji,
          startedAtMs: Date.now(),
          durationMs: 920,
        });
        soundEngine.playTimerChime();
        onAcceptKnockWithEmoji(targetId, replyEmoji);
      }, 1750);
      timersRef.current.push(tAccept);
    }
  };

  /**
   * Step 3: Mutual handshake is complete -> user can freely compose & exchange text messages.
   */
  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBeacon || selectedBeacon.connection.stage !== 'connected') return;
    const text = chatDraft.trim();
    if (!text) return;

    const ok = onSendChatMessage(selectedBeacon.id, 'me', text);
    if (!ok) return;
    soundEngine.playSliderTick();
    setChatDraft('');

    if (IS_GLOW_DEMO_MODE) {
      const targetSnapshot = selectedBeacon;
      setPeerTypingForId(targetSnapshot.id);
      const tReply = window.setTimeout(() => {
        const reply = generateDemoPeerReply(targetSnapshot, text);
        onSendChatMessage(targetSnapshot.id, 'peer', reply);
        soundEngine.playAshTap();
        setPeerTypingForId((cur) => (cur === targetSnapshot.id ? null : cur));
      }, 1350);
      timersRef.current.push(tReply);
    }
  };

  const conn = selectedBeacon?.connection;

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
          {/* Full-bleed Unified V1 Midnight / V1 Daylight Paper Diorama */}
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
            {/* Unified V1 60fps Paper Diorama Canvas */}
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              style={{ width: '100%', height: '100%', touchAction: 'none' }}
              className="absolute inset-0 z-0 block cursor-grab active:cursor-grabbing select-none"
              role="img"
              aria-label={`纽约东河${isMapDark ? '午夜' : '白昼'}同构手工纸雕沙盘，此刻 ${liveCount} 处亮灯天台`}
            />

            {/* Soft Top & Bottom Scrims */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28"
              style={{
                background: isMapDark
                  ? 'linear-gradient(180deg, rgba(16,15,14,0.82) 0%, rgba(16,15,14,0.42) 58%, rgba(16,15,14,0) 100%)'
                  : 'linear-gradient(180deg, rgba(246,243,234,0.92) 0%, rgba(246,243,234,0.52) 60%, rgba(246,243,234,0) 100%)',
              }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-80"
              style={{
                background: isMapDark
                  ? 'linear-gradient(0deg, rgba(16,15,14,0.96) 0%, rgba(16,15,14,0.78) 58%, rgba(16,15,14,0) 100%)'
                  : 'linear-gradient(0deg, rgba(246,243,234,0.97) 0%, rgba(246,243,234,0.8) 58%, rgba(246,243,234,0) 100%)',
              }}
            />

            {/* Floating Top Bar */}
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
                  先送星芒与表情 · 双方回灯后开启对话
                </p>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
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
                  title="在同一座纽约纸城上切换白昼 / 午夜光影"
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

            {/* Bottom Floating Handshake & Conversation Dock */}
            <div className="pb-safe pointer-events-none relative z-20 mt-auto flex flex-col gap-2 px-4 pb-4">
              {/* Quiet Status Bar */}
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
                      : 'bg-[#FAF9F5]/84 text-[#45403A] border border-black/8'
                  }`}
                >
                  {prefs.hideDistrict ? '你：隐为远方' : '你：下城 · 显街区'}
                </button>

                <div className="flex items-center gap-1.5">
                  {IS_GLOW_DEMO_MODE && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playSliderTick();
                        onTriggerDemoWatchRipple(selectedBeacon?.districtCn ?? 'DUMBO 河岸');
                      }}
                      className={`rounded-full px-2.5 py-1 backdrop-blur-md transition-opacity hover:opacity-90 ${
                        isMapDark
                          ? 'bg-[#D97757]/24 text-[#F6B7A0] border border-[#D97757]/35'
                          : 'bg-[#F4E6DF]/92 text-[#964527] border border-[#E2C3B4]'
                      }`}
                    >
                      试看怀表涟漪
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      onResetDemo();
                      setChatDraft('');
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 backdrop-blur-md transition-colors ${
                      isMapDark
                        ? 'bg-[#171614]/68 text-[#C7C1B6] border border-white/10 hover:text-white'
                        : 'bg-[#FAF9F5]/84 text-[#555048] border border-black/8 hover:text-black'
                    }`}
                    title="重置所有演示天台的破冰状态"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>重置演示</span>
                  </button>
                </div>
              </div>

              {/* Active Rooftop Handshake / Conversation Card */}
              {selectedBeacon && conn && (
                <div
                  className={`pointer-events-auto rounded-[22px] border px-4 py-3.5 backdrop-blur-md ${
                    isMapDark
                      ? 'border-white/12 bg-[#181715]/88 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.6)]'
                      : 'border-black/10 bg-white/90 shadow-[0_14px_30px_-18px_rgba(20,20,19,0.22)]'
                  }`}
                >
                  {/* Rooftop Identity & Status Header */}
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`truncate font-medium ${isMapDark ? 'text-[#F4F2EC]' : 'text-[#1F1E1D]'}`}>
                        {selectedBeacon.districtCn}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          selectedBeacon.status === 'pausing'
                            ? isMapDark
                              ? 'bg-[#7D9C82]/22 text-[#BEDAC4]'
                              : 'bg-[#E6EFE8] text-[#3B5B42]'
                            : isMapDark
                              ? 'bg-[#D97757]/22 text-[#F5B59D]'
                              : 'bg-[#F4E6DF] text-[#9A482A]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            selectedBeacon.status === 'pausing' ? 'bg-[#7D9C82]' : 'bg-[#D97757]'
                          }`}
                        />
                        {selectedBeacon.status === 'pausing'
                          ? `静候中${selectedBeacon.pauseRemainingMin ? ` · ${selectedBeacon.pauseRemainingMin}m` : ''}`
                          : `点燃中${selectedBeacon.tag ? ` · ${selectedBeacon.tag}` : ''}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleSelectNextRooftop}
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] transition-colors ${
                        isMapDark
                          ? 'text-[#A8A196] hover:bg-white/8 hover:text-[#F4F2EC]'
                          : 'text-[#7C756B] hover:bg-black/5 hover:text-[#141413]'
                      }`}
                    >
                      换座天台 ›
                    </button>
                  </div>

                  {/* === STAGE 1: IDLE (Emoji-Only Star Knock — Zero Public Text) === */}
                  {conn.stage === 'idle' && (
                    <div className="mt-3">
                      <p className={`text-[12px] leading-relaxed ${isMapDark ? 'text-[#BDB7AC]' : 'text-[#655F56]'}`}>
                        选一枚表情顺着大桥送出星芒；对方接住并回传表情后，对话才会开启。
                      </p>

                      <div className="mt-3 grid grid-cols-6 gap-1.5">
                        {GLOW_GREETING_EMOJIS.map((item) => (
                          <button
                            key={item.emoji}
                            type="button"
                            onClick={() => handleSendEmojiStar(item.emoji)}
                            className={`flex h-11 flex-col items-center justify-center rounded-[14px] border text-[19px] transition-all active:scale-[0.93] ${
                              isMapDark
                                ? 'border-white/10 bg-white/5 hover:border-[#D97757]/50 hover:bg-[#D97757]/16'
                                : 'border-black/8 bg-[#F6F4EC] hover:border-[#D97757]/50 hover:bg-[#F4E6DF]'
                            }`}
                            title={`送出星芒与 ${item.emoji}（${item.label}）`}
                            aria-label={`送出星芒与 ${item.label}`}
                          >
                            <span role="img" aria-hidden="true">
                              {item.emoji}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* === STAGE 2: PENDING (Star & Emoji Sent, Awaiting Peer's Emoji Reply) === */}
                  {conn.stage === 'pending' && (
                    <div className="mt-3 flex items-center justify-between gap-3 rounded-[16px] px-3.5 py-3 text-[12.5px] bg-[var(--paper-recessed)]/15 border border-dashed border-current/15">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[20px]">{conn.myEmoji}</span>
                        <div>
                          <div className={`font-medium ${isMapDark ? 'text-[#F4F2EC]' : 'text-[#1F1E1D]'}`}>
                            星芒正跨过东河…
                          </div>
                          <div className={`mt-0.5 text-[11px] ${isMapDark ? 'text-[#A8A196]' : 'text-[#756F65]'}`}>
                            等候 {selectedBeacon.districtCn} 接住并回传表情
                          </div>
                        </div>
                      </div>
                      <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-[#D97757]" />
                    </div>
                  )}

                  {/* === STAGE 3: CONNECTED (Mutual Emoji Exchanged -> Real Text Chat Unlocked!) === */}
                  {conn.stage === 'connected' && (
                    <div className="mt-2.5 flex flex-col gap-2.5">
                      {/* Mutual Handshake Badge */}
                      <div
                        className={`flex items-center justify-between rounded-[12px] px-3 py-1.5 text-[11.5px] ${
                          isMapDark ? 'bg-[#7D9C82]/16 text-[#CBE5D0]' : 'bg-[#E9F1EA] text-[#37563E]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span>✦ 对话已成立</span>
                          <span className="opacity-75">·</span>
                          <span>
                            你 {conn.myEmoji} ⇄ {conn.peerEmoji} 对岸
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playAshTap();
                            onResetBeaconConnection(selectedBeacon.id);
                          }}
                          className="text-[11px] opacity-75 hover:opacity-100 hover:underline"
                        >
                          结束
                        </button>
                      </div>

                      {/* Minimal Editorial Message Thread */}
                      <div
                        ref={chatScrollRef}
                        className="max-h-[144px] space-y-2 overflow-y-auto pr-0.5"
                      >
                        {conn.messages.length === 0 ? (
                          <p
                            className={`py-2 text-center text-[11.5px] ${
                              isMapDark ? 'text-[#A8A196]' : 'text-[#7A746A]'
                            }`}
                          >
                            对方接住了你的星芒并回了 {conn.peerEmoji}，现在可以开始轻声交流了
                          </p>
                        ) : (
                          conn.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[84%] rounded-[16px] px-3 py-2 text-[13px] leading-[1.55] ${
                                  m.sender === 'me'
                                    ? isMapDark
                                      ? 'bg-[#D97757]/26 text-[#FDF4F0] border border-[#D97757]/35'
                                      : 'bg-[#1F1E1D] text-[#FAF9F5]'
                                    : isMapDark
                                      ? 'bg-white/8 text-[#F4F2EC] border border-white/10'
                                      : 'bg-[#F3F0E7] text-[#1F1E1D] border border-black/6'
                                }`}
                              >
                                {m.text}
                              </div>
                              <span
                                className={`mt-0.5 px-1 text-[9.5px] tabular-nums ${
                                  isMapDark ? 'text-[#8F897E]' : 'text-[#8F887D]'
                                }`}
                              >
                                {formatTimeHHMM(m.sentAtMs)}
                              </span>
                            </div>
                          ))
                        )}
                        {peerTypingForId === selectedBeacon.id && (
                          <div className="flex items-start">
                            <span
                              className={`rounded-[14px] px-3 py-1.5 text-[11.5px] italic ${
                                isMapDark ? 'bg-white/6 text-[#B6B0A5]' : 'bg-[#F3F0E7] text-[#7A746A]'
                              }`}
                            >
                              对岸正在回应…
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Real Unlocked Text Editor */}
                      <form
                        onSubmit={handleSubmitChat}
                        className={`flex items-center gap-1.5 rounded-full border py-1 pr-1 pl-3 ${
                          isMapDark
                            ? 'border-white/15 bg-[#121110]/85 text-[#F4F2EC]'
                            : 'border-black/10 bg-[#FAF9F5] text-[#1F1E1D]'
                        }`}
                      >
                        <input
                          id="night-window-chat-input"
                          name="nightWindowChat"
                          type="text"
                          value={chatDraft}
                          onChange={(e) => setChatDraft(e.target.value)}
                          maxLength={GLOW_MAX_CHAT_LEN}
                          placeholder={`给 ${selectedBeacon.district} 说一句…`}
                          aria-label={`给 ${selectedBeacon.districtCn} 发消息`}
                          className={`min-w-0 flex-1 bg-transparent text-[12.5px] focus:outline-none ${
                            isMapDark
                              ? 'text-[#F4F2EC] placeholder:text-[#8E877D]'
                              : 'text-[#1F1E1D] placeholder:text-[#868076]'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={!chatDraft.trim()}
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition disabled:opacity-35 ${
                            isMapDark
                              ? 'bg-[#F4F2EC] text-[#161514] hover:bg-white'
                              : 'bg-[#141413] text-[#FAF9F5] hover:bg-[#2A2927]'
                          }`}
                          aria-label="发送消息"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
