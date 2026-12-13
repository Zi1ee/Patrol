Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "WordFunc.nsh"
!addplugindir "${PLUGINS}"

Name "Patrol 3"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\patrol-3-managed"
RequestExecutionLevel user
SetCompressor /SOLID zlib
CRCCheck force
VIProductVersion "${VERSION_NUM}"
VIAddVersionKey /LANG=1033 "ProductName" "Patrol 3"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "OriginalFilename" "${ORIGINAL_FILENAME}"
VIAddVersionKey /LANG=1033 "FileDescription" "Patrol 3 Windows Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "CompanyName" "Zi1ee"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Patrol 3 contributors"

!define APPKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\io.github.zi1ee.patrol3"
!define MUI_ICON "${GAMEDIR}\icon.ico"
!define MUI_UNICON "${GAMEDIR}\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "Install or update Patrol 3 for this Windows account only. Close the game before continuing.$\r$\n$\r$\nExisting local accounts and progress are kept. The standalone ZIP and its shortcuts are not changed."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Patrol 3.exe"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchGame
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Check all managed directories/files. Never follow reparse points.
!macro CheckEntry Path IsDir
  System::Call 'kernel32::GetFileAttributesW(w "${Path}")i.r8 ?e'
  Pop $9
  ${If} $8 != -1
    IntOp $9 $8 & 0x410
    ${If} ${IsDir} == 1
      ${If} $9 != 16
        Goto unsafePath
      ${EndIf}
    ${ElseIf} $9 != 0
      Goto unsafePath
    ${EndIf}
  ${ElseIf} $9 != 2
  ${AndIf} $9 != 3
    Goto unsafePath
  ${EndIf}
!macroend

!macro RuntimeCheck
  StrCpy $7 0
  runningLoop:
    nsProcess::_FindProcess /NOUNLOAD "Patrol 3.exe"
    Pop $6
    StrCmp $6 603 notRunning
    IntOp $7 $7 + 1
    ${If} $6 == 0
    ${AndIf} $7 < 16
      Sleep 500
      Goto runningLoop
    ${EndIf}
    nsProcess::_Unload
    SetErrorLevel 1602
    MessageBox MB_OK|MB_ICONEXCLAMATION "Close Patrol 3 and try again. The installer has not stopped the game." /SD IDOK
    Abort
  notRunning:
    nsProcess::_Unload
!macroend

!macro Guard
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\patrol-3-managed"
  StrCmp $LOCALAPPDATA "" unsafePath
  !insertmacro CheckEntry "$LOCALAPPDATA" 1
  !insertmacro CheckEntry "$LOCALAPPDATA\Programs" 1
  !insertmacro CheckEntry "$INSTDIR" 1
  !insertmacro CheckEntry "$INSTDIR\Uninstall Patrol 3.exe" 0
  !include "${GENERATED}\check.nsh"
  Goto pathOk
  unsafePath:
    SetErrorLevel 5
    MessageBox MB_OK|MB_ICONSTOP "The Patrol 3 installation path could not be verified. No files have been changed." /SD IDOK
    Abort
  pathOk:
!macroend

!macro RequireRegistered
  ReadRegStr $0 HKCU "${APPKEY}" "InstallLocation"
  StrCmp $0 $INSTDIR 0 unmanaged
  IfFileExists "$INSTDIR\resources\managed-install.json" +1 unmanaged
  IfFileExists "$INSTDIR\Uninstall Patrol 3.exe" registered
  unmanaged:
    SetErrorLevel 5
    MessageBox MB_OK|MB_ICONSTOP "This existing directory is not managed by the Patrol 3 installer. No files have been changed." /SD IDOK
    Abort
  registered:
!macroend

!macro InstallerLock
  System::Call 'kernel32::CreateMutexW(p 0, i 1, w "Local\io.github.zi1ee.patrol3.setup")p.r6 ?e'
  Pop $7
  StrCmp $6 0 busySetup
  StrCmp $7 183 busySetup unlocked
  busySetup:
    SetErrorLevel 1618
    MessageBox MB_OK|MB_ICONEXCLAMATION "A Patrol 3 installer is already running."
    Abort
  unlocked:
!macroend

