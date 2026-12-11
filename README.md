# Ember · 余烬节律

一款克制、温暖、具有手绘仪式感的移动端优先香烟记录与控烟觉察 PWA，视觉语言严格对齐 Anthropic / Claude 人文极简与马蒂斯剪纸 × 干笔墨线美学（方案 A2）。

- **线上公网体验**：https://apollopaul24-boop.github.io/ember-smoke-journal/
- **项目规范与文档**：[AGENTS.md](./AGENTS.md) · [产品规格](./docs/SPEC.md) · [更新日志](./docs/CHANGELOG.md) · [迭代路线](./docs/ROADMAP.md)

## 核心特性
- **双速融合燃烧仪式与后台走表**：默认 `2.8s` 解压微仪式 + 一键切入 `01:00–10:00` 精确到秒的实时陪抽慢燃，切到后台或锁屏仍按真实壁钟时间持续计时。
- **60fps 干笔墨烟 + 7Hz 手绘呼吸（Line Boil）**：HTML5 Canvas 2D 统一裁切烟纸与黄色过滤嘴，支持轻点深吸、左右轻滑拂烟、轻触/摇晃抖落重力烟灰。
- **方案一「矿物大地系」主题与自由哑光引擎**：内置「陶土红」「松烟鼠尾草」「青黛石板蓝」及自由哑光取色派生，全局联动 L4 Logo、主舞台、滑杆、开关与日夜间模式，同时保留火星与过滤嘴的真实暖色。
- **三主入口 + 独立偏好设置抽屉**：
  - **`点燃 · Spark`**：暖衬线时间问候、主舞台长按点燃、燃尽 1 点记情境与 3 秒撤销。
  - **`踪迹 · Trace`**：今日时间轴与间隔增量、近 7 / 30 日编辑风柱图、高频触发情境与尼古丁/焦油/花费估算。
  - **`口粮 · Blend`**：多款口粮预设、补记过去一根、主题联动纸感滑杆与逐秒陪抽调节。
  - **`偏好设置 · Preferences`**：日夜间切换、主题与自由配色工作室、Web Audio 程序化微拟音、Line Boil 开关与纯本地 JSON 备份。

## 本地开发与验证
```bash
npm install
npm run dev      # 本地启动开发服务器
npm test         # 运行 Vitest 单元测试
npm run build    # TypeScript 类型检查 + 生产构建
```

## 公网部署
- **GitHub Pages（当前主站）**：已配置 `.github/workflows/deploy-pages.yml`，推送至 `main` 分支后自动构建并发布至 `https://apollopaul24-boop.github.io/ember-smoke-journal/`。
- **Vercel（备选）**：仓库亦内置 `vercel.json`，可随时一键部署。
