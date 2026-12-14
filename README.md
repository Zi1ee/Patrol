# Patrol 3.0 · Air Combat & Survival（预览版 5）

> **[下载 Windows x64 便携版 ZIP](https://github.com/Zi1ee/Patrol/releases/download/v3.0.0-preview.5/Patrol-3.0.0-preview.5-windows-x64.zip)** · [版本说明与校验值](https://github.com/Zi1ee/Patrol/releases/tag/v3.0.0-preview.5)
>
> 电脑需安装 Edge 或 Chrome。完整解压，进入 `Patrol-3` 文件夹，双击 **Patrol 3.exe**。首次进入请注册本机飞行员，进度保存在当前 Windows 用户下，不会跨电脑同步。

**老玩家升级**：预览版 4 可在首页或「设置 → 更新」找到新版；预览版 3 及更早请直接用上面的下载链接。退出旧游戏，将新包完整解压到另一个目录，在同一个 Windows 用户下用原本的游戏账号登录。确认进度正常再清理旧程序。ZIP 版不自动安装，存档不需要搬动。

用 **W / S** 或鼠标滚轮在左下角菜单中选择，按 **Enter** 或点击确认。首次游玩可先进入「飞行学院」。声音默认关闭，可在菜单的「声音」中打开；点击右上角用户名查看飞行员资料。

在「机库」把已拥有的战机设为出战。8 架战机在飞行中有各自的外形与原色，应用涂装后仍保留机型轮廓。飞行学院和生存模式的免费新手配置使用雀鹰。

## 本版重点：生存夺宝

- **B 暂停开仓。** 仓库从 10 格可扩到 14、18 格，可选中物品强化、合成或丢弃。拾取装备时会提示配方及缺少的材料。
- **中期成长与补给。** 调整敌机密度，每个前期阶段提供转向、耐久和补给。暂停可用局内积分买弹药和维修血包（H 使用），不扣账户金币。
- **追踪弹与撤离。** Tab 选中敌机，J 使用追踪弹，范围内无遮挡即可命中，无需等待锁定。进入绿色 EXIT 后长按 Q **2.5 秒**，右上角显示读条。受伤不打断；松开或离开重置，被击毁不能撤离。

![Preview 5：生存模式的局内仓库与配件合成](docs/screenshots/3.0/preview5-warehouse.png)

![Preview 5：绿色 EXIT 内的撤离读条](docs/screenshots/3.0/preview5-exit.png)

从源码启动请先准备 JDK、Maven、Node.js 和 Edge 或 Chrome，再双击 `Start-Patrol-3.cmd`。改动源码后双击 `Build-Patrol-3.cmd`。仅练习可执行 `npm run build` 后打开 `dist/Patrol-3.html`。

[玩法与教程](docs/玩法与教程-3.md) · [实机录像](docs/screenshots/3.0/academy.webm) · [进度与待办](docs/Patrol-3.0.md) · [关卡、战机、经济与图鉴](docs/数值与图鉴-3.md) · [Windows 更新与存档](docs/Windows-updates-3.md) · [部署、数据库与 API](docs/部署与接口-3.md) · [实测记录](docs/测试报告-3.md)

## 以下为 2.0 兼容版资料

# Patrol 2.0 · Golden Hour

在黄昏的秋季湖区自由飞行，或完成训练、参加空战、挑战逐波来袭的敌机。飞行模式保留原版的街机操控，并提供进阶物理选项。

## 下载

- [Windows x64 便携版 Patrol.exe](https://github.com/Zi1ee/Patrol/releases/latest/download/Patrol.exe) — 下载后双击，在独立窗口里离线玩。
- [浏览器离线版 Patrol.html](https://github.com/Zi1ee/Patrol/releases/latest/download/Patrol.html) — 下载后用支持 WebGL 2 的浏览器打开。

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

脚本内联本地 CSS、JavaScript、字体及字体许可，当前分支生成 `dist/Patrol-3.html`，旧文件 `dist/Patrol.html` 保持不变。定义新任务时可复用 `src/missions.js` 中的关卡数据、目标判定与奖励规则。

在 Windows 上运行以下命令可重新打包 2.0 桌面版并创建旧版快捷方式。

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
