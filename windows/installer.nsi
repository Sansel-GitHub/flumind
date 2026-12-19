Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "Flumind"
OutFile "..\dist\Flumind-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Flumind"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "..\build\Flumind.ico"
UninstallIcon "..\build\Flumind.ico"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Flumind"
VIAddVersionKey "FileDescription" "Flumind Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Flumind contributors"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Flumind"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Flumind.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Flumind requires 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  File /r "..\build\win-app\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Flumind.lnk" "$INSTDIR\Flumind.exe"
  CreateShortcut "$DESKTOP\Flumind.lnk" "$INSTDIR\Flumind.exe"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "Flumind"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\Flumind.exe"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Flumind.lnk"
  Delete "$DESKTOP\Flumind.lnk"
  DeleteRegKey HKCU "${REGKEY}"
  !include "..\build\win-uninstall.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
