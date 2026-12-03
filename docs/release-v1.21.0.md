# v1.21.0 交互式 3D 迷雾场景与本机调参置顶

本版本在「片刻」新增独立的 3D「**迷雾**」（`片刻 · 雾霭`）自然场景，并完善本机开发者调参体验：

- **局域流体跟随与自然闭合（`src/fog-field.js`）**：基于 `192 × 144` 网格实现带局域衰减压力投影（Screened Poisson）、速度自平流、向内收拢吸力与松手惯性尾流的实时流体求解器；滑动时严格在指尖经过处才拨开（不提前抢跑、不牵动远场整屏雾气），抬手后顺势向前滑行并柔和合拢，完全平静后自动休眠。
- **多层 3D 体积雾与山谷景深（`src/fog-renderer.js`）**：底层为真实 WebGL 1 透视山谷网格，上方叠加 4 层（低档 2 层）可随流体形变的 3D 体积雾层，结合速度驱动的域扭曲 FBM、太阳方向光学深度自阴影与边缘微光；支持晨光、暮色、月夜三套光影、`prefers-reduced-motion` 降动态、程序生成轻风雾声（零额外音频包体）以及 `webglcontextlost`/`restored` 恢复。
- **锁定选定迷雾默认参数与场景参数置顶（`src/garden-tuning.js`、`src/developer-panel.js`）**：开放 15 项迷雾形态与交互参数并在切换到对应场景时自动置顶；锁定选定默认值——拨雾宽度 `0.18`、拨开透彻度 `0.85`、滑动跟随惯性 `2.2`、跟随尾流范围 `1`、涡旋卷动强度 `0`、雾纹拉丝跟随 `3`、闭合速度 `0.15`、向内合拢吸力 `0.45`、扩散影响范围 `1.2`。

## 验证与产物

- **单元测试**：133 项单元测试（含 `tests/fog.test.cjs` 的指尖不抢跑、远场静稳、抬手跟随、合拢休眠、调参生效与全视口 3D 射线拾取）全部通过。
- **浏览器回归**：桌面与移动视口浏览器检查全部通过，验证报告归档于 `docs/evidence-fog-v1.21.0/`、`docs/evidence-v1.21.0/` 与 `docs/evidence-sand-v1.21.0/`：[迷雾检查](evidence-fog-v1.21.0/browser-report.json) · [场景切换](evidence-v1.21.0/scene-transition-report.json) · [渲染恢复](evidence-v1.21.0/render-recovery-report.json) · [雪地检查](evidence-v1.21.0/nature-browser-report.json) · [水面检查](evidence-v1.21.0/browser-report.json) · [沙丘检查](evidence-sand-v1.21.0/browser-report.json)。
- **离线包与审计**：37 项离线 ZIP 条目字节校验与规范审计（0 项警告）全部通过。小红书创服模拟器与 Android 8.1 / Chrome 61、iOS 真机兼容性与实际性能待扫码实测。

离线包位于 `artifacts/zelda-water-garden-minitool-v1.21.0.zip`，共 `1,324,572` 字节，SHA-256 为 `81a0431edd7770007707fbe5682cc1908f2567c914e9fae0d006a68fa4f16766`。
