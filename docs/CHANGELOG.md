# Ember · 余烬节律 — 更新日志（CHANGELOG）

> 每次完成功能验收并推送到 `main` 后，按时间倒序追加一条简明记录。

## [v4.1] — 项目长期记忆与多窗口协作规范（2026-12-12）
- 新增根目录 `AGENTS.md`，固化审美红线、代码地图、exFAT 避坑与发布检查清单，确保 Antigravity 所有新对话自动继承项目共识。
- 新增 `docs/SPEC.md`、`docs/CHANGELOG.md`、`docs/ROADMAP.md`，并更新 `README.md`。
- 在 Antigravity 项目侧边栏完成职责窗口拆分（`🎨 前端 · 界面与动效`、`⚙️ 功能 · 数据与后端`、`🚀 维护 · 排错与发布`、`00 · 创世归档`）。

## [v4.0] — 主题配色系统、逐秒灵性滑杆与偏好设置抽屉（`3a20814`）
- 新增方案一「Anthropic 矿物大地系」全局主题引擎：`01 陶土红`、`02 松烟鼠尾草`、`03 青黛石板蓝` 及 `自由取色 · 哑光智能派生`（HSL 降噪日夜自动配色），L4 Logo 印章、主舞台、插画、滑杆与开关全局联动。
- 新增主题联动纸感滑杆 `EditorialSlider` 与弹簧胶囊轨道 `EditorialSlidingTrack`；`陪抽参考时长` 升级为 `01:00–10:00` 精确到秒调节（含快捷刻度与 `±1s` 微调 + 机械轻哒拟音）。
- 新增独立 `偏好设置 · Preferences` 抽屉与顶栏快捷外观浮层，将主题、微拟音、Line Boil 与本地备份从 `口粮 · Blend` 优雅抽离。
- 定制哑光色相滑杆手柄，替换原生浏览器蓝色圆点；`public/sw.js` 缓存升级至 `ember-pwa-v4`。

## [v3.0] — L4 品牌光学对齐与一体裁切烟身呼吸（`17b7c62`）
- 引入 `EmberBrandLockup` 光学偏移校准，使 L4 印章视觉中心与 `Ember` 衬线字帽高完美齐平。
- 重构 `burnCanvas.ts` 中的 `drawUnifiedVerticalCigarette`，以单次 `ctx.clip()` 统一裁切白色烟纸与黄色过滤嘴，彻底消除 7Hz `Line Boil` 上下晃动割裂。

## [v2.0] — L4 Logo / PWA 图标、双语导航、后台陪抽计时与日夜模式（`5e11bd1`）
- 全站替换为选定的 L4 印章 Logo，并生成 `180 / 192 / 512px` 真实 PNG 图标以完整支持 iOS 主屏幕 PWA。
- 三大导航正式定名为 `点燃 · Spark`、`踪迹 · Trace`、`口粮 · Blend`。
- 实现基于壁钟时间戳（`ember_active_burn_v1`）的后台持续走表陪抽引擎。
- 上线日间羊皮纸 ↔ 夜间暖黑曜石双模外观；为香烟主视觉新增暖哑光黄色过滤嘴。

## [v1.0] — Ember 方案 A2 初始完整版发布（`3432dcb`）
- 完成 React 19 + Vite 6 + Tailwind v4 + HTML5 Canvas 2D + Web Audio PWA 主体开发。
- 实现双速燃烧舞台、60fps 干笔墨烟与烟灰物理、程序化微拟音、三页面完整闭环、Vitest 单元测试与 GitHub Pages 自动部署流程。
