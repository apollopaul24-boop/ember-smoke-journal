# Ember · 余烬节律 — 更新日志（CHANGELOG）

> 每次完成功能验收并推送到 `main` 后，按时间倒序追加一条简明记录。

## [v4.7] — 倒计时后台重播完成动效、iOS 独立 PWA 状态栏无缝融合与主题动态图标（2026-12-12）
- 新增倒计时归零「手绘涟漪 + 7 道干笔星芒」完成仪式动效（`PocketWatchClock.tsx`、`StageView.tsx`、`PauseTimerSheet.tsx`）：
  - 采用不占布局的溢出光环层渲染双层干笔圆环涟漪、7 道干笔炭墨/主题色放射星芒与怀表轻柔跃动，零裁切、零布局抖动。
  - **支持后台结束后重播**：若倒计时在锁屏或后台运行期间已到达终点，持久化的计时任务会静默保留至你下一次打开 App 回到前台后延迟 280ms 完整绽放整套完成动效与瓷钟余音。
- 彻底修复 iOS 主屏幕独立 PWA 顶部灰条断层（`index.html`、`themeEngine.ts`、`index.css`、`AppShell.tsx`）：
  - 移除覆盖 `theme-color` 的旧版 `apple-mobile-web-app-status-bar-style="default"` 标签，改由标准动态 `theme-color` + 同步首屏预渲染 `<head>` 脚本 + `color-scheme: light/dark` + 实心安全区顶栏 + WebKit 顶部灰雾消除层接管，使时间/信号/WiFi/电量区与当前主题纸面无缝融为一体。
- 新增 `src/utils/themeIcon.ts` 主题动态品牌图标引擎：随所选主题色与日夜模式实时在 Canvas 重绘 `180×180` 实底 L4 印章 `apple-touch-icon`（添加至主屏幕即可获得当前主题色专属桌面图标）以及即时变色的浏览器标签页 `favicon`。
- 为 `soundEngine.ts` 补齐 `userActivation` 守卫消除冷启动震动拦截日志；`public/sw.js` 缓存递增至 `ember-pwa-v10`。

## [v4.6] — C1 怀表新增「倒计时 | 秒表」双模与 60 格机械秒表盘（2026-12-12）
- 新增壁钟正计时秒表引擎 `src/engine/stopwatch.ts` 与单元测试 `src/engine/stopwatch.test.ts`（支持开始/暂停/继续/计次分段/归零，基于真实时间戳持久化于 `ember_stopwatch_v1`，锁屏切后台不丢一毫秒）。
- 升级 `src/components/PocketWatchClock.tsx`：新增机械秒表模式——126px 大表盘自动呈现 **60 格手绘机械秒表刻度** + 左肩侧按把 + 顺时针 0.1 秒级实时扫秒针与当前分钟扇面。
- 升级 `src/components/PauseTimerSheet.tsx` 与 `src/components/StageView.tsx`：面板顶部新增弹簧胶囊切换 **`倒计时 | 秒表`**，实时跳动 `00:00.0` 十分之一秒衬线等宽读数与可滚动计次分段表；秒表运行时关闭面板仍会在主舞台副文案与 56px 怀表同步实时走秒。
- `public/sw.js` 缓存递增至 `ember-pwa-v9`（全部 21/21 单元测试通过）。

## [v4.5] — C1 手绘真实走表怀表计时、极简微仪式与移除补录功能（2026-12-12）
- 新增 **C1 陶土怀表破框**手绘计时系统（`PocketWatchClock.tsx`、`PauseTimerSheet.tsx`、`pauseTimer.ts`）：
  - 位于主舞台「距上一根已过」右侧（56px 印章比例），全局联动四套主题与日夜配色；日常态按真实系统时间严丝合缝走动时针、分针与秒针，同时以柔和扇面映射距理想间隔进度。
  - 轻点弹出「静候片刻 · Pause」面板：内嵌 124px 实时走表大怀表、精确到秒的距上一根耗时、`5 / 10 / 15 / 30 分` 与「距理想间隔」快捷胶囊及纸感自定义滑杆（1–60 分）。
  - 倒计时期间严丝合缝按真实壁钟时间戳（`ember_pause_timer_v1`）后台精准走表，表盘扇面与秒针实时推进，副文案切为 `再忍片刻 · 还剩 MM:SS`；不强硬锁定点燃，撑完全程播放温润瓷钟微拟音 `playTimerChime`。
