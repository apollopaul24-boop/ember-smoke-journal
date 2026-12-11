# Ember · 余烬节律

一款克制、温暖、具有手绘仪式感的移动端优先香烟记录与控烟觉察 PWA，视觉语言严格对齐 Anthropic / Claude 人文极简与马蒂斯剪纸 × 干笔墨线美学（方案 A2）。

## 核心特性
- **双速融合燃烧仪式**：默认 `2.8s` 解压微仪式 + 一键切入 `3 / 5 / 7 分钟` 实时陪抽慢燃。
- **60fps 丝滑干笔墨烟 + 7Hz 手绘笔触呼吸（Line Boil）**：HTML5 Canvas 2D 多笔锋干笔渲染引擎，支持轻点深吸（余烬脉冲与墨烟涌动）、左右轻滑拂动青烟、轻触/摇晃手机抖落重力烟灰。
- **零外部素材程序化微拟音**：Web Audio API 实时合成纸折轻响、砂轮擦火、微弱燃丝与熄灭声，顶栏一键静音。
- **三页面全站统一体验**：
  - **燃（Stage）**：Claude 式暖衬线时间问候、尘陶土平涂画布、长按点燃、燃尽归档与 1 次轻点情境标签 + `3s 撤销`。
  - **迹（Rhythm）**：今日时间轴与间隔增量、近 7 日 / 30 日无框编辑风柱状图、高频触发情境分布与尼古丁/焦油/花费估算。
  - **盒（Pack）**：多款口粮预设与自定义配置、每日柔和配额、补记过去一根、纯本地隐私存储与 JSON 导入导出。
- **桌面端适配 & PWA**：宽屏自动展开 Claude.ai 血统左侧燕麦色边栏；支持手机浏览器「添加到主屏幕」离线使用。

## 本地开发与验证
```bash
npm install
npm run dev      # 本地启动开发服务器
npm test         # 运行 Vitest 单元测试
npm run build    # TypeScript 类型检查 + 生产构建
```

## 公网部署
- **Vercel**：仓库已内置 `vercel.json`，连接仓库或运行 `vercel --prod` 即可发布。
- **GitHub Pages**：仓库已内置 `.github/workflows/deploy-pages.yml`，推送至 `main` 分支并在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions** 即可自动部署公网网址。
