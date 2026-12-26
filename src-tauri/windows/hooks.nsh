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
;   Upgrade by hand:   running a newer setup installs over the version already there, as an
;                      in-app update does: the wizard doesn't ask about uninstalling it first.
;   Uninstall by a setup that puts another version in ("Uninstall before installing"): the same
;                      as an update. Settings and changes stay for the version that follows.
;                      docs/RELEASING.md, "Running a setup over another version".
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
;                      everything and then runs this uninstaller with /P /DELETEAPPDATA
;                      (the same as the tick in "Delete the application data").
;
;   Lens Browser:      a "Lens Browser" shortcut in the Start menu (every install and update, so
;                      existing installs get it too) and on the desktop (fresh installs only, so a
;                      shortcut the person deleted doesn't come back with every update). Both run
;                      `lens-ui.exe --open-browser`. The uninstaller removes them (only ones that
;                      point at this Lens). DESIGN.md §3.8.

!define LENS_UNINSTALL_LNK "Uninstall Lens completely.lnk"

Var LensWasRunning
Var OtherLensRunning

; Only the Lens in this folder counts ($INSTDIR\lens-ui.exe, through Restart Manager, as Tauri's
; own check does). Matching by name also found a Lens running from somewhere else (Lens Live, a
; build, another install): installing a test copy then showed the taskbar and desktop icons under
; that running Lens, and uninstalling one ended it (CAMPTOP 2026-12-12).
; This folder's lens-ui.exe also runs as the helper of the Claude app and of browsers. So when a
; Lens has its Top Bar or Dock up, the folder that one runs from decides (its window's program).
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
  ${If} $LensWasRunning = 0
    FindWindow $1 "" "Lens Top Bar"
    ${If} $1 P= 0
      FindWindow $1 "" "Lens Dock"
    ${EndIf}
    ${If} $1 P<> 0
      System::Call 'user32::GetWindowThreadProcessId(p r1, *i .r2)'
      System::Call 'kernel32::OpenProcess(i 0x1000, i 0, i r2) p .r3' ; PROCESS_QUERY_LIMITED_INFORMATION
      ${If} $3 P<> 0
        System::Call 'kernel32::QueryFullProcessImageName(p r3, i 0, t .r1, *i ${NSIS_MAX_STRLEN}) i .r2'
        System::Call 'kernel32::CloseHandle(p r3)'
        ${If} $2 <> 0
          ; The same file can be written two ways (C:\PROGRA~1): both in the short form.
          GetFullPathName /SHORT $1 $1
          GetFullPathName /SHORT $2 "$INSTDIR\${MAINBINARYNAME}.exe"
          ${If} $1 != $2
            StrCpy $LensWasRunning 1
          ${EndIf}
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ; A lens-ui.exe running that is not this folder's: another Lens owns the desktop right now.
  ${If} $LensWasRunning <> 0
    nsis_tauri_utils::FindProcessCurrentUser "${MAINBINARYNAME}.exe"
    Pop $OtherLensRunning ; 0 = running
  ${EndIf}
!macroend

; What the running Lens listens on (guardian/handback.rs, QUIT_EVENT).
!define LENS_QUIT_EVENT "Local\LensUI.Quit.v1"

; Before installing over a running Lens: its own Quit first, up to 12 s, as the uninstaller asks.
; Through its event, as an older lens-ui.exe may not know `--quit`. One that stays is ended by
; Tauri's own check after this.
!macro LENS_ASK_QUIT
  ${If} $LensWasRunning = 0
    System::Call 'kernel32::OpenEvent(i 2, i 0, t "${LENS_QUIT_EVENT}") p .R3' ; EVENT_MODIFY_STATE
    ${If} $R3 P<> 0
      DetailPrint "Asking Lens to quit..."
      System::Call 'kernel32::SetEvent(p R3)'
      System::Call 'kernel32::CloseHandle(p R3)'
      ; The event is there for as long as that Lens is. A helper from this folder may stay.
      ${For} $R3 1 24
        Sleep 500
        System::Call 'kernel32::OpenEvent(i 2, i 0, t "${LENS_QUIT_EVENT}") p .r1'
        ${If} $1 P= 0
          ${Break}
        ${EndIf}
        System::Call 'kernel32::CloseHandle(p r1)'
      ${Next}
    ${EndIf}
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

; ---- Running a setup over another version ----
;
; Tauri's wizard asks what to do with the version it finds, and its first choice runs that
; version's uninstaller. The parts below keep a person's settings and changes through that:
;   LensGuiInit       looks at what is installed and tells the programs this setup runs.
;   LensWelcomeLeave  an upgrade goes straight to the folder page: nothing to uninstall first.
;   LensCancelled     Cancel after the old version was already taken off: gives Windows back.

; Open while a setup window that puts another version in is up. `lens-ui.exe --remove-changes`
; then leaves the settings as they are (win_uninstall::SETUP_EVENT).
!define LENS_SETUP_EVENT "Local\LensUI.Setup.v1"
; Set for the uninstaller this setup may start: 1 = the wizard found its own version, so the only
; choice that runs the uninstaller is "Uninstall".
!define LENS_SAME_VERSION_ENV "LENS_SETUP_SAME_VERSION"

Var LensUpgrade ; 1 = the wizard is upgrading an older version
Var LensOldDir  ; where the other version is, "" when there is none (or it is an .msi)
Var LensMoved   ; 1 = the other version was in another folder than the one picked now

!define MUI_CUSTOMFUNCTION_GUIINIT LensGuiInit
!define MUI_CUSTOMFUNCTION_ABORT LensCancelled
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE LensWelcomeLeave ; the first page takes it: Welcome

!macro LENS_SETUP_FUNCTIONS
  Function LensGuiInit
    Call FindWixInstall ; Tauri's: $R6 = an .msi install's key, or ""
    ${If} $R6 != ""
      ReadRegStr $R0 HKLM "$R6" "DisplayVersion"
    ${Else}
      ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${EndIf}
    ${If} $R0 == ""
      Return ; nothing installed
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $R0
    Pop $R0 ; 0 = the same version, 1 = older, -1 = newer
    ${If} $R0 = 0
    ${AndIf} $R6 == ""         ; an .msi is always taken off, so a setup over it is never an uninstall
    ${AndIf} $PassiveMode <> 1 ; no wizard, no choice: a passive setup always installs
      System::Call 'kernel32::SetEnvironmentVariable(t "${LENS_SAME_VERSION_ENV}", t "1")'
      Return
    ${EndIf}
    System::Call 'kernel32::SetEnvironmentVariable(t "${LENS_SAME_VERSION_ENV}", t "")'
    System::Call 'kernel32::CreateEvent(p 0, i 1, i 0, t "${LENS_SETUP_EVENT}")' ; closes with this setup
    ${If} $R6 == "" ; an .msi has to be uninstalled first, so its wizard stays as it is
    ${AndIf} $PassiveMode <> 1
      ReadRegStr $LensOldDir SHCTX "${MANUPRODUCTKEY}" ""
      ${IfNot} ${FileExists} "$LensOldDir\${MAINBINARYNAME}.exe"
        StrCpy $LensOldDir ""
      ${EndIf}
      ${If} $R0 = 1
        StrCpy $LensUpgrade 1
        StrCpy $ReinstallPageCheck 2 ; Back still shows that page: on "Do not uninstall"
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function LensWelcomeLeave
    ${If} $LensUpgrade = 1
      ; Two pages on (NSIS: WM_NOTIFY_OUTER_NEXT), past Tauri's "Already installed" page.
      SendMessage $HWNDPARENT 0x408 2 0
      Abort
    ${EndIf}
  FunctionEnd

  Function LensCancelled
    ; The version that was here is gone and none follows, so nothing is left that could undo what
    ; it changed in Windows: this setup's own Lens does it.
    ${If} $LensOldDir != ""
    ${AndIfNot} ${FileExists} "$LensOldDir\${MAINBINARYNAME}.exe"
      StrCpy $INSTDIR $LensOldDir
      !insertmacro LENS_FIND_RUNNING
      ${If} $OtherLensRunning <> 0 ; a Lens running from another folder keeps its changes
        InitPluginsDir
        File "/oname=$PLUGINSDIR\${MAINBINARYNAME}.exe" "${MAINBINARYSRCPATH}"
        ExecWait '"$PLUGINSDIR\${MAINBINARYNAME}.exe" --remove-changes'
      ${EndIf}
      !insertmacro LENS_REMOVE_BROWSER_SHORTCUTS
      !insertmacro LENS_REMOVE_SHORTCUT "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      !insertmacro LENS_REMOVE_SHORTCUT "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$INSTDIR\${LENS_UNINSTALL_LNK}"
      RMDir "$INSTDIR"
    ${EndIf}
  FunctionEnd
!macroend

; Functions need Tauri's variables and version, which come after this file. This macro is the one
; Tauri's script inserts between those and its own functions; it keeps doing what it did. If a
; later Tauri stops inserting it, the build fails on the missing functions above.
!macroundef MUI_RESERVEFILE_LANGDLL
!macro MUI_RESERVEFILE_LANGDLL
  ReserveFile /plugin LangDLL.dll
  !insertmacro LENS_SETUP_FUNCTIONS
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro LENS_REQUIRE_WINDOWS_10
  ; The wizard is putting the new version in another folder: take the old one off, as an update,
  ; so there is one Lens and it keeps its settings.
  ${If} $LensOldDir != ""
  ${AndIf} $LensOldDir != $INSTDIR
  ${AndIf} ${FileExists} "$LensOldDir\uninstall.exe"
    DetailPrint "Removing Lens from its old folder..."
    ExecWait '"$LensOldDir\uninstall.exe" /P /UPDATE _?=$LensOldDir'
    Delete "$LensOldDir\uninstall.exe"
    Delete "$LensOldDir\${LENS_UNINSTALL_LNK}"
    RMDir "$LensOldDir"
    StrCpy $LensMoved 1
  ${EndIf}
  !insertmacro LENS_FIND_RUNNING
  !insertmacro LENS_ASK_QUIT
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

!macro NSIS_HOOK_POSTINSTALL
  ${If} $LensWasRunning = 0
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --show-taskbar'
  ${EndIf}
  ${If} $LensMoved = 1
  ${AndIf} $OtherLensRunning <> 0
    ; What Lens set up in Windows names the old folder. Undone here with the settings kept, so
    ; Lens sets it up again from the new folder when it starts. Connections the person made
    ; (the Claude app, the browser link, right-click entries, default browser) they make again
    ; in Settings (docs/RELEASING.md).
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --remove-changes'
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

; Deletes a shortcut, only when it points at this Lens.
!macro LENS_REMOVE_SHORTCUT LNK
  !insertmacro IsShortcutTarget "${LNK}" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "${LNK}"
  ${EndIf}
!macroend

; Removes the Lens Browser shortcuts on a real uninstall (never on an update).
!macro LENS_REMOVE_BROWSER_SHORTCUTS
  !insertmacro LENS_BROWSER_START_MENU_LNK $R1
  ; IsShortcutTarget uses $0-$3, so the path lives in $R1.
  !insertmacro LENS_REMOVE_SHORTCUT "$R1"
  !insertmacro LENS_REMOVE_SHORTCUT "$DESKTOP\Lens Browser.lnk"
!macroend

; Settles what this uninstall is, before anything is undone.
!macro LENS_UNINSTALL_KIND
  ; Uninstall Lens completely passes the answer to Tauri's "Delete the application data" box: with
  ; /P the page that has it is not shown.
  ${GetOptions} $CMDLINE "/DELETEAPPDATA" $R2
  ${IfNot} ${Errors}
    StrCpy $DeleteAppDataCheckboxState 1
  ${EndIf}
  ; A setup that puts another version in runs this uninstaller first, without /UPDATE. It runs it
  ; in place (`_?=<folder>`), so this program's own folder is the install folder. An uninstall
  ; from Windows Settings, the Start menu or a script always runs from a copy in %TEMP% (NSIS
  ; makes it, and takes `_?=` off $CMDLINE). Lens is back in a minute, so this is an update.
  ; Still an uninstall: the data box is ticked, the wizard's "Uninstall" for the same version, and
  ; a silent run (a setup never asks for one; tools that remove programs do).
  ReadEnvStr $R2 "${LENS_SAME_VERSION_ENV}"
  ${If} $EXEDIR == $INSTDIR
  ${AndIfNot} ${Silent}
  ${AndIf} $DeleteAppDataCheckboxState <> 1
  ${AndIf} $R2 == ""
    StrCpy $UpdateMode 1
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro LENS_UNINSTALL_KIND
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
