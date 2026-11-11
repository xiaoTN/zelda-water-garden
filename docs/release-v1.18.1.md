# v1.18.1 沙丘划动

2026-11-11

## 实拍参考

- [Playing in the sand (Sahara)，0:05–0:10](https://www.youtube.com/watch?v=a7bX7T8lltI&t=5s) 可看到手掌边缘扫过干沙，沙沿在接触时就被推起，手移开后继续滑落。
- [Sand avalanche，0:00–0:08](https://www.youtube.com/watch?v=S-Dih2w-_fI) 能看清凹槽上缘向坡顶退缩，松动的沙粒顺着槽向下滑。

## 修改

划动按世界空间距离取样，手势在接触时挖出窄槽，把等量的沙推到前方。松开后，砂粒顺坡下滑，槽口失去支撑的上沿继续塌落。收窄横向扩散，降低大面积亮度变化，重点保留凹槽阴影、推起的薄沙沿和局部移动颗粒。轻点依然会触发小范围滑动。

## 验证

- `npm run build` 通过 122 项测试、35 项离线包检查、ZIP 内容校验和审计。测试覆盖正反向拨沙、守恒、上缘松动和两档网格的射线拾取。离线包由当前工作区构建，包含已有的水面性能调整。
- `npm run test:sand-browser` 通过，覆盖按住划动、松手后继续滑落、普通与低档画质、离线触控和上下文恢复。见 [实录](evidence-sand-v1.18.1/sand-demo.mp4)、[推沙时](evidence-sand-v1.18.1/sand-pushed-lip.png)、[松手后](evidence-sand-v1.18.1/sand-flow.png) 和 [浏览器数据](evidence-sand-v1.18.1/browser-report.json)。
- 小红书真机容器及 Chrome 61 兼容性待实测。
