# v1.18.0 沙丘

2026-11-11

顶部「沙丘」是第四个自然场景。轻触或拖动坡面会松动一小片干沙，松手后沙层继续向下推进、向两侧摊开，在缓坡上慢慢停住。上方沙沿失去支撑时会继续松动。切到其他场景时暂停沙面，返回后从原状态继续。「复原」重铺初始坡面。

## 模拟与材质

- 可见坡面使用 WebGL 1 透视相机、深度缓冲、世界空间方向光和可变形三角网格。沙面拾取与网格使用相同的三角形插值，横竖屏和两档画质共用同一份模拟状态。
- 高度场以 60 Hz 计算重力方向、上缘松动、侧向扩散和沉积。静止层与滑动层之间的转移保持总量。沙停住后停止更新网格。普通档 66,560 三角形，低档 16,640 三角形，活动画面每帧一次绘制。WebGL 上下文恢复后重建低档资源，保留沙面。
- 行为参考 [手拨沙坡近景](https://www.reddit.com/r/oddlysatisfying/comments/140d4t8/) 和 [撒哈拉沙丘实拍](https://www.youtube.com/watch?v=a7bX7T8lltI)。
- [原始沙粒图](../assets-source/sand/sand-grain-imagegen.png) 由内置 ImageGen 生成。提示词为均匀漫射光下的俯拍撒哈拉干燥细沙扫描，满幅、平铺、颗粒细密，保留暖米色到赭色的自然变化。坡形、阴影、风纹和交互痕迹由运行时计算。
- `npm run assets:sand` 使用 FFmpeg 把原图转为 512 × 512、74,439 字节的 JPEG，写入 [离线材质](../src/sand-texture.js)。内存图可在本地文件来源下上传到 WebGL。

## 验证

- `npm run build` 内含 121 项单元测试、离线包检查、ZIP 内容校验和产物审计，全部通过。ZIP 根目录含 `index.html`，共 35 项，约 1.26 MiB。此本地包基于当前工作区构建，包含工作区中已有的水面性能调整。
- `npm run test:sand-browser` 覆盖两档 WebGL、边缘拾取、松手后的变形、切换暂停、横竖屏、离线触控、键盘、重铺和上下文恢复。证据见 [实际操作录屏](evidence-sand/sand-demo.mp4)、[滑落中](evidence-sand/sand-flow.png)、[继续滑落](evidence-sand/sand-flow-later.png)、[低档沉积](evidence-sand/sand-settled-low.png) 和 [浏览器数据](evidence-sand/browser-report.json)。
- `npm run test:browser` 原有浏览器回归全部通过，覆盖水面高刷、纸船、雪球、场景切换、音频、上下文恢复和容量。
- 通用 UI 静态审计把 19 个原生按钮标为无操作。审计只匹配 HTML 内联处理器，仓库使用容器 CSP 要求的外部脚本和 `addEventListener`。沙丘入口、光照和复原已实际触发。见 [静态审计记录](evidence-sand/design-audit.json)。
- 小红书真机容器及 Chrome 61 兼容性未实测。
