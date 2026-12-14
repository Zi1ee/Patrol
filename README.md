# Patrol 4.1 · Air Combat & Survival

**Patrol** 是单人像素街机飞行游戏。可以在秋日湖区自由飞行，挑战六章三十关，或进入生存夺宝搜集物资并撤离。4.1 改进账号仓库，也放缓了后期数值增长。

> **[下载 Windows x64 安装版 · 可选 D / E 盘](https://github.com/Zi1ee/Patrol/releases/download/v4.1.0/Patrol-4.1.0-windows-x64-choose-folder-setup.exe)** · **[单文件便携 EXE](https://github.com/Zi1ee/Patrol/releases/download/v4.1.0/Patrol-4.1.0-windows-x64-portable.exe)** · [备用 ZIP](https://github.com/Zi1ee/Patrol/releases/download/v4.1.0/Patrol-4.1.0-windows-x64.zip)
>
> [4.1 发布说明与 SHA-256](https://github.com/Zi1ee/Patrol/releases/tag/v4.1.0) · [玩法与键位](https://github.com/Zi1ee/Patrol/blob/18168405791b8103da3343e755bbc9c4c4f77e8f/docs/%E7%8E%A9%E6%B3%95%E4%B8%8E%E6%95%99%E7%A8%8B-4.md)

- **安装版**：首装可选择本机 NTFS 磁盘上的新目录，之后沿用安装位置。重复安装同版不会复制程序。升级保留一份完整回退；更早的受管回退须单独同意才处理。可以自行选择、确认只把一个已验证的旧版 EXE 移入回收站。不自动删除下载包、旧文件夹或存档。
- **便携版**：下载这个 EXE 后双击，不安装、不手动解压、不改快捷方式。若选 ZIP，请完整解压后运行 `Patrol-3` 内的 `Patrol 3.exe`。
- **启动条件**：Windows x64 和 Edge 或 Chrome，Java 已随包提供。EXE 未签名，Windows 可能显示安全提示。
- **升级**：4.0 可以从设置检查更新，再打开官方发布页手动下载。3.x 预览玩家可直接使用上面的链接。先退出旧游戏，再在同一 Windows 用户下用原游戏账号登录。账号、资产与进度保留；确认迁移成功前保留旧包和数据库备份，不要两版共用迁移后的存档。

## 4.1 更新

- **仓库看属性和数量。** 指针停在装备上时显示属性，离开就收起；键盘聚焦也可查看。已装备、闲置装备和零件数量会随仓库操作更新。
- **右键升级，两件对比。** 右键能看到升级费用和不可升级的原因。先选第一件，再选第二件查看并排属性与差值。
- **闲置装备批量出售。** 选择可出售的装备和数量，确认名称、件数和预计金币后统一结算。保护中的装备和当前装备不会被批量卖出。
- **后期成长放缓。** 调低部分后期装备与机体增益、局内累积和后期结算奖励；原有装备、金币、钻石、零件、已获得的等级和进度不回收。

![Patrol 4.1 仓库的实时数量与两件装备并排对比](docs/screenshots/4.1/warehouse-compare.png)

[查看批量出售核对画面](docs/screenshots/4.1/batch-sale-review.png)

## 4.x 基本玩法

![Patrol 4.0 模式轮播与自由飞行规则入口](docs/screenshots/4.0/mode-carousel.png)

- **机库、账号仓库、商店分开。** 机库只展示已拥有的战机。账号仓库左边是已装备，右边是可排序的闲置装备；右键、菜单键、Shift+F10 或触屏「⋯」打开操作。生存里按 B 打开的局内仓库依然独立。
- **每日战机。** 商店从未拥有的战机中生成最多三架，每天 **UTC 00:00** 刷新（北京时间 08:00）。当日已购不会补位。战机可用金币或钻石购买，从 Lv.1 起步；涂装和炫彩在单机的机库页面用钻石解锁，预览不收费。
- **起飞先看规则。** 左下角菜单可用 W/S、滚轮及 Enter。点开始飞行后用 A/D 或左右箭头切换模式卡，再按 Enter 查看规则。飞行时只接受键盘操作，菜单仍可点按。
- **新飞机与成长。** 红隼、星鳐、极光加入，机库共 11 种机型。敌机外观随种子变化，不影响正式重放。装备和敌机上限提高、每级收益变缓，生存对局仍由本机服务器验证。
- **飞行员顶栏。** 点击金币、钻石可查赚取方式和用途，邮件里可看更新说明或真实晋级通知。等级紧靠用户名；点用户名查看资料。

![Patrol 4.0 仓库：已装备、可排序的闲置清单和右键菜单](docs/screenshots/4.0/account-warehouse.png)

[查看每日商店实机画面](docs/screenshots/4.0/daily-shop.png)

默认飞行按键：W/A/S/D 飞行，J 机炮、U 导弹、K 生存追踪弹，E 制动、I 技能，1/2/3 局内强化。B 暂停开仓，H 用维修血包，进入 EXIT 后长按 Q 2.5 秒撤离。飞行学院可以逐项练习。

从 [4.1 源码](https://github.com/Zi1ee/Patrol/tree/18168405791b8103da3343e755bbc9c4c4f77e8f) 启动，请先准备 JDK、Maven、Node.js 和 Edge 或 Chrome，再运行 `Start-Patrol-3.cmd`。只本地练习可先执行 `npm run build`，再打开 `dist/Patrol-3.html`（文件名保留兼容）。详见[构建与升级说明](https://github.com/Zi1ee/Patrol/blob/18168405791b8103da3343e755bbc9c4c4f77e8f/docs/Patrol4-Windows.md)。

## 历史版

[Patrol 4.0 发布存档](https://github.com/Zi1ee/Patrol/releases/tag/v4.0.0)

[Patrol 3.0 Preview 5 发布存档](https://github.com/Zi1ee/Patrol/releases/tag/v3.0.0-preview.5)

---

<details>
<summary>旧版归档：Patrol 2.0 · Golden Hour（下载、操作与构建说明）</summary>

# Patrol 2.0 · Golden Hour

在黄昏的秋季湖区自由飞行，或完成训练、参加空战、挑战逐波来袭的敌机。飞行模式保留原版的街机操控，并提供进阶物理选项。

## 下载

- [Windows x64 便携版 Patrol.exe](https://github.com/Zi1ee/Patrol/releases/download/patrol-2.0-desktop/Patrol.exe) — 下载后双击，在独立窗口里离线玩。
- [浏览器离线版 Patrol.html](https://github.com/Zi1ee/Patrol/releases/download/patrol-2.0-desktop/Patrol.html) — 下载后用支持 WebGL 2 的浏览器打开。

桌面版和浏览器版均支持 1080p、WASD 飞行控制，以及鼠标左右键、中键和侧键的自定义绑定。

## 运行

Windows 桌面版可从 `dist/desktop/win-unpacked/Patrol.exe` 启动。`dist/desktop/Patrol.exe` 是便携版，可单独复制到其他 Windows x64 电脑运行。游戏在自己的应用窗口内运行，设置和战绩保存在桌面应用中。

直接用支持 WebGL 2 的浏览器打开 [dist/Patrol.html](dist/Patrol.html)，点击 **START FLIGHT**，选择模式后点击 **Launch sortie**。发布版包含代码和字体，可在断网环境中启动。首次打开时由 Web Worker 生成地形，之后的对局复用该世界。

在 **Dogfight → Assignment** 中，可选择区域巡逻、北线拦截、友机护航、基地防御、指定目标摧毁和限时过门。**Free Flight** 可开启敌方巡逻机。飞越战术地图上的机场补给区时，保持低空且松开加力，即可补充燃油、弹药并维修机体。

## 默认操作

| 操作 | 输入 |
| --- | --- |
| 转向、爬升和俯冲 | `A` 左转、`D` 右转、`W` 爬升、`S` 俯冲 |
| 桶滚 | `R` |
| 加力 | 按住左 `Ctrl` |
| 油门 | `1` 增加，`2` 减少 |
| 机炮 | 按住鼠标左键 |
| 选定目标 | `Tab`，将目标保持在机头前方直到锁定 |
| 发射导弹 | 鼠标右键 |
| 切换视角 | `Space`，或点击画面右上的按钮 |
| 雷达和战术地图 | `G` 切换雷达，`M` 打开战术地图 |
| 自由观察 | 按住左 `Alt` 移动鼠标 |
| 起落架 | `L` |
| 暂停 | `Esc` |

桌面鼠标用于武器和自由观察，飞行方向由飞行键控制。进入 **设置 → 操控**，选择一个动作后即可分配键盘键、鼠标左右键、中键或两个侧键，重复绑定时交换原按键。「恢复默认」会立即应用上表，升级时会保留已有的自定义键位。

飞行时隐藏鼠标，并将它锁在窗口内。按 `Esc` 会暂停并显示鼠标，点击继续飞行后重新锁定。

触屏设备可拖动转向，使用屏幕上的滚转、加力、机炮、锁定及导弹按钮。设置中可切换语言、画质、天气与时段，并调整触屏和自由观察的灵敏度及 Y 轴。窄屏驾驶舱有可切换的雷达与引擎面板。

在 **Settings → Graphics → Render quality** 可选择 **Full HD · 1080p**。16:9 游戏区域的场景和驾驶舱都按 1920 × 1080 渲染，其他窗口比例会适配画面。**High · 640p** 和 **Auto** 适合优先考虑帧率的设备。

如果在 Edge 中按住右键拖动会跳离游戏，可以在地址栏打开 `edge://settings/appearance/browserBehavior/mouseGestures`，关闭 **启用鼠标手势**。也可以在游戏的操控设置中把导弹发射绑到键盘键。

## 源码与构建

`patrol.html` 是本地源码入口。它加载 `src/` 中的配置、对局、任务、场景和菜单。使用 Node.js 20 或更新版本运行构建。

```sh
npm run build
```

脚本内联本地 CSS、JavaScript、字体及字体许可，生成 `dist/Patrol.html`。定义新任务时可复用 `src/missions.js` 中的关卡数据、目标判定与奖励规则。

在 Windows 上运行以下命令可重新打包桌面版并创建桌面快捷方式。

```powershell
npm ci --prefix desktop
npm run build:desktop
.\scripts\create-desktop-shortcut.ps1
```

运行 `npm run test:desktop` 可以验证打包后的桌面应用、离线飞行和设置保存。

## 浏览器测试

```sh
npm ci
npm test
npm run test:deterministic
npm run test:resources
npm run test:soak
```

测试使用 Playwright Core 和本机的 Chrome、Edge 或 Chromium。可通过 `PATROL_CHROME` 指定其他浏览器可执行文件。Windows 多显卡系统可以为验收进程设置 `PATROL_AMD_LUID`。长跑默认 1800 秒，样本记录在 `test-results/soak.json`。

[截图索引](docs/screenshots/README.md) · [技术架构](docs/技术架构设计.md) · [测试报告](docs/测试报告.md) · [更新日志](CHANGELOG.md)

</details>
