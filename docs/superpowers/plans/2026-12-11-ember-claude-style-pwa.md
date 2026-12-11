# Ember (A2 · Claude-Style PWA) Implementation Plan

**Goal:** Build and deploy **Ember**, a mobile-first humanistic minimalist cigarette mindfulness & logging PWA aligned 100% with Anthropic / Claude.ai's visual language (Concept A2 + Unified Secondary Screens + Responsive Claude.ai Desktop Layout).

**Architecture:** Vite + React 19 + TypeScript client-only PWA with Tailwind CSS v4 + `claude-style` design tokens, Framer Motion physical springs, a procedural HTML5 Canvas 2D multi-bristle dry-brush & Matisse paper-cut rendering engine (60fps fluid smoke & gravity ash + 6–8fps hand-drawn Line Boil), and a zero-asset Web Audio API procedural micro-foley synthesizer. All user data persists locally in `localStorage` with JSON backup/restore.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Lucide React, Vitest, HTML5 Canvas 2D, Web Audio API.

**Spec:** `/Users/paul/.gemini/antigravity/brain/a1acac49-4b84-4971-bc38-d9f315b763ca/product-and-motion-spec.md` & `claude-style-concepts-v2.md` (Concept A2 approved).

## Global Constraints
- Pure `claude-style` matte daylight palette (`#FAF9F5`, `#F1EDE4`, `#D88469`, `#E3BEB2`, `#C9D2C4`, `#D97757`, `#1F1E1D`, `#141413`, `#E6E1D6`) — zero 3D shadows, zero neon colors, zero generic white card stacks.
- All editorial illustrations rendered via borderless hand-cut paper silhouettes + multi-bristle dry-brush charcoal ink (`#141413`) with zero black outlines around white paper shapes.
- Dual-speed burn interaction: default 2.8s micro-ritual + optional live burn (3–7 min customizable), tap to puff, tap/shake to flick ash, stub out anytime.
- Pure local persistence + chronological backfill + 3s undo + JSON export/import + `prefers-reduced-motion` support.

## Review Focus
1. Chronological backfill: logging a past cigarette updates today's timeline order and adjacent interval calculations accurately.
2. Undo race condition: tapping Undo within 3s removes only the just-logged entry and returns cleanly to idle without corrupting other records.
3. Corrupted / malformed JSON import: rejected with a gentle error message without wiping existing local records.
4. Mobile viewport overflow & single-line pills: zero horizontal scroll on `390×844` iPhone and `1440×900` Desktop Chrome, all button labels `whitespace-nowrap`.
5. Safari AudioContext & DeviceMotion resilience: Web Audio initializes lazily on first user gesture and never throws when muted or unavailable.

## Modules
1. **Scaffold & Design Tokens**: `package.json`, `vite.config.ts`, `index.html`, `src/styles/design-tokens.css`, `src/index.css`, PWA manifest/icon/SW.
2. **Domain Store & Tested Analytics**: `src/types/ember.ts`, `src/utils/analytics.ts`, `src/utils/analytics.test.ts`, `src/store/emberStore.ts`.
3. **Dry-Brush Engine & Procedural Sound**: `src/engine/dryBrush.ts`, `src/engine/burnCanvas.ts`, `src/engine/soundEngine.ts`, `src/components/ClaudeArt.tsx`.
4. **Core Views & Shell**: `src/components/StageView.tsx`, `src/components/RhythmView.tsx`, `src/components/PackView.tsx`, `src/components/BackfillModal.tsx`, `src/components/AppShell.tsx`, `src/App.tsx`.
5. **Verification & Deployment**: Vitest unit tests, production build, real Chrome visual & interactive inspection (`390×844` + `1440×900`), Git commit + remote backup + public deployment.
