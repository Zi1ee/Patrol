# Patrol 3.0 · Air Combat & Survival（预览版 5）

驾驶一架雀鹰，贴着夕阳下的湖面飞进山谷。**Patrol** 是一款像素风街机飞行游戏：你可以自由探索、完成护航任务，也可以在「生存夺宝」里搜集物资。在本局仓库里组合装备、用积分换补给，再带着战利品穿过绿色撤离门。

> **[下载 Windows x64 安装版（可选 D / E 盘，约 235 MiB）](https://github.com/Zi1ee/Patrol/releases/download/v3.0.0-preview.5/Patrol-3.0.0-preview.5-windows-x64-choose-folder-setup.exe)** · **[下载单文件便携 EXE（约 177 MiB）](https://github.com/Zi1ee/Patrol/releases/download/v3.0.0-preview.5/Patrol-3.0.0-preview.5-windows-x64-portable.exe)** · [版本说明与 SHA-256](https://github.com/Zi1ee/Patrol/releases/tag/v3.0.0-preview.5)
>
> 两个版本均需 Edge 或 Chrome，EXE 未签名，Windows 可能显示安全提示。下载其中一个即可。首次游玩请注册本机账号。

**需要选盘符、创建桌面快捷方式：使用安装版。** 首装请选择本机 NTFS 磁盘上的新目录，升级沿用原受管目录。安装时可以取消、保留旧版备份，或在新版核验成功后清理安装器管理的旧程序。手动下载的 EXE、ZIP、解压目录及存档不会清理。核实过的旧快捷方式只有确认后才替换，并保留备份。

**只想双击开玩：使用便携 EXE。** 不安装、不需手动解压，也不创建或替换桌面快捷方式。也可用[备用 ZIP](https://github.com/Zi1ee/Patrol/releases/download/v3.0.0-preview.5/Patrol-3.0.0-preview.5-windows-x64.zip)，完整解压后进入 `Patrol-3`，双击 `Patrol 3.exe`。

**老玩家升级**：先退出旧游戏，在同一个 Windows 用户下用原账号登录，不必移动存档，进度不跨设备同步。预览版 4 起可在游戏里检查新版；发现新版后从官方发布页手动下载，不会自动安装。

## 本版重点：生存夺宝

- **B 暂停开仓。** 仓库从 10 格可扩到 14、18 格，可选中物品强化、合成或丢弃。拾取装备时会提示配方及缺少的材料。
- **中期成长与补给。** 调整敌机密度，每个前期阶段提供转向、耐久和补给。暂停可用局内积分买弹药和维修血包（H 使用），不扣账户金币。
- **追踪弹与撤离。** Tab 选中敌机，J 使用追踪弹，范围内无遮挡即可命中，无需等待锁定。进入绿色 EXIT 后长按 Q **2.5 秒**，右上角显示读条。受伤不打断；松开或离开重置，被击毁不能撤离。

![预览版 5 实机：仓位、扩容、选中物品强化和配方](docs/screenshots/3.0/preview5-warehouse.png)

![预览版 5 实机：绿色 EXIT 与右上角撤离读条](docs/screenshots/3.0/preview5-exit.png)

## 从首页出发

左下角有 **9 个选项**。按 **W / S** 或滚动鼠标滚轮上下选择，按 **Enter** 或直接点击确认。到达第一项或最后一项时，菜单会停住，不会跳到另一端。

| 顺序 | 菜单 |
| :--- | :--- |
| 01–03 | 开始飞行 → 飞行学院 → 机库 |
| 04–06 | 成就与任务 → 战绩 → 指南 |
| 07–09 | 起飞视角 → 声音 → 设置 |

点击右上角的**用户名**可查看飞行员资料、修改密码或退出登录。声音默认关闭，打开后每切换一项会响一声。飞行按键提示在起飞后显示。

## 选一架战机

在 **机库** 里预览战机和涂装，选中已拥有的战机，点击 **设为出战**。8 架战机在飞行中各有自己的 3D 轮廓和原色。试试在追尾或俯视视角下对比白橙宽翼的泰坦和金红色的凤凰。更换涂装会保留机型轮廓。

自由飞行可以临时换一架战机，不会改变下次出战的默认选择。飞行学院和生存模式的免费新手配置固定使用雀鹰。

## 第一次玩，选什么模式？

- **飞行学院**：25 节课都能先看演示，再单独练习。进度自动保存，下次登录可以接着学。
- **自由飞行 / 空中对战**：想看风景就选一张地图，换个时段或天气；想练习对战就接下拦截、护航等任务。
- **闯关模式**：从平稳飞行开始，逐步挑战夜航和风暴。共 6 章 30 关，每关最高三星。
- **生存夺宝**：搜集物资、管理局内仓库，在限时撤离窗口长按 Q 带货返航。地图在左上，机体信息在左下，任务在右上，三块区域可在「设置 → 生存界面」分别调节大小。

回到 **机库 → 合成图鉴**，可以查看 10 套配方、每种材料的缺口，点击材料还能查看获取途径。

[新手教程与操作说明](https://github.com/Zi1ee/Patrol/blob/efe33d8c9636c72bb116217455f55775fc5fcbeb/docs/玩法与教程-3.md) · [预览版 5 源码](https://github.com/Zi1ee/Patrol/tree/efe33d8c9636c72bb116217455f55775fc5fcbeb)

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
