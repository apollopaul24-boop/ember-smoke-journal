# Ember · 余烬节律 — Project Constitution (`AGENTS.md`)

> 本文件由 Antigravity 在本项目任意新对话中**自动加载**，用于保证跨对话零失忆、审美零降级、发布零踩坑。

## 1. 项目概览
- **产品名称**：**Ember · 余烬节律** — 克制、温暖、具有手绘仪式感的移动端优先香烟记录与控烟觉察 PWA。
- **线上公网地址**：`https://apollopaul24-boop.github.io/ember-smoke-journal/`
- **GitHub 仓库**：`git@github.com:apollopaul24-boop/ember-smoke-journal.git`（账号 `apollopaul24-boop`，本机 SSH 密钥 `~/.ssh/id_ed25519_github`，推送至 `main` 后由 `.github/workflows/deploy-pages.yml` 自动发布至 GitHub Pages）。
- **技术栈**：React 19 + Vite 6 + TypeScript + Tailwind CSS v4 + Framer Motion + HTML5 Canvas 2D + Web Audio API + Vitest + PWA Service Worker。

## 2. 不可违背的审美与体验红线（Sacred Invariants）
在任何前端改动前，**先读取并遵守**用户全局 Skill `/Users/paul/.gemini/config/skills/claude-style/SKILL.md`：
1. **Claude / Anthropic 人文极简（方案 A2）**：大面积哑光纸感留白 + 扁平马蒂斯剪纸色块 + 粗干笔炭墨轮廓（`#141413`）+ `Newsreader` / `Noto Serif SC` 杂志衬线排版。**严禁**廉价霓虹渐变、厚重 3D 立体阴影、弹窗卡片堆叠感或浏览器默认丑样式（如原生蓝色滑杆圆点）。
2. **L4 品牌印章与光学对齐**：左上角与 PWA 桌面图标统一使用 **L4（印章破框）** 标识。`EmberBrandLockup`（`src/components/ClaudeArt.tsx`）采用 `-translate-y-[4.5px]`（移动端）/ `-translate-y-[5.5px]`（桌面端）+ `gap-[4px]` 光学偏移使印章中心与 `Ember` 字帽高齐平，**禁止回退为裸 `items-center`**。
3. **烟身与黄过滤嘴一体同步呼吸**：`src/engine/burnCanvas.ts` 的 `drawUnifiedVerticalCigarette` 必须通过单次 `ctx.clip()` 在同一条 7Hz `Line Boil` 轮廓内裁切白色烟纸与暖哑光黄色过滤嘴（`#E7B957`），避免上下割裂。
4. **主题联动与物理真实感**：切换主题（陶土红 / 松烟鼠尾草 / 青黛石板蓝 / 自由哑光配色）时，纸面、主舞台、L4 印章、导航激活态、滑杆、开关与夜间底色必须全局联动；但**燃烧火星暖红（`#D97757` / `#C15F3C`）与黄色过滤嘴（`#E7B957`）始终保持物理暖色不变**。
5. **命名与入口克制**：底部 / 侧栏固定 3 个主入口：`点燃 · Spark`、`踪迹 · Trace`、`口粮 · Blend`。全局系统设置（主题工作室、微拟音、手绘呼吸、本地备份）统一收归于 **`偏好设置 · Preferences`** 抽屉（移动端右上角快捷外观浮层 + 调音台图标；桌面端左侧栏底部锚定行）。
6. **精确到秒与后台壁钟计时**：陪抽时长（`liveDurationSec`）在 `01:00–10:00` 间精确到秒；实时陪抽使用基于真实时间戳的 `localStorage` 持久化（`ember_active_burn_v1`）配合 `visibilitychange / focus / pageshow` 校准，切到后台或锁屏也能准确走表。

