$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$program = (Resolve-Path -LiteralPath (Join-Path $project 'dist/desktop/win-unpacked/Patrol.exe')).Path
$programDir = Split-Path -Parent $program
$icon = (Resolve-Path -LiteralPath (Join-Path $programDir 'resources/icon.ico')).Path
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$shell = New-Object -ComObject WScript.Shell

$number = 1
do {
    $name = if ($number -eq 1) { 'Patrol.lnk' } else { "Patrol ($number).lnk" }
    $path = Join-Path $desktop $name
    $shortcut = $shell.CreateShortcut($path)
    $number++
} while ((Test-Path -LiteralPath $path) -and ($shortcut.TargetPath -ne $program))

$shortcut.TargetPath = $program
$shortcut.WorkingDirectory = $programDir
$shortcut.IconLocation = "$icon,0"
$shortcut.Description = 'Play Patrol: Golden Hour'
$shortcut.Save()

[PSCustomObject]@{
    DesktopShortcut = $path
    Target = $shell.CreateShortcut($path).TargetPath
}
