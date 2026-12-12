# Patrol 2.0 · Golden Hour

在黄昏的秋季湖区自由飞行，或完成训练、参加空战、挑战逐波来袭的敌机。飞行模式保留原版的街机操控，并提供进阶物理选项。

## 运行

直接用支持 WebGL 2 的浏览器打开 [dist/Patrol.html](dist/Patrol.html)，点击 **START FLIGHT**，选择模式后点击 **Launch sortie**。发布版包含代码和字体，可在断网环境中启动。首次打开时由 Web Worker 生成地形，之后的对局复用该世界。

在 **Dogfight → Assignment** 中，可选择区域巡逻、北线拦截、友机护航、基地防御、指定目标摧毁和限时过门。**Free Flight** 可开启敌方巡逻机。飞越战术地图上的机场补给区时，保持低空且松开加力，即可补充燃油、弹药并维修机体。

## 默认操作

| 操作 | 输入 |
| --- | --- |
| 转向、爬升和俯冲 | 鼠标或方向键 |
| 桶滚 | 短按左键或按 `R` |
| 加力 | 长按左键或 `Shift` |
| 油门 | `W` 增加，`S` 减少 |
| 机炮 | 长按 `G` 或鼠标中键 |
| 选定目标 | `Tab`，将目标保持在机头前方直到锁定 |
| 发射导弹 | 右键或 `F` |
| 切换视角 | `Space`，或点击画面右上的按钮 |
| 雷达和战术地图 | `V` 切换雷达，`M` 打开战术地图 |
| 自由观察 | 按住 `Alt` 移动鼠标 |
| 起落架 | `L` |
| 暂停 | `Esc` |

触屏设备以手指按下处为转向中心，使用屏幕上的滚转、加力、机炮、锁定及导弹按钮。设置中可切换语言、画质、天气与时段，并调整灵敏度、Y 轴、音量和按键。窄屏驾驶舱有可切换的雷达与引擎面板。

## 源码与构建

`patrol.html` 是本地源码入口。它加载 `src/` 中的配置、对局、任务、场景和菜单。使用 Node.js 20 或更新版本运行构建。

```sh
npm run build
```

脚本内联本地 CSS、JavaScript、字体及字体许可，生成 `dist/Patrol.html`。定义新任务时可复用 `src/missions.js` 中的关卡数据、目标判定与奖励规则。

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
