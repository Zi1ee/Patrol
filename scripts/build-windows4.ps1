[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$VerifiedPreviewZip,
  [Parameter(Mandatory)][string]$Destination,
  [string]$BuilderDirectory,
  [string]$Commit,
  [switch]$Interim
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
function Checked($cmd) { & $cmd; if ($LASTEXITCODE) { throw "Build command exited with $LASTEXITCODE" } }
function Sha($file) { (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() }
function WriteUtf8($path,$value) { [IO.File]::WriteAllText($path,$value,[Text.UTF8Encoding]::new($false)) }
$previewDigest = 'db781272dfb4331d771549ae4de622b7c9362b0520fae98cead91c7919a6eb7c'
if ((Sha $VerifiedPreviewZip) -cne $previewDigest) { throw 'Expected the verified public Preview 5 Windows archive.' }
if (-not [IO.Path]::IsPathFullyQualified($Destination)) { throw 'Supply a new absolute destination directory.' }
$out = [IO.Path]::GetFullPath($Destination)
function PlainAncestors([string]$path) {
  for ($p=$path; $p; $p=Split-Path -Parent $p) {
    if (Test-Path -LiteralPath $p) {
      if ((Get-Item -Force -LiteralPath $p).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked build path: $p" }
    }
    if ($p -ceq [IO.Path]::GetPathRoot($p)) { break }
  }
}
PlainAncestors $out
PlainAncestors (Join-Path $root 'dist')
PlainAncestors (Join-Path $root 'server\target')
if (Test-Path -LiteralPath $out) { throw 'Refusing to overwrite an existing artifact directory.' }
if ($Interim -and ((Split-Path $out -Leaf) -cnotmatch 'NOT-FOR-RELEASE')) { throw 'Interim artifacts require NOT-FOR-RELEASE in the destination name.' }
if (-not $Interim) {
  if ($Commit -cnotmatch '^[a-f0-9]{40}$' -or ((git -C $root rev-parse HEAD | Out-String).Trim() -cne $Commit) -or (git -C $root status --porcelain)) {
    throw 'Formal packaging requires a clean, isolated checkout and its exact commit SHA.'
  }
  if (-not $BuilderDirectory) { throw 'Supply desktop/node_modules from the locked electron-builder install.' }
}
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -cne '4.0.0') { throw "Unexpected release version: $version" }
Push-Location -LiteralPath $root
try {
  Checked { npm.cmd run build }
  Checked { mvn.cmd -o -f server/pom.xml clean verify }
  $html = Join-Path $root 'dist\Patrol-3.html'
  $jar = Join-Path $root 'server\target\patrol-server-3.0.0-SNAPSHOT.jar'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [IO.Compression.ZipFile]::OpenRead($jar)
  try {
    $entry = $archive.GetEntry('BOOT-INF/classes/Patrol-3.html')
    if (-not $entry) { throw 'Compiled server is missing the verified web bundle.' }
    $stream = $entry.Open()
    try {
      $hash = [Security.Cryptography.SHA256]::Create()
      try { $embedded = [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','').ToLowerInvariant() } finally { $hash.Dispose() }
    } finally { $stream.Dispose() }
    if ($embedded -cne (Sha $html)) { throw 'Server page and replay page differ.' }
  } finally { $archive.Dispose() }
  $workspace = Join-Path $out 'workspace'
  $build = Join-Path $out 'build'
  $release = Join-Path $out 'release'
  [void][IO.Directory]::CreateDirectory($workspace)
  [void][IO.Directory]::CreateDirectory($build)
  [void][IO.Directory]::CreateDirectory($release)
  Checked { tar.exe -xf $VerifiedPreviewZip -C $workspace }
  $program = Join-Path $workspace 'Patrol-3'
  $resources = Join-Path $program 'resources'
  foreach ($pair in @{
    'desktop/main3.cjs'='app/main.cjs';'desktop/update3.cjs'='app/update3.cjs';'desktop/update-preload.cjs'='app/update-preload.cjs'
    'desktop/loading.html'='app/loading.html';'desktop/icon.ico'='icon.ico';'dist/Patrol-3.html'='dist/Patrol-3.html'
    'server/target/patrol-server-3.0.0-SNAPSHOT.jar'='server.jar';'scripts/verify-flight.cjs'='scripts/verify-flight.cjs'
  }.GetEnumerator()) {
    Copy-Item -LiteralPath (Join-Path $root $pair.Key) -Destination (Join-Path $resources $pair.Value)
  }
  WriteUtf8 (Join-Path $resources 'app/package.json') (@{name='patrol-3';productName='Patrol 3';version=$version;main='main.cjs'} | ConvertTo-Json -Compress)
  $readme = Join-Path $program 'README.txt'
  $licenses = [IO.File]::ReadAllText($readme) -split 'Distribution notes',2
  if ($licenses.Length -ne 2) { throw 'Runtime license notices missing.' }
  $source = if ($Interim) { 'LOCAL INTERIM BUILD - NOT FOR RELEASE' } else { "Source: https://github.com/Zi1ee/Patrol/tree/$Commit" }
  WriteUtf8 $readme ("Patrol $version / Windows x64"+[Environment]::NewLine+$source+[Environment]::NewLine+
    "Close the old game first and use the same Windows account and existing game login. One-time Preview 5 to Patrol 4 upgrade: download manually from the official Releases page. Unsigned: no automatic installation."+[Environment]::NewLine+
    "ZIP: extract to a new folder and open 'Patrol 3.exe'. Internal filenames and storage identity are retained so accounts/settings can migrate. Requires Edge or Chrome; Java is included."+[Environment]::NewLine+[Environment]::NewLine+
    "Distribution notes"+$licenses[1])
  foreach ($bad in (Get-ChildItem -LiteralPath $program -Force -Recurse | Where-Object {($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $_.Name -match '[.]mv[.]db$|[.]log$|^managed-install[.]json$|^PatrolBackups$'})) {
    throw "Unexpected local or linked file in payload: $($bad.FullName)"
  }
  $zip = if ($Interim) { Join-Path $workspace 'fixture.zip' } else { Join-Path $release "Patrol-$version-windows-x64.zip" }
  Checked { tar.exe -acf $zip -C $workspace Patrol-3 }
  $zipDigest = Sha $zip
  $versionFile = Join-Path $build 'version.txt'
  $digestFile = Join-Path $build 'payload-sha256.txt'
  $assembly = Join-Path $build 'AssemblyInfo.cs'
  $manifest = Join-Path $build 'setup.manifest'
  WriteUtf8 $versionFile $version
  WriteUtf8 $digestFile $zipDigest
  WriteUtf8 $assembly '[assembly:System.Reflection.AssemblyVersion("4.0.0.0")][assembly:System.Reflection.AssemblyInformationalVersion("4.0.0")]'
  WriteUtf8 $manifest '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><assemblyIdentity name="Zi1ee.Patrol4.Setup" version="4.0.0.0" processorArchitecture="amd64" type="win32"/><trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo></assembly>'
  $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  $compilerArgs=@('/nologo','/optimize+','/platform:x64','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.IO.Compression.dll','/r:System.Web.Extensions.dll','/r:Microsoft.CSharp.dll',"/win32manifest:$manifest",('/win32icon:'+(Join-Path $root 'desktop\icon.ico')),"/resource:$zip,payload","/resource:$versionFile,version","/resource:$digestFile,payload-sha256",(Join-Path $PSScriptRoot 'setup4.cs'),$assembly)
  # The fixture executable is not a release asset. It uses the exact same staged ZIP and code as the real setup.
  Checked { & $compiler '/target:exe' '/define:PATROL_TEST' ('/out:'+(Join-Path $build 'test-preview40.exe')) @compilerArgs }
  Copy-Item -LiteralPath (Join-Path $root 'tests/setup4-migration.cjs') -Destination (Join-Path $out 'setup4-migration.cjs')
  $setup = $null
  if ($Interim) {
    Write-Output "NOT FOR RELEASE: $out"
    if (-not $BuilderDirectory) { return }
    $release = Join-Path $out 'portable-NOT-FOR-RELEASE'
    [void][IO.Directory]::CreateDirectory($release)
  } else {
    $setup=Join-Path $release "Patrol-$version-windows-x64-choose-folder-setup.exe"
    Checked { & $compiler '/target:winexe' ('/out:'+$setup) @compilerArgs }
  }
  $builder=Join-Path $BuilderDirectory 'electron-builder\out\cli\cli.js'
  if ((Get-Content -LiteralPath (Join-Path $BuilderDirectory 'electron-builder\package.json') -Raw | ConvertFrom-Json).version -cne '26.18.0') { throw 'Unexpected electron-builder version.' }
  $appMeta=@{name='patrol-3';productName='Patrol 3';version=$version;description='Patrol 4';author='Zi1ee';main='main.cjs';devDependencies=@{electron='45.7.0'}}
  WriteUtf8 (Join-Path $workspace 'package.json') ($appMeta | ConvertTo-Json -Depth 5)
  $config=@{
    productName='Patrol 3';compression='normal';npmRebuild=$false;electronVersion='45.7.0';appId='io.github.zi1ee.patrol3'
    win=@{signAndEditExecutable=$false;icon=(Join-Path $resources 'icon.ico')}
    portable=@{warningsAsErrors=$true;artifactName="Patrol-$version-windows-x64-portable.exe";requestExecutionLevel='user';useZip=$false;unpackDirName=$true}
    directories=@{output=$release}
  }
  $configFile=Join-Path $workspace 'portable-config.json'
  WriteUtf8 $configFile ($config | ConvertTo-Json -Depth 5)
  $prior=[Environment]::GetEnvironmentVariable('CSC_IDENTITY_AUTO_DISCOVERY','Process')
  try {
    [Environment]::SetEnvironmentVariable('CSC_IDENTITY_AUTO_DISCOVERY','false','Process')
    Checked { node $builder --projectDir $workspace --config $configFile --prepackaged $program --win portable --x64 --publish never }
  } finally { [Environment]::SetEnvironmentVariable('CSC_IDENTITY_AUTO_DISCOVERY',$prior,'Process') }
  $portable=Join-Path $release "Patrol-$version-windows-x64-portable.exe"
  if ($Interim) { Write-Output "NOT FOR RELEASE: $portable"; return }
  if (((git -C $root rev-parse HEAD | Out-String).Trim() -cne $Commit) -or (git -C $root status --porcelain)) { throw 'Source changed during build; do not release artifacts.' }
  foreach ($file in @($zip,$setup,$portable)) {
    WriteUtf8 ($file+'.sha256') ((Sha $file)+'  '+(Split-Path $file -Leaf)+[char]10)
  }
  WriteUtf8 (Join-Path $out 'provenance.json') ((@{commit=$Commit;version=$version;clientSha256=$embedded;runtimeZipSha256=$previewDigest;unsigned=$true} | ConvertTo-Json)+[char]10)
  Write-Output "Local candidates: $release"
} finally { Pop-Location }
