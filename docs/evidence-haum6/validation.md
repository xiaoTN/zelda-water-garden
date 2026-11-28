# HAUM-6 提交前复验

日期：2026-10-22。版本：v1.17.1。基线：`a174533aedc1e1675863d0916e26301a470f18b8`（远端 `main`）。

当前功能改动原本就在本地主干：水面按每次动画回调绘制，波动模拟保持固定 60 Hz，长按蓄波按经过时间累积，持续掉帧时降低画质。此次保留这些代码，提交版本号、性能回归脚本、HAUM-5 与 v1.17.1 的已有验收材料，并补充本次独立复验结果。

原目录 `.git` 指向仓库外的只读子模块元数据，原地 `git fetch` 无法写入 `FETCH_HEAD`；原地构建不能删除已有 ZIP，报 `EPERM`。本次在 `tmp/haum6/local-checkout/` 创建独立 Git 检出，沿用用户配置的提交身份，复制当前待提交的功能与文档。其 32 个运行文件与原工作区逐字节一致。原目录文件、自动管理的 AGENTS.md 运行时段和 `.multica/` 均保留；后两项未纳入功能提交。

| 门禁 | 结果 |
| --- | --- |
| `npm.cmd --prefix tmp/haum6/local-checkout run build` | 119/119 单元测试通过；32 文件包检查通过；源码与 ZIP 审计零警告；ZIP 根入口、文件类型、清单与源文件字节核对通过 |
| `npm.cmd --prefix tmp/haum6/local-checkout run test:browser` | 全部 13 个脚本通过，覆盖水面性能、开放水面、纸船拖动与水流、雪球惯性、场景切换、音乐、音频重入、渲染恢复、综合交互、雪地/云层、形变与对象容量 |
| 随仓技能 `audit_artifact.mjs` | 独立检出的 `src/` 和成品 ZIP 均为 PASS，零警告 |
| 水面性能 | 两档均通过 60/90/120 Hz 受控回调测试，保持 60 Hz 模拟、稳定长按强度和慢帧降档；暴雨与持续拨水的两种视口、两档实际绘制均约 60 FPS |
| 3D 与恢复 | 五种视口、两档画质、波高极值的 GPU 全屏覆盖、相机射线、八个屏幕边缘输入、真实形变、context 恢复、无 WebGL 提示、隐藏暂停与离线运行通过 |
| 截图 | 本次普通/低档暴雨拨水截图已查看，保留为 `performance-390-normal.png` 与 `performance-390-low.png` |

本目录保留 13 份新生成的浏览器报告和成品 manifest。历史验收目录保持原样，避免将旧验证说明与新测量混用。执行日志及其余截图保留在本地忽略目录 `tmp/haum6/`。

成品：`artifacts/haum6/zelda-water-garden-minitool-v1.17.1.zip`，1,238,335 字节，32 个条目；SHA-256：`6f1cd9a2fe090cd76bebafde16e1ff780ef249598ef135e214db53ef2c5eb581`。

环境：Windows / Edge 155 / NVIDIA RTX 4070，ANGLE D3D11。实体高刷新屏幕、Chrome 61 / Android 8.1、小红书真机容器及手机硬件性能均未实测。

原目录的 Git 提交指针受元数据权限限制，未同步更新；功能提交在上述独立检出生成；推送受阻，详情如下。集合仓库的子模块指针未变更。

## 推送阻碍

本机 HTTPS 推送返回 `fatal: could not read Username for 'https://github.com': terminal prompts disabled`，`gh auth status` 确认 xiaoTN 的本机令牌已失效。已连接的 GitHub 服务能读取仓库并显示写入权限，但首次写入尝试被自动审批拦截：`MCP tool call requires approval, but approval policy is never`。连接未执行该写入，远端主干没有更新。

全部功能和验收材料已提交到独立检出的 `main`。增量 Git bundle 随任务结果交付，基于远端已有的 `a174533`，并通过 `git bundle verify`。恢复本机 GitHub 登录后，可从独立检出正常推送；原工作区的元数据权限问题仍需在具备写入权限的环境中处理。
