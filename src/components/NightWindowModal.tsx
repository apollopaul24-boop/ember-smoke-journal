import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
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
  MAX_DIORAMA_ZOOM,
  MIN_DIORAMA_ZOOM,
  computeZoomAnchoredPan,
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

const DEFAULT_ZOOM = 1.04;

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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [displayZoom, setDisplayZoom] = useState(DEFAULT_ZOOM);
  const [chatDraft, setChatDraft] = useState('');
  const [peerTypingForId, setPeerTypingForId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 390, h: 720 });

  // Live silky camera state (ref-driven at 60fps for zero-lag pinch, wheel & drag)
  const camRef = useRef({
    panX: 0,
    panY: 0,
    zoom: DEFAULT_ZOOM,
    targetPanX: 0,
    targetPanY: 0,
    targetZoom: DEFAULT_ZOOM,
  });

  // Multi-touch pointer tracking for 1-finger pan + 2-finger pinch-to-zoom + double-tap zoom
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'none' | 'drag' | 'pinch';
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchStartPanX: number;
    pinchStartPanY: number;
    pinchFocalX: number;
    pinchFocalY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    moved: false,
    pinchStartDist: 1,
    pinchStartZoom: DEFAULT_ZOOM,
    pinchStartPanX: 0,
    pinchStartPanY: 0,
    pinchFocalX: 0,
    pinchFocalY: 0,
  });
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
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

  const resetCamera = useCallback((instant = false) => {
    camRef.current.targetZoom = DEFAULT_ZOOM;
    camRef.current.targetPanX = 0;
    camRef.current.targetPanY = 0;
    if (instant) {
      camRef.current.zoom = DEFAULT_ZOOM;
      camRef.current.panX = 0;
      camRef.current.panY = 0;
    }
    setDisplayZoom(DEFAULT_ZOOM);
  }, []);

  useEffect(() => {
    if (!open) return;
    setMapTheme(theme);
    setIsFullscreen(false);
    setDockCollapsed(false);
    resetCamera(true);
  }, [open, theme, resetCamera]);

  // Re-clamp camera gracefully when toggling fullscreen or resizing viewport
  useEffect(() => {
    if (!open) return;
    const vp = getDioramaViewport(
      canvasSize.w,
      canvasSize.h,
      camRef.current.targetPanX,
      camRef.current.targetPanY,
      camRef.current.targetZoom
    );
    camRef.current.targetPanX = vp.clampedPanX;
    camRef.current.targetPanY = vp.clampedPanY;
    camRef.current.panX = vp.clampedPanX;
    camRef.current.panY = vp.clampedPanY;
  }, [open, canvasSize.w, canvasSize.h, isFullscreen]);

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
      if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
          setDockCollapsed(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isFullscreen, onClose]);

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
  }, [open, isFullscreen]);

  // Smooth zoom helper anchored around a focal point (CSS coords relative to canvas)
  const applyZoomToward = useCallback(
    (nextZoom: number, focalX: number, focalY: number, immediate = false) => {
      const cam = camRef.current;
      const clampedNext = Math.max(MIN_DIORAMA_ZOOM, Math.min(MAX_DIORAMA_ZOOM, nextZoom));
      const res = computeZoomAnchoredPan(
        focalX,
        focalY,
        canvasSize.w,
        canvasSize.h,
        cam.targetPanX,
        cam.targetPanY,
        cam.targetZoom,
        clampedNext
      );
      cam.targetZoom = res.zoom;
      cam.targetPanX = res.panX;
      cam.targetPanY = res.panY;
      if (immediate) {
        cam.zoom = res.zoom;
        cam.panX = res.panX;
        cam.panY = res.panY;
      }
      setDisplayZoom(Number(res.zoom.toFixed(2)));
    },
    [canvasSize.w, canvasSize.h]
  );

  // Desktop mouse wheel / trackpad pinch zoom directly on canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const fx = e.clientX - rect.left;
      const fy = e.clientY - rect.top;
      const sensitivity = e.ctrlKey ? 0.012 : 0.0028;
      const factor = Math.exp(-e.deltaY * sensitivity);
      applyZoomToward(camRef.current.targetZoom * factor, fx, fy, false);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [open, applyZoomToward]);

  const propsRef = useRef({
    beacons,
    selectedId,
    mapTheme,
    reducedMotion,
    hideDistrict: prefs.hideDistrict,
    canvasSize,
  });
  propsRef.current = {
    beacons,
    selectedId,
    mapTheme,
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
        reducedMotion: curReduced,
        hideDistrict: curHide,
        canvasSize: curSize,
      } = propsRef.current;

      const cam = camRef.current;
      const isAnimatingCam =
        Math.abs(cam.targetZoom - cam.zoom) > 0.0015 ||
        Math.abs(cam.targetPanX - cam.panX) > 0.25 ||
        Math.abs(cam.targetPanY - cam.panY) > 0.25;

      const hasFlights = flightsRef.current.length > 0;
      const budget = isAnimatingCam || hasFlights ? 16 : curReduced ? 110 : 32;
      if (lastDraw > 0 && nowPerf - lastDraw < budget) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDraw = nowPerf;

      // Silky camera spring damping
      if (isAnimatingCam) {
        const lerp = curReduced ? 1 : 0.24;
        cam.zoom += (cam.targetZoom - cam.zoom) * lerp;
        cam.panX += (cam.targetPanX - cam.panX) * lerp;
        cam.panY += (cam.targetPanY - cam.panY) * lerp;
        if (Math.abs(cam.targetZoom - cam.zoom) <= 0.0015) cam.zoom = cam.targetZoom;
        if (Math.abs(cam.targetPanX - cam.panX) <= 0.25) cam.panX = cam.targetPanX;
        if (Math.abs(cam.targetPanY - cam.panY) <= 0.25) cam.panY = cam.targetPanY;
      }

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
          panX: cam.panX,
          panY: cam.panY,
          zoom: cam.zoom,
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

  const msgCount = selectedBeacon?.connection.messages.length ?? 0;
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [msgCount, selectedBeacon?.id, peerTypingForId, dockCollapsed]);

  const liveCount = useMemo(() => countLiveGlowBeacons(beacons), [beacons]);
  const isMapDark = mapTheme === 'dark';

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    activePointersRef.current.set(e.pointerId, { x: lx, y: ly });

    const pts = Array.from(activePointersRef.current.values());
    if (pts.length === 2) {
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      gestureRef.current = {
        mode: 'pinch',
        startX: (pts[0].x + pts[1].x) * 0.5,
        startY: (pts[0].y + pts[1].y) * 0.5,
        startPanX: camRef.current.panX,
        startPanY: camRef.current.panY,
        moved: true,
        pinchStartDist: dist,
        pinchStartZoom: camRef.current.zoom,
        pinchStartPanX: camRef.current.panX,
        pinchStartPanY: camRef.current.panY,
        pinchFocalX: (pts[0].x + pts[1].x) * 0.5,
        pinchFocalY: (pts[0].y + pts[1].y) * 0.5,
      };
    } else if (pts.length === 1) {
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'drag',
        startX: lx,
        startY: ly,
        startPanX: camRef.current.panX,
        startPanY: camRef.current.panY,
        moved: false,
      };
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    activePointersRef.current.set(e.pointerId, { x: lx, y: ly });

    const g = gestureRef.current;
    const pts = Array.from(activePointersRef.current.values());

    if (g.mode === 'pinch' && pts.length >= 2) {
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const scaleRatio = dist / g.pinchStartDist;
      const nextZoom = Math.max(
        MIN_DIORAMA_ZOOM,
        Math.min(MAX_DIORAMA_ZOOM, g.pinchStartZoom * scaleRatio)
      );
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;

      const anchored = computeZoomAnchoredPan(
        g.pinchFocalX,
        g.pinchFocalY,
        canvasSize.w,
        canvasSize.h,
        g.pinchStartPanX,
        g.pinchStartPanY,
        g.pinchStartZoom,
        nextZoom
      );
      const vp = getDioramaViewport(
        canvasSize.w,
        canvasSize.h,
        anchored.panX + (midX - g.pinchFocalX),
        anchored.panY + (midY - g.pinchFocalY),
        anchored.zoom
      );
      camRef.current.zoom = vp.zoom;
      camRef.current.targetZoom = vp.zoom;
      camRef.current.panX = vp.clampedPanX;
      camRef.current.targetPanX = vp.clampedPanX;
      camRef.current.panY = vp.clampedPanY;
      camRef.current.targetPanY = vp.clampedPanY;
      setDisplayZoom(Number(vp.zoom.toFixed(2)));
      return;
    }

    if (g.mode === 'drag' && pts.length === 1) {
      const dx = lx - g.startX;
      const dy = ly - g.startY;
      if (Math.hypot(dx, dy) > 6) {
        g.moved = true;
      }
      const vp = getDioramaViewport(
        canvasSize.w,
        canvasSize.h,
        g.startPanX + dx,
        g.startPanY + dy,
        camRef.current.zoom
      );
      camRef.current.panX = vp.clampedPanX;
      camRef.current.targetPanX = vp.clampedPanX;
      camRef.current.panY = vp.clampedPanY;
      camRef.current.targetPanY = vp.clampedPanY;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    activePointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const g = gestureRef.current;
    if (activePointersRef.current.size === 0) {
      const wasTap = g.mode === 'drag' && !g.moved;
      g.mode = 'none';
      if (wasTap) {
        const hit = hitTestRooftop(
          lx,
          ly,
          rect.width,
          rect.height,
          camRef.current.panX,
          camRef.current.panY,
          camRef.current.zoom,
          beacons
        );
        if (hit) {
          soundEngine.playSliderTick();
          setSelectedId(hit.id);
          setDockCollapsed(false);
          return;
        }
        // Double-tap empty area of map to smoothly zoom in/out around tap point!
        const now = performance.now();
        const dtTap = now - lastTapRef.current.time;
        const distTap = Math.hypot(lx - lastTapRef.current.x, ly - lastTapRef.current.y);
        if (dtTap < 310 && distTap < 32) {
          soundEngine.playSliderTick();
          const nextZoom = camRef.current.targetZoom > 1.55 ? DEFAULT_ZOOM : 2.05;
          applyZoomToward(nextZoom, lx, ly, false);
          lastTapRef.current = { time: 0, x: 0, y: 0 };
        } else {
          lastTapRef.current = { time: now, x: lx, y: ly };
        }
      }
    } else if (activePointersRef.current.size === 1) {
      // Transition cleanly from pinch back to 1-finger drag
      const remaining = Array.from(activePointersRef.current.values())[0];
      g.mode = 'drag';
      g.startX = remaining.x;
      g.startY = remaining.y;
      g.startPanX = camRef.current.panX;
      g.startPanY = camRef.current.panY;
      g.moved = true;
    }
  };

  const handleStepZoom = (delta: number) => {
    soundEngine.playSliderTick();
    const cur = camRef.current.targetZoom;
    const next = Math.max(MIN_DIORAMA_ZOOM, Math.min(MAX_DIORAMA_ZOOM, cur + delta));
    applyZoomToward(next, canvasSize.w * 0.5, canvasSize.h * 0.42, false);
  };

  const handleToggleFullscreen = () => {
    soundEngine.playSliderTick();
    setIsFullscreen((prev) => {
      if (prev) setDockCollapsed(false);
      return !prev;
    });
  };

  const handleSelectNextRooftop = useCallback(() => {
    if (neighborBeacons.length <= 1) return;
    soundEngine.playSliderTick();
    const idx = neighborBeacons.findIndex((b) => b.id === selectedBeacon?.id);
    const next = neighborBeacons[(idx + 1) % neighborBeacons.length];
    if (next) setSelectedId(next.id);
  }, [neighborBeacons, selectedBeacon]);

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
  const zoomRatioLabel = `${displayZoom.toFixed(1)}×`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="night-window-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={`fixed inset-0 z-50 flex justify-center bg-[var(--backdrop-scrim)] backdrop-blur-[3px] transition-all duration-200 ${
            isFullscreen ? 'items-stretch p-0' : 'items-end sm:items-center sm:p-4'
          }`}
          onClick={isFullscreen ? undefined : onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="night-window-title"
        >
          {/* Unified V1 Midnight / V1 Daylight Paper Diorama (Windowed <-> Graceful Fullscreen) */}
          <motion.div
            key="night-window-sheet"
            ref={stageRef}
            layout
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 340, damping: 32 }}
            className={`relative flex flex-col overflow-hidden transition-[border-radius] duration-300 ${
              isFullscreen
                ? 'h-dvh w-screen max-w-none max-h-none rounded-none border-0 shadow-none'
                : 'h-[88dvh] max-h-[780px] w-full max-w-[440px] rounded-t-[28px] border shadow-[0_28px_64px_-20px_rgba(0,0,0,0.42)] sm:h-[750px] sm:rounded-[28px]'
            } ${
              isMapDark
                ? 'border-white/12 bg-[#161514] text-[#F4F2EC]'
                : 'border-black/10 bg-[#ECE7DC] text-[#1F1E1D]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Full-bleed Unified V1 60fps Paper Diorama Canvas */}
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

            {/* Soft Editorial Scrims */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28"
              style={{
                background: isMapDark
                  ? 'linear-gradient(180deg, rgba(16,15,14,0.82) 0%, rgba(16,15,14,0.4) 58%, rgba(16,15,14,0) 100%)'
                  : 'linear-gradient(180deg, rgba(246,243,234,0.92) 0%, rgba(246,243,234,0.5) 60%, rgba(246,243,234,0) 100%)',
              }}
            />
            {!dockCollapsed && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-80"
                style={{
                  background: isMapDark
                    ? 'linear-gradient(0deg, rgba(16,15,14,0.94) 0%, rgba(16,15,14,0.72) 55%, rgba(16,15,14,0) 100%)'
                    : 'linear-gradient(0deg, rgba(246,243,234,0.95) 0%, rgba(246,243,234,0.75) 55%, rgba(246,243,234,0) 100%)',
                }}
              />
            )}

            {/* Floating Top Chrome */}
            <div
              className={`pointer-events-none relative z-20 flex items-start justify-between gap-2 px-4 ${
                isFullscreen ? 'pt-safe mt-3 sm:px-6' : 'pt-4'
              }`}
            >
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

                {/* Graceful Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    isMapDark
                      ? isFullscreen
                        ? 'border-[#D97757]/45 bg-[#D97757]/22 text-[#F5B79F]'
                        : 'border-white/14 bg-[#1C1B19]/75 text-[#DCD6CC] hover:bg-[#2A2825]/85'
                      : isFullscreen
                        ? 'border-[#D97757]/40 bg-[#F4E6DF] text-[#9A482A]'
                        : 'border-black/10 bg-[#FAF9F5]/85 text-[#47433D] hover:bg-white'
                  }`}
                  title={isFullscreen ? '退出全屏' : '展开全屏赏玩纸雕沙盘'}
                  aria-label={isFullscreen ? '退出全屏' : '展开全屏'}
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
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

            {/* Right-edge Tactile Glass Zoom Capsule (+ / Ratio Reset / -) */}
            <div
              className={`pointer-events-auto absolute right-3.5 z-20 flex flex-col items-center overflow-hidden rounded-full border backdrop-blur-md sm:right-5 ${
                isFullscreen ? 'top-24 sm:top-28' : 'top-20'
              } ${
                isMapDark
                  ? 'border-white/14 bg-[#1A1917]/74 text-[#E6E0D6]'
                  : 'border-black/10 bg-[#FAF9F5]/84 text-[#3F3B35]'
              }`}
              role="group"
              aria-label="缩放纽约纸雕地图"
            >
              <button
                type="button"
                onClick={() => handleStepZoom(0.45)}
                disabled={displayZoom >= MAX_DIORAMA_ZOOM - 0.02}
                className={`flex h-8 w-8 items-center justify-center transition-colors disabled:opacity-30 ${
                  isMapDark ? 'hover:bg-white/10' : 'hover:bg-black/6'
                }`}
                title="放大细节（支持双指捏合 / 滚轮 / 双击）"
                aria-label="放大纸雕地图"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playSliderTick();
                  if (Math.abs(camRef.current.targetZoom - DEFAULT_ZOOM) > 0.06) {
                    resetCamera(false);
                  } else {
                    applyZoomToward(1.9, canvasSize.w * 0.5, canvasSize.h * 0.42, false);
                  }
                }}
                className={`flex h-6 w-8 items-center justify-center border-y text-[9.5px] font-medium tabular-nums transition-colors ${
                  isMapDark
                    ? 'border-white/10 text-[#C8C2B7] hover:bg-white/10'
                    : 'border-black/8 text-[#655F56] hover:bg-black/6'
                }`}
                title={displayZoom > 1.1 ? '轻点还原全景' : '轻点快速放大'}
                aria-label={`当前缩放 ${zoomRatioLabel}，点击重置或放大`}
              >
                {zoomRatioLabel}
              </button>

              <button
                type="button"
                onClick={() => handleStepZoom(-0.45)}
                disabled={displayZoom <= MIN_DIORAMA_ZOOM + 0.02}
                className={`flex h-8 w-8 items-center justify-center transition-colors disabled:opacity-30 ${
                  isMapDark ? 'hover:bg-white/10' : 'hover:bg-black/6'
                }`}
                title="缩小视野"
                aria-label="缩小纸雕地图"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Bottom Floating Handshake & Conversation Dock (Collapsible in Fullscreen!) */}
            <div
              className={`pb-safe pointer-events-none relative z-20 mt-auto mx-auto flex w-full flex-col gap-2 px-4 pb-4 ${
                isFullscreen ? 'max-w-[460px]' : ''
              }`}
            >
              {dockCollapsed ? (
                <div className="pointer-events-auto flex items-center justify-center pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSliderTick();
                      setDockCollapsed(false);
                    }}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[12px] font-medium backdrop-blur-md shadow-[0_10px_28px_-12px_rgba(0,0,0,0.45)] transition-transform active:scale-[0.97] ${
                      isMapDark
                        ? 'border-white/16 bg-[#181715]/84 text-[#F4F2EC]'
                        : 'border-black/10 bg-white/90 text-[#1F1E1D]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#D97757]" />
                    <span>
                      展开 {selectedBeacon?.districtCn ?? '夜窗'}
                      {conn?.stage === 'connected' ? ` · ${conn.myEmoji}⇄${conn.peerEmoji}` : ''}
                    </span>
                  </button>
                </div>
              ) : (
                <>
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

                        <div className="flex items-center gap-1">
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

                          {isFullscreen && (
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.playSliderTick();
                                setDockCollapsed(true);
                              }}
                              className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                                isMapDark
                                  ? 'text-[#A8A196] hover:bg-white/8 hover:text-[#F4F2EC]'
                                  : 'text-[#7C756B] hover:bg-black/5 hover:text-[#141413]'
                              }`}
                              title="收起底卡，全屏纯享纸雕地图"
                              aria-label="收起底部卡片"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* STAGE 1: IDLE (Emoji-Only Star Knock) */}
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

                      {/* STAGE 2: PENDING */}
                      {conn.stage === 'pending' && (
                        <div className="mt-3 flex items-center justify-between gap-3 rounded-[16px] border border-dashed border-current/15 bg-[var(--paper-recessed)]/15 px-3.5 py-3 text-[12.5px]">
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

                      {/* STAGE 3: CONNECTED */}
                      {conn.stage === 'connected' && (
                        <div className="mt-2.5 flex flex-col gap-2.5">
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
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