## 3. 代码与文档地图
- `src/components/AppShell.tsx`：移动端顶栏（L4 Logo + 快捷外观主题浮层 + 偏好设置）、底部 3 Tab、桌面端 Claude.ai 风格左侧边栏。
- `src/components/StageView.tsx` & `src/engine/burnCanvas.ts`：`点燃 · Spark` 主舞台、双速燃烧仪式（2.8s 微仪式 / 实时陪抽）、Canvas 2D 干笔烟雾与烟灰物理。
- `src/components/RhythmView.tsx` & `src/utils/analytics.ts`：`踪迹 · Trace` 今日时间轴、间隔趋势、7/30 日编辑风柱图、情境分布与摄入统计。
- `src/components/PackView.tsx` & `src/components/EditorialSlider.tsx`：`口粮 · Blend` 口粮配置、全主题联动纸感滑杆与逐秒陪抽调节。
- `src/components/PreferencesDrawer.tsx` & `src/utils/themeEngine.ts`：`偏好设置 · Preferences` 抽屉、方案一矿物大地系主题与自由哑光色派生引擎。
- `src/components/NightWindowModal.tsx`、`src/engine/riverfrontCanvas.ts` & `src/engine/glowService.ts`：**A4「夜窗 · Glow」**立体折纸河岸同城微缩城电台（目前内置 NYC 同城互动演示引擎并预留 Cloudflare Workers 接口）。
- `src/components/ClaudeArt.tsx`：L4 Logo、光学对齐锁字组与主题同步手绘插画。
- `src/engine/soundEngine.ts`：零素材 Web Audio 程序化微拟音（纸折、擦火、燃丝、滑杆轻哒）。
- `src/store/emberStore.ts` & `src/types/ember.ts`：本地隐私状态、旧版数据迁移、JSON 导入导出与后台陪抽会话持久化。
- `docs/SPEC.md`、`docs/CHANGELOG.md`、`docs/ROADMAP.md`：按需查阅的完整规格、版本记录与待办路线图。

## 4. Antigravity 多窗口协作约定
本项目在左侧边栏拆分为 3 个日常工作窗口 + 1 个归档窗口，每个窗口都共享本 `AGENTS.md`：
- **🎨 前端 · 界面与动效**：负责页面视觉、主题季配色、滑杆与微交互、Logo、Canvas 燃烧与烟雾动效。
- **⚙️ 功能 · 数据与后端**：负责新功能开发、统计分析、本地存储/导出，以及未来若引入账号登录/云端同步的后端架构。
- **🚀 维护 · 排错与发布**：负责真机 Bug 排查、PWA 缓存升级、性能优化与 GitHub Pages 上线核验。
- **00 · 创世归档 (v1–v4)**：早期从 0 到 1 里程碑归档，仅供回看。

> 每次完成一个可见版本或修复上线后，顺手追加一条记录到 `docs/CHANGELOG.md`。

## 5. 构建、测试与发布避坑清单
- **本地检查（提交前必跑）**：
  ```bash
  npm test && npm run build
  ```
- **视觉实测**：任何 UI / 动效变更必须用 Chrome DevTools MCP 或浏览器在移动端（`390×844`）与桌面端（`1440×900`）截图目检，确认零 Console 报错、零水平溢出、日夜间及多主题均无违和。
- **PWA 缓存版本**：有用户可见前端更新时，务必递增 `public/sw.js` 中的 `CACHE_NAME`（当前为 `ember-pwa-v12`）。
- **外置 SSD (`exFAT`) 避坑**：本项目位于 `/Volumes/Extreme_SSD/香烟记录 App`，macOS 会间歇性生成 `._*` AppleDouble 隐藏文件干扰 Vitest 或 Git 索引。提交推送前务必执行：
  ```bash
  find . -name '._*' -delete && git status --short
  ```
- **发布流程**：`git add -A && git commit -m "..." && git push origin main`，推送后核验 GitHub Actions `deploy-pages.yml` 全绿并确认线上 URL 正常加载。
