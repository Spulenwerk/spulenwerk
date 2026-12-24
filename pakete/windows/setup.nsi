; Setup für Windows. Aufruf über scripts/paket.mjs, das VERSION, QUELLE und ZIEL setzt.
Unicode true
!include MUI2.nsh
Name "Spulenwerk"
OutFile "${ZIEL}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Spulenwerk"
InstallDirRegKey HKCU "Software\Spulenwerk" "Ordner"
SetCompressor /SOLID lzma
ManifestDPIAware true
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Spulenwerk"
VIAddVersionKey "FileDescription" "Spulenwerk Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "AGPL-3.0-or-later"

!define DEINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Spulenwerk"
!define MUI_ICON "spulenwerk.ico"
!define MUI_UNICON "spulenwerk.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Spulenwerk.exe"
!define MUI_COMPONENTSPAGE_NODESC
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"

LangString AUTO ${LANG_ENGLISH} "Start with Windows (needed to record prints)"
LangString AUTO ${LANG_GERMAN} "Mit Windows starten (nötig, damit jeder Druck erfasst wird)"
LangString TISCH ${LANG_ENGLISH} "Desktop shortcut"
LangString TISCH ${LANG_GERMAN} "Verknüpfung auf dem Desktop"
LangString DATENWEG ${LANG_ENGLISH} "Also delete your spools, prints and settings? This cannot be undone."
LangString DATENWEG ${LANG_GERMAN} "Auch deine Spulen, Drucke und Einstellungen löschen? Das lässt sich nicht rückgängig machen."

Section "Spulenwerk"
	SectionIn RO
	SetOutPath "$INSTDIR"
	IfFileExists "$INSTDIR\Spulenwerk.exe" 0 +2
		ExecWait '"$INSTDIR\Spulenwerk.exe" --beenden'
	RMDir /r "$INSTDIR\app"
	File "${QUELLE}\Spulenwerk.exe"
	File "${QUELLE}\node.exe"
	File "${QUELLE}\LICENSE.txt"
	File /r "${QUELLE}\app"
	WriteUninstaller "$INSTDIR\Uninstall.exe"
	CreateShortcut "$SMPROGRAMS\Spulenwerk.lnk" "$INSTDIR\Spulenwerk.exe"
	WriteRegStr HKCU "Software\Spulenwerk" "Ordner" "$INSTDIR"
	WriteRegStr HKCU "${DEINST}" "DisplayName" "Spulenwerk"
	WriteRegStr HKCU "${DEINST}" "DisplayVersion" "${VERSION}"
	WriteRegStr HKCU "${DEINST}" "DisplayIcon" "$INSTDIR\Spulenwerk.exe"
	WriteRegStr HKCU "${DEINST}" "InstallLocation" "$INSTDIR"
	WriteRegStr HKCU "${DEINST}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
	WriteRegStr HKCU "${DEINST}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
	WriteRegDWORD HKCU "${DEINST}" "NoModify" 1
	WriteRegDWORD HKCU "${DEINST}" "NoRepair" 1
SectionEnd
Section "$(AUTO)"
	WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Spulenwerk" '"$INSTDIR\Spulenwerk.exe" --still'
SectionEnd
Section /o "$(TISCH)"
	CreateShortcut "$DESKTOP\Spulenwerk.lnk" "$INSTDIR\Spulenwerk.exe"
SectionEnd

Section "Uninstall"
	ExecWait '"$INSTDIR\Spulenwerk.exe" --beenden'
	RMDir /r "$INSTDIR\app"
	Delete "$INSTDIR\Spulenwerk.exe"
	Delete "$INSTDIR\node.exe"
	Delete "$INSTDIR\LICENSE.txt"
	Delete "$INSTDIR\Uninstall.exe"
	RMDir "$INSTDIR"
	Delete "$SMPROGRAMS\Spulenwerk.lnk"
	Delete "$DESKTOP\Spulenwerk.lnk"
	DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Spulenwerk"
	DeleteRegKey HKCU "${DEINST}"
	DeleteRegKey HKCU "Software\Spulenwerk"
	MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(DATENWEG)" /SD IDNO IDNO fertig
		RMDir /r "$LOCALAPPDATA\Spulenwerk"
	fertig:
SectionEnd
