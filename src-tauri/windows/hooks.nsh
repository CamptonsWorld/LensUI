; Lens installer hooks (tauri.conf.json > bundle.windows.nsis.installerHooks).
;
; Lens can hide the Windows taskbar and desktop icons, start with Windows, and even replace
; Explorer as the shell. The installer and uninstaller close a running Lens by force, which skips
; Lens's own clean-up, so these hooks give Windows back (AGENTS.md: every OS change stays
; reversible and is restored when Lens goes away).
;
;   Install / upgrade: if the Lens in this folder was running, show the taskbar and desktop icons
;                      again (a Lens running from another folder is left alone). Settings are
;                      untouched, so Lens applies them again when it starts.
;   Update (in-app):   the same; nothing else changes.
;   Uninstall:         run `lens-ui.exe --remove-changes`, the same change registry as
;                      Settings > Remove all Lens changes, while the exe still exists. With
;                      "Delete the application data" ticked, %APPDATA%\LensUI goes too
;                      (unless an undo step failed: its backups live there).
;                      Log: %TEMP%\LensUI-uninstall.log
;
;                      Lens is asked to quit first (`--quit`, its own clean Quit); it is ended
;                      by force only if it is still running after that. Apps started from the
;                      Dock are the person's and stay open. With "Delete the application data"
;                      ticked, the rest of what Lens keeps goes too: %LOCALAPPDATA%\LensUI,
;                      its files in %TEMP%, the tools it downloaded beside lens-ui.exe and
;                      HKCU\Software\LensUI (docs/FAILSAFE.md §13).
;
;   Uninstall Lens completely: a shortcut beside lens-ui.exe (and in the Start menu's Lens
;                      folder, which Lens adds itself) that runs `--uninstall-completely`:
;                      asks, keeps a settings backup if wanted, gives Windows back, deletes
;                      everything and then runs this uninstaller with /P /DELETEAPPDATA.
;
;   Lens Browser:      a "Lens Browser" shortcut in the Start menu (every install and update, so
;                      existing installs get it too) and on the desktop (fresh installs only, so a
;                      shortcut the person deleted doesn't come back with every update). Both run
;                      `lens-ui.exe --open-browser`. The uninstaller removes them (only ones that
;                      point at this Lens). DESIGN.md §3.8.

Var LensWasRunning
Var OtherLensRunning

; Only the Lens in this folder counts ($INSTDIR\lens-ui.exe, through Restart Manager, as Tauri's
; own check does). Matching by name also found a Lens running from somewhere else (Lens Live, a
; build, another install): installing a test copy then showed the taskbar and desktop icons under
; that running Lens, and uninstalling one ended it (CAMPTOP 2026-12-12).
!macro LENS_FIND_RUNNING
  StrCpy $LensWasRunning 1
  StrCpy $OtherLensRunning 1
  !insertmacro RestartManager_StartSession $R0
  ${If} $R0 != ""
    !insertmacro RestartManager_RegisterFile $R0 "$INSTDIR\${MAINBINARYNAME}.exe"
    ${If} $0 = 0
      System::Call 'RSTRTMGR::RmGetList(p R0, *i .r1, *i .r2, p 0, *i .r3) i .r0'
      ${If} $0 = ${ERROR_MORE_DATA}
        StrCpy $LensWasRunning 0 ; 0 = running
      ${EndIf}
    ${EndIf}
    !insertmacro RestartManager_EndSession $R0
  ${EndIf}
  ; A lens-ui.exe running that is not this folder's: another Lens owns the desktop right now.
  ${If} $LensWasRunning <> 0
    nsis_tauri_utils::FindProcessCurrentUser "${MAINBINARYNAME}.exe"
    Pop $OtherLensRunning ; 0 = running
  ${EndIf}
!macroend

!include "WinVer.nsh"

; Lens needs Windows 10 or 11 (WebView2 and the window APIs Lens uses are not on Windows 7 or 8.1).
; Without this check the installer finished and Lens then failed to start with no clear reason.
!macro LENS_REQUIRE_WINDOWS_10
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP|MB_OK "Lens needs Windows 10 or Windows 11. This PC runs an older version of Windows, so nothing was installed." /SD IDOK
    Abort
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro LENS_REQUIRE_WINDOWS_10
  !insertmacro LENS_FIND_RUNNING
!macroend

; The Start menu shortcut's path, where Tauri puts Lens's own (no folder unless one is configured).
!macro LENS_BROWSER_START_MENU_LNK OUT
  !if "${STARTMENUFOLDER}" != ""
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    StrCpy ${OUT} "$SMPROGRAMS\$AppStartMenuFolder\Lens Browser.lnk"
  !else
    StrCpy ${OUT} "$SMPROGRAMS\Lens Browser.lnk"
  !endif
!macroend

!define LENS_UNINSTALL_LNK "Uninstall Lens completely.lnk"

!macro NSIS_HOOK_POSTINSTALL
  ${If} $LensWasRunning = 0
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --show-taskbar'
  ${EndIf}
  ; A way to take Lens off completely, where someone looks for it: beside lens-ui.exe.
  CreateShortcut "$INSTDIR\${LENS_UNINSTALL_LNK}" "$INSTDIR\${MAINBINARYNAME}.exe" "--uninstall-completely" "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWNORMAL "" "Close Lens, give Windows back and remove Lens and everything it saved"
  ; Lens Browser, one click away after install (DESIGN.md §3.8).
  !insertmacro LENS_BROWSER_START_MENU_LNK $R1
  !if "${STARTMENUFOLDER}" != ""
    CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
  !endif
  CreateShortcut "$R1" "$INSTDIR\${MAINBINARYNAME}.exe" "--open-browser" "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWNORMAL "" "Open Lens Browser"
  ${If} $UpdateMode <> 1
  ${AndIf} $NoShortcutMode <> 1
    CreateShortcut "$DESKTOP\Lens Browser.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "--open-browser" "$INSTDIR\${MAINBINARYNAME}.exe" 0 SW_SHOWNORMAL "" "Open Lens Browser"
  ${EndIf}
!macroend

; Removes the Lens Browser shortcuts on a real uninstall (never on an update), only when they
; still point at this Lens.
!macro LENS_REMOVE_BROWSER_SHORTCUTS
  !insertmacro LENS_BROWSER_START_MENU_LNK $R1
  ; IsShortcutTarget uses $0-$3, so the path lives in $R1.
  !insertmacro IsShortcutTarget "$R1" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$R1"
  ${EndIf}
  !insertmacro IsShortcutTarget "$DESKTOP\Lens Browser.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$DESKTOP\Lens Browser.lnk"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro LENS_FIND_RUNNING
  ${If} $LensWasRunning = 0
    ; Lens's own Quit first: it fades out, puts Windows back and ends its helpers. This exe is
    ; the one this uninstaller came with, so it knows `--quit` (waits up to 12 s).
    ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      DetailPrint "Asking Lens to quit..."
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --quit'
    ${EndIf}
    ; If it is still running, Tauri's own check after this hook ends it: only this folder's
    ; lens-ui.exe, never a Lens running from elsewhere and never its process tree.
  ${EndIf}
  ${If} $OtherLensRunning = 0
  ${AndIf} $UpdateMode <> 1
    ; Another Lens (another folder) is running and owns the taskbar and the rest right now:
    ; undoing "Lens changes" here would pull them out from under it. It puts them back itself
    ; when it quits. The settings are shared, so they stay too.
    DetailPrint "Another Lens is running, so the changes Lens made to Windows stay with it."
    !insertmacro LENS_REMOVE_BROWSER_SHORTCUTS
  ${ElseIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    ${If} $UpdateMode = 1
      ${If} $LensWasRunning = 0
        ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --show-taskbar'
      ${EndIf}
    ${ElseIf} $DeleteAppDataCheckboxState = 1
      !insertmacro LENS_REMOVE_BROWSER_SHORTCUTS
      DetailPrint "Removing the changes Lens made to Windows and its data..."
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --remove-changes --delete-data'
    ${Else}
      !insertmacro LENS_REMOVE_BROWSER_SHORTCUTS
      DetailPrint "Removing the changes Lens made to Windows..."
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --remove-changes'
    ${EndIf}
  ${EndIf}
!macroend

; After the program files are gone (a real uninstall, never an update).
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    Delete "$INSTDIR\${LENS_UNINSTALL_LNK}"
    ${If} $DeleteAppDataCheckboxState = 1
    ${AndIf} $OtherLensRunning <> 0
      ; What Lens keeps outside %APPDATA%\LensUI (which `--delete-data` handled): guardian
      ; journals, the Claude chat folder, downloaded tools, a dev update tree.
      SetShellVarContext current
      RMDir /r "$LOCALAPPDATA\LensUI"
      RMDir /r "$INSTDIR\tools"
      RMDir /r "$TEMP\LensUI-apps"
      RMDir /r "$TEMP\LensUI-battery"
      Delete "$TEMP\lens-relaunch.ps1"
      Delete "$TEMP\lens-update-build.ps1"
      Delete "$TEMP\lens-update-build.out"
      DeleteRegKey HKCU "Software\LensUI"
    ${EndIf}
    RMDir "$INSTDIR"
  ${EndIf}
!macroend
