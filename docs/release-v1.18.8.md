# v1.18.8 雪地与沙丘音效

雪地现在有三种单独的声音。划雪是细碎的粉雪摩擦声。脚印落下时播放短促的压雪响声，沿拖动路径继续踩出脚印时会再响。雪球滚动声更低，会跟随手推和松手后的惯性滚动。停住后声音渐弱，静止时释放循环声源。

沙丘轻点有短促的沙粒散落声，横划有持续的摩擦声。流沙的音量由模拟每步实际搬动的沙量驱动，手指离开后能继续听到沙沿坡面下滑，沉积完成后淡出。

素材使用本地 Stable Audio 3 Small SFX。沙流采用模型配置对话中的流沙样片。原始素材保存在 `assets-source/audio/terrain-original/`，播放副本集中在 `assets-source/audio/runtime/`。试听文件来自桌面 Edge 中的实际交互，录制时将音乐静音以便听清动作声。[雪地试听](evidence-v1.18.8/snow-sfx.mp3) · [沙丘试听](evidence-v1.18.8/sand-sfx.mp3)

## 验证与产物

- 125 项单元测试通过。浏览器检查验证独立的划雪、脚印、雪球声，沙丘轻点和拖动，流沙松手后续响与停稳释放，以及离线触摸、场景切换和 WebGL 恢复。[雪地验证](evidence-v1.18.8/nature-browser-report.json) · [沙丘验证](evidence-sand-v1.18.8/browser-report.json)
- 源码、35 项 ZIP 条目和小工具审计均通过，0 项警告。创服模拟器及 Android、iOS 真机扫码试听待验证。
- 离线包位于 `artifacts/zelda-water-garden-minitool-v1.18.8.zip`，共 1,295,718 字节。SHA-256 为 `5271dec2798e9c915ab440a36f69498f0c01146084f71f9fb29dff140fd9b669`。