- 优化「微仪式」燃烧体验：去除 `吸 | 抖 | 灭` 按钮与跳秒计时，改为等高静默 `2px` 主题细线进度条与衬线轻语 `一缕青烟，静候余韵落定`。
- 精简「陪抽」顶栏文案为 `点燃 · 陪抽慢燃中`（去除冗余提示语）。
- 彻底移除全站「补录 / 补记」入口与 `BackfillModal.tsx`。
- 新增 `src/engine/pauseTimer.test.ts` 单元测试（18/18 全绿）；`public/sw.js` 递增至 `ember-pwa-v8`。

## [v4.4] — 极简单字操作栏「吸 | 抖 | 灭」、三档跟手呼吸曲线与 PWA 联网优先更新（2026-12-12）
- 燃烧操作栏全面极简为 **`吸 | 抖 | 灭`**：按住「吸」时保持单字不变并由暖色中心底纹外扩反馈，松手呼烟时柔和切为 **`呼`**，散尽后回落「吸」；画布底部提示精简为 `按住吸 · 滑拂烟` 并在首次按住后自动淡出留白。
- 调优 `src/engine/breathPhysics.ts` 与 `src/engine/burnCanvas.ts`：引入高跟手幂次起势曲线（0.2s 内即有明确火星与热浪弧响应），在 `0.5s / 1.5s / 3.5s` 清晰拉开轻吸、中吸、深吸三档视觉与呼出云团幅度。
- 加固 iOS Safari 长按手势（全链路 `-webkit-touch-callout: none` + `touch-action: none`），防止长按误触发系统菜单断触。
- 升级 `public/sw.js`（`ember-pwa-v7`）与 `src/main.tsx`：HTML/导航请求改为**联网优先**并配合 `updateViaCache: 'none'` 与前后台唤醒检查、无感刷新（避开陪抽进行中），彻底解决 iPhone PWA 更新卡旧缓存的问题。

## [v4.3] — 陪抽「长按深吸 → 松手呼出」两段式呼吸物理与连续微拟音（2026-12-12）
- 新增纯物理呼吸引擎 `src/engine/breathPhysics.ts`：按住约 3.5 秒平滑攀升至吸满（吸满后保持炽热微颤至主动松手），松手后进入 1.8–2.8 秒慢速降温与呼气余韵；兼容 `< 220ms` 轻点微吸与呼气中途无缝续吸。
- 重构 `src/engine/burnCanvas.ts` 与 `src/engine/dryBrush.ts` 燃烧舞台：按住吸气时火星渐亮膨大、三层干笔热浪弧随按住深度分层向外撑开且青烟收紧变细（吸聚）；松手瞬间热浪弧缓落，同时涌出随按住时长成比例的宽幅呼气水墨烟波（呼散）。
- 升级 `src/components/StageView.tsx` 交互：底部 `轻点深吸` 升级为 `按住深吸`（60fps 零重绘中心外扩暖色底纹 + `深吸中…` / `缓缓呼出` 文案切换）；支持按钮与画布双入口长按深吸，并平滑协调画布 `左右轻滑拂烟` 手势；「陪抽」模式按约 `1.2%/s` 轻度推进燃烧进度。
- 升级 `src/engine/soundEngine.ts` Web Audio 微拟音：按住时播放连续烟丝微燃与空气吸入沙沙声，松手无缝切为随深度缩放的轻柔呼气散烟风声，并在失焦/切后台/摁灭时强制清理防卡音；新增切换主导航（`点燃 · Spark`、`踪迹 · Trace`、`口粮 · Blend`）时的温润纸页轻翻微拟音 `playNavSwitch`。
- 新增 `src/engine/breathPhysics.test.ts` 单元测试；`public/sw.js` 缓存递增至 `ember-pwa-v6`。

## [v4.2] — 去除顶栏右上角补记并在「踪迹 · Trace」融入补记（2026-12-12）
- 去除移动端顶栏右上角的 `+ 补记` 按钮，保留外观浮层与偏好设置两个静默入口（桌面左侧栏与口粮页入口维持不变）。
- 在「踪迹 · Trace」内以三种自然层次承载补记：标题右侧编辑风笔迹胶囊（全周期常驻）、今日时间轴底部对齐的虚线补录行，以及近 7/30 日点选历史柱条后的「补记当日」自动预填。
- 升级 `BackfillModal` 弹簧浮层动效、`Escape` 快捷关闭及每次打开自动刷新当前时间点；`public/sw.js` 缓存递增至 `ember-pwa-v5`。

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
