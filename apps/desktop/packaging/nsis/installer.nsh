; OLYQA's optional EXE surface. Payload, shortcuts, registry, uninstall and silent
; updates remain electron-builder's NSIS implementation.
!include nsDialogs.nsh
!include WinMessages.nsh
!include LogicLib.nsh

!ifndef BUILD_UNINSTALLER
!define MUI_CUSTOMFUNCTION_GUIINIT AroGuiInit
!define MUI_PAGE_CUSTOMFUNCTION_SHOW AroProgressShow
!define MUI_INSTFILESPAGE_FINISHHEADER_TEXT ""
!define MUI_INSTFILESPAGE_FINISHHEADER_SUBTEXT ""
!define ARO_WIZARD_CHROME 0x00C50000 ; WS_CAPTION | WS_MAXIMIZEBOX | WS_THICKFRAME
!define ARO_PROGRESS_CHROME 0x00C20000 ; WS_CAPTION | WS_MINIMIZEBOX

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customInstall
  ${IfNot} ${Silent}
  ${AndIf} $AroMode != ""
    FileOpen $0 "$INSTDIR\resources\installer-appearance" w
    ${IfNot} ${Errors}
      FileWrite $0 "$AroMode"
      FileClose $0
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend
!endif

!macro AroColors control lightInk lightBg darkInk darkBg
  ${If} $AroDark == 1
    SetCtlColors ${control} ${darkInk} ${darkBg}
  ${Else}
    SetCtlColors ${control} ${lightInk} ${lightBg}
  ${EndIf}
!macroend

!macro AroModeButton x label mode
  ${NSD_CreateButton} ${x} 11 57 28 "${label}"
  Pop $0
  ${NSD_OnNotify} $0 AroDrawButton
  nsDialogs::SetUserData $0 "${mode}"
  ${NSD_OnClick} $0 AroChooseMode
!macroend

