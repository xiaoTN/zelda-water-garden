---
version: alpha
name: 片刻
description: 以可触碰的全屏自然场景为主体的离线小工具
colors:
  primary: "#d3cf9e"
  background: "#122d29"
  foreground: "#e6ead6"
  sand-selection: "#f3d8aa"
  sand-label: "#49301e"
typography:
  title:
    fontFamily: "Songti SC, STSong, SimSun, serif"
  ui:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif"
rounded:
  navigation: "30px"
  toolbar: "20px"
spacing:
  touch-target: "44px"
components:
  scene-switch: {}
  toolbar: {}
  status: {}
---

# 片刻

## Overview

### Creative North Star

把视线留给近处的自然。水面、雪地、云层和沙坡分别回应手指的位置与手势，像在相同的距离观察四种不同的材料。

### Product context and register

小红书离线 H5，界面为简体中文。竖屏触摸为主，桌面支持鼠标和键盘。界面规则见 [仓库指南](AGENTS.md) 和 [交互说明](README.md)。运行时颜色、字号和尺寸由 [样式表](src/style.css) 定义。

## Colors

界面采用基于 CSS 自定义属性的主题令牌体系（`--ui-surface`、`--ui-surface-glass`、`--ui-border`、`--ui-accent` 等），由 `#garden[data-scene]` 与 `#garden[data-light]` 驱动：水面采用清透深青玻璃与苔金点亮，雪地采用冰灰半透与雪白点亮，沙丘采用暖檀半透与浅沙金点亮，并随晨光、暮色、月夜细微调和描边光感。新增场景只需声明一组主题令牌即可复用整套控件。

## Typography

标题用宋体，操作、提示与恢复状态使用系统无衬线字体。画面中央留给手势和材质反馈。

## Layout

场景铺满视口，边缘使用轻薄大气渐晕保持文字可读，不再压暗自然画面。宽屏桌面将品牌标题、场景切换胶囊与光照切换整合为单行通透顶栏；移动竖屏将场景切换紧贴顶栏下方。场景切换胶囊与底部工具模式区均支持横向平滑滚动（辅助操作区锚定右侧），便于后续自然扩展更多场景与交互工具；窄屏仍维持单行和至少 44 px 触控高度。

## Elevation & Depth

透视、材料形变和光照来自世界空间。半透明控件衬底和画面边缘遮罩用于确保文字可读。

## Shapes

场景选择使用圆角胶囊，工具组沿用圆角边框。沙丘提供一个复原操作，使用紧凑的横向按钮。

## Components

### Foundational visual states

选中的场景入口保留可见底色，键盘焦点有描边。3D 无法加载时通过同一状态区域说明原因，场景导航继续可用。

### Navigation and actions

顶部入口在场景遮罩过渡中更新。沙丘支持轻触、拖动，以及键盘空格或回车触碰中央。复原只重置沙丘当前形状。

### Motion

沙粒松动后按坡向移动，薄层在坡脚沉积。减少动态效果偏好缩短场景过渡并暂停附加纹理位移，保留触摸引起的沙面形变。

## Do's and Don'ts

- 使用场景已有的控件样式、可见标签和状态提示。
- 保持场景中央的空间完整，让材料反应承担反馈。
