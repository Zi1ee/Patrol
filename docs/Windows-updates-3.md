# Patrol 3：Windows 更新与存档

## 玩家

- 本次发布的是 Windows x64 便携 ZIP，不包含自动安装程序。从 [官方发布页](https://github.com/Zi1ee/Patrol/releases/tag/v3.0.0-preview.5) 下载，关闭原游戏后完整解压到新目录，进入 Patrol-3 文件夹双击 Patrol 3.exe。使用与旧版相同的 Windows 用户和本机账号，原存档不必搬动。预览版 4 起可在游戏内检查更新；预览版 3 及更早需从官方发布页手动下载。不要解压覆盖旧程序，确认原飞行员进度正常后再清理旧程序目录。
- 如后续提供已签名安装版，首次需手动安装，再从开始菜单的 **Patrol 3 (Installed)** 启动。安装版沿用同一 Windows 用户原有的本机账号。使用原来的用户名与密码登录，不必重建角色。存档不在 GitHub，也不会同步到别的电脑。卸载程序仅处理它管理的程序文件，不删除本地账号。
- 打包版启动时只检查一次版本。新版提示在主菜单附近，详情在 **设置 → 更新**。检查失败不影响游戏；飞行中没有更新入口。只有经过可信签名验证的安装版才可下载并在你再次确认后进行安装。不会因为退出游戏自动安装，也不会强制结束正在运行的游戏。
- ZIP 版、未签名安装版或缺少完整安装资产的发布只提供官方页面。无法验证发布者时不要绕过系统安全提示。当前 preview.5 是未签名的便携预览版，没有发布安装包。
- 安装版的更新流程会先保存账号偏好，等待 Java 正常退出。首次进入不同的安装版时，在打开数据库前备份已有的 `patrol.mv.db`，存到原用户数据目录的 `PatrolBackups`，按目标版本和内容哈希命名。旧程序不会被自动删除，但不建议同时或交替运行不同版本。遇到保存、备份或签名错误，请先排查，不要覆盖原存档。

## 本地构建和验收

Windows x64，按 3.0 原要求准备 JDK、Maven、Node、Edge 或 Chrome。需有可用的完整 7-Zip CLI 来解包核验；不是精简版 `7za`。在无个人数据的干净工作区执行：

```powershell
npm ci
npm --prefix desktop ci
$env:PATROL_BUILD_VARIANT='Update'
.\Build-Patrol-3.cmd
npm run test:updates
# 生产构建此时由受控签名服务给 dist\desktop\Patrol-3-Update\Patrol 3.exe 签名
npm run build:installer3
```

- 打包脚本复用锁定版本的 electron-builder 工具链中的 NSIS，产物在 `dist/installer3/<版本>/candidate-*/`。它不安装软件或发布版本。仅当前用户安装，固定路径为 `%LOCALAPPDATA%\Programs\patrol-3-managed`，不允许静默安装、覆盖非托管目录或结束游戏。不要分发整个构建目录或测试解包目录。
- 初始安装版和后续安装版需使用同一可信代码签名证书。对生成的完整安装包再签名、时间戳并重算同目录的 `<安装包名>.sha512`：一行小写 SHA-512、两个空格、原始安装包文件名、一个 LF，UTF-8 无 BOM。不要把签名密钥放进仓库、应用或更新包。
- 将 `$setup` 设置为最终安装包的完整路径。若完整 7-Zip CLI 不在默认位置，设置 `PATROL_FULL_7ZIP_EXE`。以下命令不执行安装包：

```powershell
node scripts/verify-installer3.cjs "$setup"
node scripts/check-update-signature.cjs "$setup"
```

签名门禁不通过时，不可把产物当成自动更新包发布。将 `PATROL_PREVIOUS_3` 指向已解压的上个 ZIP 中含主程序的目录，`PATROL_MANAGED_3` 指向核验脚本输出的 `extracted` 目录；运行 `node tests/update-migration.cjs`。该测试使用隔离账号，第三次启动只更改测试副本里的版本字段来模拟下一版，不能替代在独立 Windows 测试机上用两个真实签名版本进行安装、升级和卸载联调。

## 发布协议

- 匿名、只读查询固定仓库 `Zi1ee/Patrol` 的最近 100 条 GitHub Releases。仅接受规范标签 `v3.x.y-preview.N`（预览标记开启）或 `v3.x.y`（正式标记关闭），用 semver 选择同频道严格更高的版本；不选草稿、其他主版本或模糊标签。更换频道或签名证书须先通过官方发布页人工确认。
- 只有当同一发布含有 `Patrol-<版本>-windows-x64-setup.exe` 和同名追加 `.sha512` 的文件、地址和 GitHub SHA-256 摘要都匹配时，才进入安装版下载流程。下载只允许官方仓库的该版本资产和一次 GitHub 发布资产 CDN 重定向，不接受界面提供的 URL。
- 下载后和交接前检查 SHA-512、Windows Authenticode 信任、当前启动器的证书 SHA-256 指纹、安装包产品名、原文件名和版本；交接时锁定文件且保留 Windows 互联网区域标记。签名校验、执行时权限或安全提示失败均不改用提权或免验路径。