Function .onInit
  IfSilent 0 +3
    SetErrorLevel 1602
    Quit
  !insertmacro Guard
  !insertmacro InstallerLock
FunctionEnd

Section "Patrol 3"
  !insertmacro Guard
  System::Call 'kernel32::GetFileAttributesW(w "$INSTDIR")i.r8'
  StrCmp $8 -1 firstInstall
  !insertmacro RequireRegistered
  ReadRegStr $3 HKCU "${APPKEY}" "PatrolVersionOrder"
  StrCmp $3 "" downgrade
  ${VersionCompare} "${VERSION_ORDER}" "$3" $4
  StrCmp $4 2 downgrade firstInstall
  downgrade:
    SetErrorLevel 1638
    MessageBox MB_OK|MB_ICONSTOP "This setup is older than the installed Patrol 3 version, or could not verify its version."
    Abort
  firstInstall:
  !insertmacro RuntimeCheck
  SetOutPath "$INSTDIR"
  !include "${GENERATED}\install.nsh"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall Patrol 3.exe"
  WriteRegStr HKCU "${APPKEY}" "DisplayName" "Patrol 3"
  WriteRegStr HKCU "${APPKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${APPKEY}" "DisplayIcon" "$INSTDIR\Patrol 3.exe"
  WriteRegStr HKCU "${APPKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "UninstallString" '$\"$INSTDIR\Uninstall Patrol 3.exe$\"'
  WriteRegDWORD HKCU "${APPKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APPKEY}" "NoRepair" 1
  WriteRegStr HKCU "${APPKEY}" "PatrolVersionOrder" "${VERSION_ORDER}"
  ; No change to Desktop or existing Start Menu shortcuts.
  System::Call 'kernel32::GetFileAttributesW(w "$SMPROGRAMS\Patrol 3 (Installed).lnk")i.r8 ?e'
  Pop $9
  ${If} $8 == -1
  ${AndIf} $9 == 2
    ClearErrors
    CreateShortCut "$SMPROGRAMS\Patrol 3 (Installed).lnk" "$INSTDIR\Patrol 3.exe" "" "$INSTDIR\Patrol 3.exe" 0 SW_SHOWNORMAL "" "Patrol 3 (NSIS managed)"
    ${IfNot} ${Errors}
      WriteRegDWORD HKCU "${APPKEY}" "CreatedStartMenuShortcut" 1
    ${EndIf}
  ${EndIf}
SectionEnd

Function LaunchGame
  SetOutPath "$INSTDIR"
  ExecShell "open" "$INSTDIR\Patrol 3.exe"
FunctionEnd

Function un.onInit
  IfSilent 0 +3
    SetErrorLevel 1602
    Quit
  !insertmacro Guard
  !insertmacro RequireRegistered
  !insertmacro InstallerLock
FunctionEnd

Section "Uninstall"
  !insertmacro Guard
  !insertmacro RequireRegistered
  !insertmacro RuntimeCheck
  SetOutPath "$LOCALAPPDATA"
  !include "${GENERATED}\uninstall.nsh"
  Delete "$INSTDIR\Uninstall Patrol 3.exe"
  RMDir "$INSTDIR"
  ReadRegDWORD $0 HKCU "${APPKEY}" "CreatedStartMenuShortcut"
  ${If} $0 == 1
    ; A user may have replaced the shortcut. Only clean up our exact link.
    ; On any verification error leave it untouched. This operates on the link,
    ; not its target, and never follows a reparse point or removes directories.
    nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$ErrorActionPreference = [System.Management.Automation.ActionPreference]::Stop; $$dir = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs); $$link = Join-Path $$dir 'Patrol 3 (Installed).lnk'; $$target = Join-Path ([Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)) 'Programs\patrol-3-managed\Patrol 3.exe'; $$attributes = [System.IO.File]::GetAttributes($$link); if (($$attributes -band 1040) -eq 0) { $$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($$link); if ($$shortcut.TargetPath -ieq $$target -and $$shortcut.Description -ceq 'Patrol 3 (NSIS managed)') { [System.IO.File]::Delete($$link) } }"`
    Pop $0
  ${EndIf}
  DeleteRegKey HKCU "${APPKEY}"
SectionEnd
