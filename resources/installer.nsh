!include nsDialogs.nsh
!include MUI2.nsh

!ifndef BUILD_UNINSTALLER
  Var MiloDesktopCheckbox
  Var MiloDesktopWanted
  Var MiloHadStartMenu
  ; Before the old version goes: whoever took Milo out of the Start menu does not get it back.
  !macro customInit
    StrCpy $MiloHadStartMenu 0
    ${If} ${FileExists} "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
      StrCpy $MiloHadStartMenu 1
    ${EndIf}
  !macroend
  !macro customPageAfterChangeDir
    Page custom MiloShortcutPage MiloShortcutPageLeave
  !macroend

  Function MiloShortcutPage
    !insertmacro MUI_HEADER_TEXT "Make Milo your own" "A small home for your development ideas."
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateLabel} 0 2u 100% 28u "Milo is installed for your Windows account. Your local projects remain untouched."
    Pop $0
    ${NSD_CreateCheckbox} 0 42u 100% 14u "Create a desktop shortcut"
    Pop $MiloDesktopCheckbox
    ; Ticked at first; going back to this page keeps the choice.
    ${If} $MiloDesktopWanted != ${BST_UNCHECKED}
      ${NSD_Check} $MiloDesktopCheckbox
    ${EndIf}
    nsDialogs::Show
  FunctionEnd
  Function MiloShortcutPageLeave
    ${NSD_GetState} $MiloDesktopCheckbox $MiloDesktopWanted
  FunctionEnd

  !macro customInstall
    ; An update took the entry away once. It was there, so it is there again.
    ${If} $MiloHadStartMenu == 1
    ${AndIfNot} ${FileExists} "$newStartMenuLink"
      CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
      ClearErrors
      WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
    ${EndIf}
    ${If} $MiloDesktopWanted == ${BST_CHECKED}
      CreateShortCut "$DESKTOP\Milo.lnk" "$appExe" "" "$appExe" 0
      WinShell::SetLnkAUMI "$DESKTOP\Milo.lnk" "${APP_ID}"
      WriteRegDWORD HKCU "Software\dev.milo.desktop\Installer" "CreatedDesktopShortcut" 1
    ${ElseIfNot} ${Silent}
      ; Unticked: the shortcut that an earlier version made goes. An update from inside Milo is silent and leaves it.
      ReadRegDWORD $0 HKCU "Software\dev.milo.desktop\Installer" "CreatedDesktopShortcut"
      ${If} $0 == 1
        Delete "$DESKTOP\Milo.lnk"
        DeleteRegKey HKCU "Software\dev.milo.desktop\Installer"
      ${EndIf}
    ${EndIf}
  !macroend
!endif

!macro customUnInstall
  ; Only remove the product shortcut, never linked directories or Milo user data.
  ; A newer version that replaces this one keeps it.
  ${IfNot} ${isUpdated}
    ; Written by Milo when the user lets it start with Windows.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Milo"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Milo"
    ReadRegDWORD $0 HKCU "Software\dev.milo.desktop\Installer" "CreatedDesktopShortcut"
    ${If} $0 == 1
      Delete "$DESKTOP\Milo.lnk"
      DeleteRegValue HKCU "Software\dev.milo.desktop\Installer" "CreatedDesktopShortcut"
      DeleteRegKey /ifempty HKCU "Software\dev.milo.desktop\Installer"
    ${EndIf}
  ${EndIf}
!macroend