; Choose a path after electron-builder resolves the per-user installation mode.
!macro customPageAfterChangeDir
  Page custom AroWelcome AroWelcomeLeave

  Var AroPage
  Var AroPath
  Var AroBrowse
  Var AroDisclosure
  Var AroLaunch
  Var AroFont
  Var AroButtonFont
  Var AroProgress
  Var AroBrandBitmap
  Var AroBrandLight
  Var AroBrandDark
  Var AroBrandControl
  Var AroMode
  Var AroDark
  Var AroBackground
  Var AroInk
  Var AroAccent
  Var AroAccentHover
  Var AroOnAccent
  Var AroTrack

  Function AroGuiInit
    StrCpy $AroMode "system"
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i 0, i 0, i 600, i 480, i 6)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 33, *i 2, i 4)'
    CreateFont $AroFont "Segoe UI" 11
    CreateFont $AroButtonFont "Segoe UI" 12
    InitPluginsDir
    File /oname=$PLUGINSDIR\aro-brand.bmp "${PROJECT_DIR}\packaging\nsis\brand.bmp"
    System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\aro-brand.bmp", i 0, i 0, i 0, i 16) p .r0'
    StrCpy $AroBrandLight $0
    File /oname=$PLUGINSDIR\aro-brand-dark.bmp "${PROJECT_DIR}\packaging\nsis\brand-dark.bmp"
    System::Call 'user32::LoadImageW(p 0, w "$PLUGINSDIR\aro-brand-dark.bmp", i 0, i 0, i 0, i 16) p .r0'
    StrCpy $AroBrandDark $0
    Call AroResolveAppearance
  FunctionEnd

  Function AroResolveAppearance
    StrCpy $AroDark 0
    ${If} $AroMode == "dark"
      StrCpy $AroDark 1
    ${ElseIf} $AroMode == "system"
      ReadRegDWORD $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Themes\Personalize" "AppsUseLightTheme"
      ${If} $0 == 0
        StrCpy $AroDark 1
      ${EndIf}
      ClearErrors
    ${EndIf}

    ; COLORREF is BGR. SetCtlColors takes RGB literals.
    ${If} $AroDark == 1
      ; OLYQA brand kit, dark: Charcoal #18181B, White, Electric Mint #4ADE80.
      StrCpy $AroBackground 0x1B1818
      StrCpy $AroInk 0xFFFFFF
      StrCpy $AroAccent 0x80DE4A
      StrCpy $AroAccentHover 0xACEF86
      StrCpy $AroOnAccent 0x141212
      StrCpy $AroTrack 0x2A2727
      StrCpy $AroBrandBitmap $AroBrandDark
    ${Else}
      ; OLYQA brand kit, light: White, Deep Charcoal #121214, green #15803D
      ; (the kit's Signal Green, one step darker so white button text passes contrast).
      StrCpy $AroBackground 0xFFFFFF
      StrCpy $AroInk 0x141212
      StrCpy $AroAccent 0x3D8015
      StrCpy $AroAccentHover 0x346516
      StrCpy $AroOnAccent 0xFFFFFF
      StrCpy $AroTrack 0xF0E8E2
      StrCpy $AroBrandBitmap $AroBrandLight
    ${EndIf}
  FunctionEnd

  Function AroPaintAppearance
    !insertmacro AroColors $HWNDPARENT 121214 FFFFFF FFFFFF 18181B
    !insertmacro AroColors $AroPage 121214 FFFFFF FFFFFF 18181B
    ${If} $AroPath != 0
      !insertmacro AroColors $AroPath 121214 F4F4F5 FFFFFF 27272A
    ${EndIf}
    ${If} $AroLaunch != 0
      !insertmacro AroColors $AroLaunch 121214 FFFFFF FFFFFF 18181B
    ${EndIf}
    SendMessage $AroBrandControl ${STM_SETIMAGE} ${IMAGE_BITMAP} $AroBrandBitmap
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i $AroDark, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i $AroBackground, i 4)'
    System::Call 'user32::RedrawWindow(p $HWNDPARENT, p 0, p 0, i 0x185)'
  FunctionEnd

  Function AroRefreshSystemMode
    ${If} $AroMode == "system"
      StrCpy $R0 $AroDark
      Call AroResolveAppearance
      ${If} $R0 != $AroDark
        Call AroPaintAppearance
      ${EndIf}
    ${EndIf}
  FunctionEnd

  Function AroChooseMode
    Pop $0
    nsDialogs::GetUserData $0
    Pop $AroMode
    Call AroResolveAppearance
    Call AroPaintAppearance
  FunctionEnd

  Function AroHideChrome
    ; The page owns the whole client surface, without wizard rails.
    GetDlgItem $0 $HWNDPARENT 1
    ShowWindow $0 0
    GetDlgItem $0 $HWNDPARENT 2
    ShowWindow $0 0
    GetDlgItem $0 $HWNDPARENT 3
    ShowWindow $0 0
    GetDlgItem $0 $HWNDPARENT 1035
    ShowWindow $0 0
    GetDlgItem $0 $HWNDPARENT 1028
    ShowWindow $0 0
    GetDlgItem $0 $HWNDPARENT 1256
    ShowWindow $0 0
  FunctionEnd

  Function AroBrand
    ; Remove caption chrome on the custom pages. Keep the system menu style
    ; for minimize/taskbar behavior and provide the visible controls below.
    ${NSD_RemoveStyle} $HWNDPARENT ${ARO_WIZARD_CHROME}
    ${NSD_RemoveExStyle} $HWNDPARENT 1 ; WS_EX_DLGMODALFRAME
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i 0, i 0, i 600, i 480, i 38)'
    System::Call 'user32::SetWindowPos(p $AroPage, p 0, i 0, i 0, i 600, i 480, i 4)'
    ${NSD_CreateBitmap} 156 100 288 160 "OLYQA"
    Pop $AroBrandControl
    ${NSD_CreateButton} 502 3 44 44 "Minimize"
    Pop $0
    ${NSD_OnNotify} $0 AroDrawButton
    nsDialogs::SetUserData $0 "minimize"
    ${NSD_OnClick} $0 AroMinimize
    ${NSD_CreateButton} 546 3 44 44 "Close"
    Pop $0
    ${NSD_OnNotify} $0 AroDrawButton
    nsDialogs::SetUserData $0 "close"
    ${NSD_OnClick} $0 AroClose
  FunctionEnd

  Function AroWelcome
    Call AroHideChrome
    nsDialogs::Create 1018
    Pop $AroPage
    Call AroBrand
    StrCpy $AroLaunch 0
    !insertmacro AroModeButton 14 "System" "system"
    !insertmacro AroModeButton 73 "Light" "light"
    !insertmacro AroModeButton 132 "Dark" "dark"
    ${NSD_CreateButton} 210 282 180 34 "Choose location"
    Pop $AroDisclosure
    ${NSD_OnNotify} $AroDisclosure AroDrawButton
    ${NSD_OnClick} $AroDisclosure AroShowLocation
    ${NSD_CreateText} 82 282 350 34 "$INSTDIR"
    Pop $AroPath
    ShowWindow $AroPath 0
    ${NSD_CreateButton} 440 282 78 34 "Browse"
    Pop $AroBrowse
    ShowWindow $AroBrowse 0
    ${NSD_OnNotify} $AroBrowse AroDrawButton
    ${NSD_OnClick} $AroBrowse AroBrowseLocation
    ${NSD_CreateButton} 214 331 172 44 "Install now"
    Pop $0
    ${NSD_OnNotify} $0 AroDrawButton
    nsDialogs::SetUserData $0 primary
    ${NSD_OnClick} $0 AroNext
    Call AroPaintAppearance
    ${NSD_CreateTimer} AroRefreshSystemMode 750
    nsDialogs::Show
  FunctionEnd

  Function AroShowLocation
    Pop $0
    ShowWindow $AroDisclosure 0
    ShowWindow $AroPath 5
    ShowWindow $AroBrowse 5
    SendMessage $AroPath ${WM_SETFONT} $AroFont 1
    SendMessage $AroBrowse ${WM_SETFONT} $AroFont 1
    ${NSD_SetFocus} $AroPath
  FunctionEnd

  Function AroBrowseLocation
    Pop $0
    ${NSD_GetText} $AroPath $0
    nsDialogs::SelectFolderDialog "Choose OLYQA install location" "$0"
    Pop $0
    ${If} $0 != "error"
      ${GetFileName} "$0" $1
      ${If} $1 != "${APP_FILENAME}"
        StrCpy $0 "$0\${APP_FILENAME}"
      ${EndIf}
      ${NSD_SetText} $AroPath $0
    ${EndIf}
  FunctionEnd

  Function AroWelcomeLeave
    ${NSD_GetText} $AroPath $0
    StrCpy $1 $0 4
    ${If} $0 == ""
    ${OrIf} $1 == "\\?\"
    ${OrIf} $1 == "\\.\"
      Goto unsafe
    ${EndIf}
    System::Call 'shlwapi::PathIsRelativeW(w r0) i.r1'
    ${If} $1 != 0
      Goto unsafe
    ${EndIf}
    ClearErrors
    GetFullPathName $0 "$0"
    System::Call 'shlwapi::PathIsRootW(w r0) i.r1'
    ${If} $0 == ""
    ${OrIf} $1 != 0
    ${OrIf} ${Errors}
      Goto unsafe
    ${EndIf}
    ReadRegStr $1 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $0 != $1
      ; The standard uninstaller owns and removes the entire install folder.
      ; Permit only a new or empty folder, or the registered OLYQA install.
      System::Call 'kernel32::GetFileAttributesW(w r0) i.r1'
      ${If} $1 != -1
        IntOp $1 $1 & 0x410
        ${If} $1 != 0x10
          Goto unsafe
        ${EndIf}
        ClearErrors
        FindFirst $1 $2 "$0\*"
        IfErrors unsafe
        ${DoWhile} $2 != ""
          ${If} $2 != "."
          ${AndIf} $2 != ".."
            FindClose $1
            Goto unsafe
          ${EndIf}
          FindNext $1 $2
        ${Loop}
        FindClose $1
      ${EndIf}
    ${EndIf}
    StrCpy $INSTDIR $0
    ${NSD_KillTimer} AroRefreshSystemMode
    Return
    unsafe:
      MessageBox MB_OK|MB_ICONEXCLAMATION "Choose a new or empty folder for OLYQA."
      Abort
  FunctionEnd

  Function AroNext
    Pop $0
    SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
  FunctionEnd

  Function AroMinimize
    Pop $0
    SendMessage $HWNDPARENT ${WM_SYSCOMMAND} 0xF020 0
  FunctionEnd

  Function AroClose
    Pop $0
    SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
  FunctionEnd

  Function AroDrawButton
    ; Common Controls custom drawing keeps the standard button's keyboard,
    ; focus, click and accessibility behavior.
    Pop $0 ; HWND
    Pop $1 ; notification
    Pop $2 ; NMCUSTOMDRAW (32-bit NSIS)
    ${If} $1 != -12 ; NM_CUSTOMDRAW
      Return
    ${EndIf}
    System::Call '*$2(p, p, i, i.r1, p.r3, i, i, i.r4, i.r5, p, i.r6)'
    ${If} $1 != 1 ; CDDS_PREPAINT
      Return
    ${EndIf}
    nsDialogs::GetUserData $0
    Pop $7
    ${NSD_GetText} $0 $8
    ${If} $8 == "Minimize"
      StrCpy $8 "−"
    ${ElseIf} $8 == "Close"
      StrCpy $8 "×"
    ${EndIf}
    StrCpy $R0 $AroBackground
    StrCpy $9 $AroInk
    ${If} $8 == "×"
      IntOp $R1 $6 & 0x01 ; CDIS_SELECTED (clicked / pressed)
      IntOp $R2 $6 & 0x40 ; CDIS_HOT (hover)
      ${If} $R1 != 0
        StrCpy $R0 0x1A27B3 ; Dark red BGR (#B3271A)
        StrCpy $9 0xFFFFFF  ; White text
      ${ElseIf} $R2 != 0
        StrCpy $R0 0x1C2BC4 ; Red BGR (#C42B1C)
        StrCpy $9 0xFFFFFF  ; White text
      ${EndIf}
    ${ElseIf} $8 == "−"
      IntOp $R1 $6 & 0x01 ; CDIS_SELECTED
      IntOp $R2 $6 & 0x40 ; CDIS_HOT
      ${If} $R1 != 0
        ${If} $AroDark == 1
          StrCpy $R0 0x463F3F ; Pressed dark tint (#3F3F46)
        ${Else}
          StrCpy $R0 0xE7E4E4 ; Pressed light tint (#E4E4E7)
        ${EndIf}
      ${ElseIf} $R2 != 0
        ${If} $AroDark == 1
          StrCpy $R0 0x2A2727 ; Hover dark tint (#27272A)
        ${Else}
          StrCpy $R0 0xF5F4F4 ; Hover light tint (#F4F4F5)
        ${EndIf}
      ${EndIf}
    ${EndIf}
    System::Call '*(i 0, i 0, i r4, i r5) p.r2'
    System::Call 'gdi32::CreateSolidBrush(i $R0) p.r1'
    System::Call 'user32::FillRect(p r3, p r2, p r1)'
    System::Call 'gdi32::DeleteObject(p r1)'
    ${If} $7 == "primary"
    ${OrIf} $7 == $AroMode
      StrCpy $9 $AroAccent
      IntOp $7 $6 & 0x41 ; selected or hot
      ${If} $7 != 0
        StrCpy $9 $AroAccentHover
      ${EndIf}
      System::Call 'gdi32::CreateSolidBrush(i r9) p.r7'
      System::Call 'gdi32::SelectObject(p r3, p r7) p.r1'
      System::Call 'gdi32::GetStockObject(i 8) p.r9'
      System::Call 'gdi32::SelectObject(p r3, p r9) p.r9'
      System::Call 'gdi32::RoundRect(p r3, i 0, i 0, i r4, i r5, i 16, i 16)'
      System::Call 'gdi32::SelectObject(p r3, p r9)'
      System::Call 'gdi32::SelectObject(p r3, p r1)'
      System::Call 'gdi32::DeleteObject(p r7)'
      StrCpy $9 $AroOnAccent
      ${If} $8 == "Install now"
      ${OrIf} $8 == "Finish"
        StrCpy $7 $AroButtonFont
      ${Else}
        StrCpy $7 $AroFont
      ${EndIf}
    ${ElseIf} $7 == "system"
    ${OrIf} $7 == "light"
    ${OrIf} $7 == "dark"
      IntOp $R1 $6 & 0x41 ; selected or hot
      ${If} $R1 != 0
        ${If} $AroDark == 1
          System::Call 'gdi32::CreateSolidBrush(i 0x2A2727) p.r7'
        ${Else}
          System::Call 'gdi32::CreateSolidBrush(i 0xF5F4F4) p.r7'
        ${EndIf}
        System::Call 'gdi32::SelectObject(p r3, p r7) p.r1'
        System::Call 'gdi32::GetStockObject(i 8) p.r9'
        System::Call 'gdi32::SelectObject(p r3, p r9) p.r9'
        System::Call 'gdi32::RoundRect(p r3, i 0, i 0, i r4, i r5, i 16, i 16)'
        System::Call 'gdi32::SelectObject(p r3, p r9)'
        System::Call 'gdi32::SelectObject(p r3, p r1)'
        System::Call 'gdi32::DeleteObject(p r7)'
      ${EndIf}
      StrCpy $7 $AroFont
    ${Else}
      ${If} $8 == "×"
      ${OrIf} $8 == "−"
        StrCpy $7 $AroButtonFont
      ${Else}
        StrCpy $7 $AroFont
      ${EndIf}
    ${EndIf}
    System::Call 'gdi32::SelectObject(p r3, p r7) p.r1'
    System::Call 'gdi32::SetTextColor(p r3, i r9)'
    System::Call 'gdi32::SetBkMode(p r3, i 1)'
    System::Call 'user32::DrawTextW(p r3, w r8, i -1, p r2, i 0x25)'
    System::Call 'gdi32::SelectObject(p r3, p r1)'
    IntOp $6 $6 & 0x10 ; CDIS_FOCUS
    SendMessage $0 0x129 0 0 $7 ; WM_QUERYUISTATE
    IntOp $7 $7 & 1 ; UISF_HIDEFOCUS
    ${If} $6 != 0
    ${AndIf} $7 == 0
      System::Call 'user32::InflateRect(p r2, i -3, i -3)'
      System::Call 'user32::DrawFocusRect(p r3, p r2)'
    ${EndIf}
    System::Free $2
    ${NSD_Return} 4 ; CDRF_SKIPDEFAULT
  FunctionEnd

  Function AroProgressShow
    Call AroHideChrome
    ; InstFiles is engine-owned. Keep minimize and close in the native caption.
    ${NSD_AddStyle} $HWNDPARENT ${ARO_PROGRESS_CHROME}
    ${NSD_AddExStyle} $HWNDPARENT 1 ; WS_EX_DLGMODALFRAME hides the caption icon
    ${NSD_SetText} $HWNDPARENT ""
    SendMessage $HWNDPARENT 0x0080 0 0 ; WM_SETICON, ICON_SMALL
    SendMessage $HWNDPARENT 0x0080 1 0 ; WM_SETICON, ICON_BIG
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i 0, i 0, i 600, i 480, i 38)'
    FindWindow $AroPage "#32770" "" $HWNDPARENT
    ; Retain the actual NSIS progress control: both embedding and extraction
    ; update this control. No elapsed-time estimate or simulated percentage.
    GetDlgItem $AroProgress $AroPage 1004
    GetDlgItem $0 $AroPage 1006
    ShowWindow $0 0
    GetDlgItem $0 $AroPage 1027
    ShowWindow $0 0
    GetDlgItem $0 $AroPage 1016
    ShowWindow $0 0
    ; Size the engine page to the caption's actual client area, then give
    ; the brand and the progress group the same horizontal midpoint.
    System::Call '*(i, i, i, i) p.r0'
    System::Call 'user32::GetClientRect(p $HWNDPARENT, p r0)'
    System::Call '*$0(i, i, i.r1, i.r2)'
    System::Free $0
    System::Call 'user32::SetWindowPos(p $AroPage, p 0, i 0, i 0, i r1, i r2, i 4)'
    IntOp $1 $1 / 2
    IntOp $3 $1 - 144
    IntOp $1 $1 - 192
    System::Call 'user32::SetWindowPos(p $AroProgress, p 0, i r1, i 300, i 384, i 10, i 4)'
    System::Call 'uxtheme::SetWindowTheme(p $AroProgress, w "", w "")'
    Call AroResolveAppearance
    SendMessage $AroProgress 1033 0 $AroAccent
    SendMessage $AroProgress 8193 0 $AroTrack
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x5000000E, i r3, i 66, i 288, i 160, p $AroPage, p 0, p 0, p 0) p .r0'
    StrCpy $AroBrandControl $0
    System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "Installing OLYQA", i 0x50000001, i r1, i 269, i 384, i 24, p $AroPage, p 0, p 0, p 0) p .r0'
    SendMessage $0 ${WM_SETFONT} $AroFont 1
    !insertmacro AroColors $0 52525B FFFFFF A1A1AA 18181B
    StrCpy $AroPath 0
    Call AroPaintAppearance
  FunctionEnd
!macroend

!macro customFinishPage
  Page custom AroFinish AroFinishLeave
  Function AroFinish
    Call AroHideChrome
    nsDialogs::Create 1018
    Pop $AroPage
    Call AroBrand
    ${NSD_CreateCheckbox} 245 282 110 34 "Launch now"
    Pop $AroLaunch
    SendMessage $AroLaunch ${WM_SETFONT} $AroFont 1
    ${NSD_Check} $AroLaunch
    ${NSD_CreateButton} 214 331 172 44 "Finish"
    Pop $0
    ${NSD_OnNotify} $0 AroDrawButton
    nsDialogs::SetUserData $0 primary
    ${NSD_OnClick} $0 AroNext
    Call AroResolveAppearance
    Call AroPaintAppearance
    ${NSD_CreateTimer} AroRefreshSystemMode 750
    nsDialogs::Show
  FunctionEnd
  Function AroFinishLeave
    ${NSD_KillTimer} AroRefreshSystemMode
    ${NSD_GetState} $AroLaunch $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $1 ""
      ${If} ${isUpdated}
        StrCpy $1 "--updated"
      ${EndIf}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    ${EndIf}
  FunctionEnd
!macroend
