# v1.18.5 暂停云层场景

2026-11-14

《片刻》的场景切换只提供水面、雪地和沙丘。云层入口、交互、调参项及专用渲染已撤下，离线包移除了云下地景贴图。雪地继续使用 WebGL 高度场、深度遮挡和球体拾取。此版基于 v1.18.4 的提交构建。

## 验证

- `npm run build` 通过 125 项测试、包检查、ZIP 解压内容校验和产物审计。小红书 1.10.0 版审计脚本复检通过，0 项警告。
- Edge 验证两档画质、三个场景间的六个切换方向、相机拾取、雪地痕迹、沙丘滑落、离屏对象清理、场景音频和 WebGL 上下文恢复。见 [水面](evidence-v1.18.5/browser-report.json)、[场景切换](evidence-v1.18.5/scene-transition-report.json)、[雪地](evidence-v1.18.5/nature-browser-report.json)和 [沙丘](evidence-sand-v1.18.5/browser-report.json)。
- 创服平台模拟器、Android 和 iOS 扫码真机验证待完成。

离线包位于 `artifacts/zelda-water-garden-minitool-v1.18.5.zip`，共 34 项、1,236,189 字节。SHA-256 为 `ba373207bb5c86f1b7c10a74231aad904c1dee08eb0c76c88be22ffa3a0c99a7`。
