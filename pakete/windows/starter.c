/* Spulenwerk.exe: startet den Server unsichtbar, sitzt im Infobereich, öffnet den Browser.
 * Aufrufe: ohne alles = starten und Browser öffnen, --still = ohne Browser (Autostart), --beenden = laufendes Programm schließen. */
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <winhttp.h>
#include <stdio.h>
#include <wchar.h>

#define KLASSE L"SpulenwerkStarter"
#define WM_SYMBOL (WM_APP + 1)
#define WM_MELDUNG (WM_APP + 2) /* lParam: wchar_t* "Titel\tText", gehört dem Empfänger */
#define WM_ENDE (WM_APP + 3)    /* wParam: Exitcode des Servers, lParam: laufende Nummer */
#define WM_BEREIT (WM_APP + 4)
#define RUN_KEY L"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
enum { M_AUF = 1, M_AUTO, M_ORDNER, M_PASSWORT, M_ENDE };

static wchar_t programm[MAX_PATH], daten[MAX_PATH], exe[MAX_PATH], node[MAX_PATH], server[MAX_PATH], protokoll[MAX_PATH];
static int port = 5180, deutsch, still, schluss, neustarts;
static HWND fenster;
static HANDLE prozess, eingabe, job;
static LONG nummer;
static ULONGLONG gestartet;
static UINT leiste_neu;
#define T(de, en) (deutsch ? L##de : L##en)

static void pfade(void) {
	PWSTR p;
	GetModuleFileNameW(NULL, exe, MAX_PATH);
	wcscpy(programm, exe); *wcsrchr(programm, L'\\') = 0;
	if (SHGetKnownFolderPath(&FOLDERID_LocalAppData, 0, NULL, &p) == S_OK) { swprintf(daten, MAX_PATH, L"%ls\\Spulenwerk", p); CoTaskMemFree(p); }
	/* Eigener Datenordner, zum Beispiel für Tests. */
	GetEnvironmentVariableW(L"SPULENWERK_DATEN", daten, MAX_PATH);
	SHCreateDirectoryExW(NULL, daten, NULL);
	swprintf(node, MAX_PATH, L"%ls\\node.exe", programm);
	swprintf(server, MAX_PATH, L"%ls\\app\\server.mjs", programm);
	swprintf(protokoll, MAX_PATH, L"%ls\\spulenwerk.log", daten);
	wchar_t ini[MAX_PATH];
	swprintf(ini, MAX_PATH, L"%ls\\spulenwerk.ini", daten);
	port = GetPrivateProfileIntW(L"Spulenwerk", L"Port", 5180, ini);
}
static void browser(void) {
	wchar_t u[64];
	swprintf(u, 64, L"http://localhost:%d", port);
	ShellExecuteW(NULL, L"open", u, NULL, NULL, SW_SHOWNORMAL);
}

/* ---------- Symbol im Infobereich ---------- */
static void symbol(DWORD was, const wchar_t *titel, const wchar_t *text) {
	NOTIFYICONDATAW n = { .cbSize = sizeof n, .hWnd = fenster, .uID = 1, .uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP, .uCallbackMessage = WM_SYMBOL };
	n.hIcon = LoadIconW(GetModuleHandleW(NULL), MAKEINTRESOURCEW(1));
	wcscpy(n.szTip, L"Spulenwerk");
	if (titel) { n.uFlags |= NIF_INFO; n.dwInfoFlags = NIIF_INFO; wcsncpy(n.szInfoTitle, titel, 63); wcsncpy(n.szInfo, text && *text ? text : L" ", 255); }
	Shell_NotifyIconW(was, &n);
}

/* ---------- Server ---------- */
static DWORD WINAPI mitlesen(void *h) {
	char buf[4096], zeile[4096]; DWORD n, z = 0, w;
	HANDLE log = CreateFileW(protokoll, FILE_APPEND_DATA, FILE_SHARE_READ, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
	while (ReadFile(h, buf, sizeof buf, &n, NULL) && n) for (DWORD i = 0; i < n; i++) {
		if (buf[i] == '\r') continue;
		if (buf[i] != '\n') { if (z < sizeof zeile - 1) zeile[z++] = buf[i]; continue; }
		zeile[z] = 0;
		if (!strncmp(zeile, "@MELDUNG\t", 9)) {
			int l = MultiByteToWideChar(CP_UTF8, 0, zeile + 9, -1, NULL, 0);
			wchar_t *s = malloc(l * sizeof *s);
			if (s) { MultiByteToWideChar(CP_UTF8, 0, zeile + 9, -1, s, l); PostMessageW(fenster, WM_MELDUNG, 0, (LPARAM)s); }
		} else if (log != INVALID_HANDLE_VALUE) {
			SYSTEMTIME t; char kopf[32]; GetLocalTime(&t);
			int l = snprintf(kopf, sizeof kopf, "%04d-%02d-%02d %02d:%02d:%02d  ", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
			WriteFile(log, kopf, l, &w, NULL); WriteFile(log, zeile, z, &w, NULL); WriteFile(log, "\r\n", 2, &w, NULL);
		}
		z = 0;
	}
	if (log != INVALID_HANDLE_VALUE) CloseHandle(log);
	CloseHandle(h);
	return 0;
}
static DWORD WINAPI warten(void *h) {
	LONG nr = nummer; DWORD code = 1;
	WaitForSingleObject(h, INFINITE); GetExitCodeProcess(h, &code);
	PostMessageW(fenster, WM_ENDE, code, nr);
	return 0;
}
static int gesund(void) {
	int ok = 0; char b[32] = ""; DWORD n = 0;
	HINTERNET s = WinHttpOpen(L"Spulenwerk", WINHTTP_ACCESS_TYPE_NO_PROXY, NULL, NULL, 0);
	WinHttpSetTimeouts(s, 2000, 2000, 2000, 2000);
	HINTERNET c = WinHttpConnect(s, L"127.0.0.1", (INTERNET_PORT)port, 0), r = c ? WinHttpOpenRequest(c, L"GET", L"/gesund", NULL, NULL, NULL, 0) : NULL;
	if (r && WinHttpSendRequest(r, NULL, 0, NULL, 0, 0, 0) && WinHttpReceiveResponse(r, NULL) && WinHttpReadData(r, b, sizeof b - 1, &n)) ok = !strncmp(b, "spulenwerk ok", 13);
	if (r) WinHttpCloseHandle(r);
	if (c) WinHttpCloseHandle(c);
	WinHttpCloseHandle(s);
	return ok;
}
static DWORD WINAPI anklopfen(void *x) {
	(void)x;
	for (int i = 0; i < 120 && !schluss; i++) { if (gesund()) { PostMessageW(fenster, WM_BEREIT, 0, 0); return 0; } Sleep(500); }
	return 0;
}
static int starten(void) {
	SECURITY_ATTRIBUTES sa = { sizeof sa, NULL, TRUE };
	HANDLE rein_l, rein_s, raus_l, raus_s;
	WIN32_FILE_ATTRIBUTE_DATA a;
	if (GetFileAttributesExW(protokoll, GetFileExInfoStandard, &a) && a.nFileSizeLow > 1000000) {
		wchar_t alt[MAX_PATH + 4]; swprintf(alt, MAX_PATH + 4, L"%ls.alt", protokoll); MoveFileExW(protokoll, alt, MOVEFILE_REPLACE_EXISTING);
	}
	if (!CreatePipe(&rein_l, &rein_s, &sa, 0) || !CreatePipe(&raus_l, &raus_s, &sa, 0)) return 0;
	SetHandleInformation(rein_s, HANDLE_FLAG_INHERIT, 0); SetHandleInformation(raus_l, HANDLE_FLAG_INHERIT, 0);
	wchar_t p[16], zeile[2 * MAX_PATH + 16];
	swprintf(p, 16, L"%d", port);
	SetEnvironmentVariableW(L"PORT", p); SetEnvironmentVariableW(L"SPULENWERK_DATEN", daten); SetEnvironmentVariableW(L"SPULENWERK_TRAY", L"1");
	swprintf(zeile, 2 * MAX_PATH + 16, L"\"%ls\" \"%ls\"", node, server);
	STARTUPINFOW si = { .cb = sizeof si, .dwFlags = STARTF_USESTDHANDLES, .hStdInput = rein_l, .hStdOutput = raus_s, .hStdError = raus_s };
	PROCESS_INFORMATION pi;
	BOOL ok = CreateProcessW(node, zeile, NULL, NULL, TRUE, CREATE_NO_WINDOW | CREATE_SUSPENDED, NULL, daten, &si, &pi);
	CloseHandle(rein_l); CloseHandle(raus_s);
	if (!ok) { CloseHandle(rein_s); CloseHandle(raus_l); return 0; }
	AssignProcessToJobObject(job, pi.hProcess);
	ResumeThread(pi.hThread); CloseHandle(pi.hThread);
	prozess = pi.hProcess; eingabe = rein_s; gestartet = GetTickCount64();
	InterlockedIncrement(&nummer);
	CloseHandle(CreateThread(NULL, 0, mitlesen, raus_l, 0, NULL));
	CloseHandle(CreateThread(NULL, 0, warten, prozess, 0, NULL));
	return 1;
}
static void anhalten(void) {
	schluss = 1;
	if (eingabe) { CloseHandle(eingabe); eingabe = NULL; } /* der Server beendet sich, wenn seine Eingabe endet */
	if (prozess && WaitForSingleObject(prozess, 7000) != WAIT_OBJECT_0) TerminateProcess(prozess, 1);
}
static void passwort(void) {
	if (MessageBoxW(fenster, T("Passwort zurücksetzen? Deine Spulen und Drucke bleiben erhalten, danach legst du im Browser ein neues fest.", "Reset the password? Your spools and prints are kept, then you set a new one in the browser."), L"Spulenwerk", MB_OKCANCEL | MB_ICONQUESTION) != IDOK) return;
	wchar_t zeile[2 * MAX_PATH + 40];
	swprintf(zeile, 2 * MAX_PATH + 40, L"\"%ls\" \"%ls\" --reset-password", node, server);
	STARTUPINFOW si = { .cb = sizeof si }; PROCESS_INFORMATION pi; DWORD code = 1;
	if (CreateProcessW(node, zeile, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, daten, &si, &pi)) { WaitForSingleObject(pi.hProcess, 20000); GetExitCodeProcess(pi.hProcess, &code); CloseHandle(pi.hProcess); CloseHandle(pi.hThread); }
	if (code) MessageBoxW(fenster, T("Das hat nicht geklappt.", "That did not work."), L"Spulenwerk", MB_ICONERROR); else browser();
}

/* ---------- Autostart ---------- */
static int autostart(int neu) { /* -1 = nur nachsehen */
	HKEY k; int an = 0;
	if (RegOpenKeyExW(HKEY_CURRENT_USER, RUN_KEY, 0, KEY_READ | KEY_WRITE, &k)) return 0;
	if (neu == 1) { wchar_t w[MAX_PATH + 16]; int l = swprintf(w, MAX_PATH + 16, L"\"%ls\" --still", exe); RegSetValueExW(k, L"Spulenwerk", 0, REG_SZ, (BYTE *)w, (l + 1) * sizeof *w); }
	if (neu == 0) RegDeleteValueW(k, L"Spulenwerk");
	an = !RegQueryValueExW(k, L"Spulenwerk", NULL, NULL, NULL, NULL);
	RegCloseKey(k);
	return an;
}
static void menue(void) {
	POINT p; HMENU m = CreatePopupMenu();
	AppendMenuW(m, MF_STRING, M_AUF, T("Spulenwerk öffnen", "Open Spulenwerk"));
	AppendMenuW(m, MF_SEPARATOR, 0, NULL);
	AppendMenuW(m, MF_STRING | (autostart(-1) ? MF_CHECKED : 0), M_AUTO, T("Mit Windows starten", "Start with Windows"));
	AppendMenuW(m, MF_STRING, M_ORDNER, T("Datenordner öffnen", "Open data folder"));
	AppendMenuW(m, MF_STRING, M_PASSWORT, T("Passwort zurücksetzen …", "Reset password …"));
	AppendMenuW(m, MF_SEPARATOR, 0, NULL);
	AppendMenuW(m, MF_STRING, M_ENDE, T("Beenden", "Quit"));
	SetMenuDefaultItem(m, M_AUF, FALSE);
	GetCursorPos(&p); SetForegroundWindow(fenster);
	TrackPopupMenu(m, TPM_RIGHTBUTTON, p.x, p.y, 0, fenster, NULL);
	PostMessageW(fenster, WM_NULL, 0, 0); DestroyMenu(m);
}
static LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM w, LPARAM l) {
	if (msg == leiste_neu && leiste_neu) { symbol(NIM_ADD, NULL, NULL); return 0; }
	switch (msg) {
	case WM_SYMBOL:
		if (l == WM_LBUTTONUP || l == NIN_BALLOONUSERCLICK) browser(); else if (l == WM_RBUTTONUP) menue();
		return 0;
	case WM_COMMAND:
		switch (LOWORD(w)) {
		case M_AUF: browser(); break;
		case M_AUTO: autostart(!autostart(-1)); break;
		case M_ORDNER: ShellExecuteW(NULL, L"open", daten, NULL, NULL, SW_SHOWNORMAL); break;
		case M_PASSWORT: passwort(); break;
		case M_ENDE: DestroyWindow(h); break;
		}
		return 0;
	case WM_MELDUNG: { wchar_t *s = (wchar_t *)l, *t = wcschr(s, L'\t'); if (t) *t++ = 0; symbol(NIM_MODIFY, s, t); free(s); return 0; }
	case WM_BEREIT: if (!still) browser(); still = 1; return 0;
	case WM_ENDE:
		if (schluss || (LONG)l != nummer) return 0;
		CloseHandle(eingabe); eingabe = NULL; CloseHandle(prozess); prozess = NULL;
		if (w == 98) {
			wchar_t t[400];
			swprintf(t, 400, T("Port %d ist schon belegt. Beende das andere Programm oder trag in %ls\\spulenwerk.ini einen anderen Port ein:\n\n[Spulenwerk]\nPort=5181", "Port %d is already in use. Close the other program or set a different port in %ls\\spulenwerk.ini:\n\n[Spulenwerk]\nPort=5181"), port, daten);
			schluss = 1; MessageBoxW(NULL, t, L"Spulenwerk", MB_ICONERROR); DestroyWindow(h); return 0;
		}
		/* Nach einem Absturz neu starten, aber nicht endlos. */
		if (GetTickCount64() - gestartet > 60000) neustarts = 0;
		if (++neustarts <= 3) { SetTimer(h, 1, 2000, NULL); return 0; }
		schluss = 1; { wchar_t t[400]; swprintf(t, 400, T("Spulenwerk startet nicht. Der Grund steht in %ls.", "Spulenwerk does not start. See %ls for the reason."), protokoll); MessageBoxW(NULL, t, L"Spulenwerk", MB_ICONERROR); }
		DestroyWindow(h); return 0;
	case WM_TIMER: KillTimer(h, 1); if (!schluss) starten(); return 0;
	case WM_CLOSE: DestroyWindow(h); return 0;
	case WM_ENDSESSION: if (w) anhalten(); return 0;
	case WM_DESTROY: symbol(NIM_DELETE, NULL, NULL); anhalten(); PostQuitMessage(0); return 0;
	}
	return DefWindowProcW(h, msg, w, l);
}

int WINAPI wWinMain(HINSTANCE hi, HINSTANCE alt, PWSTR zeile, int zeigen) {
	(void)alt; (void)zeigen;
	deutsch = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_GERMAN;
	still = wcsstr(zeile, L"--still") != NULL;
	HWND da = FindWindowW(KLASSE, NULL);
	if (wcsstr(zeile, L"--beenden")) {
		if (da) {
			DWORD pid; GetWindowThreadProcessId(da, &pid);
			HANDLE p = OpenProcess(SYNCHRONIZE, FALSE, pid);
			PostMessageW(da, WM_CLOSE, 0, 0);
			if (p) { WaitForSingleObject(p, 12000); CloseHandle(p); }
		}
		return 0;
	}
	pfade();
	CreateMutexW(NULL, FALSE, L"Local\\SpulenwerkStarter");
	if (GetLastError() == ERROR_ALREADY_EXISTS) { if (!still) browser(); return 0; }
	WNDCLASSW k = { .lpfnWndProc = proc, .hInstance = hi, .lpszClassName = KLASSE };
	RegisterClassW(&k);
	leiste_neu = RegisterWindowMessageW(L"TaskbarCreated");
	fenster = CreateWindowW(KLASSE, L"Spulenwerk", WS_OVERLAPPED, 0, 0, 0, 0, NULL, NULL, hi, NULL);
	/* Stirbt der Starter, stirbt auch der Server. */
	job = CreateJobObjectW(NULL, NULL);
	JOBOBJECT_EXTENDED_LIMIT_INFORMATION g = { .BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE };
	SetInformationJobObject(job, JobObjectExtendedLimitInformation, &g, sizeof g);
	symbol(NIM_ADD, NULL, NULL);
	if (!starten()) { MessageBoxW(NULL, T("Spulenwerk ist unvollständig installiert. Installiere es bitte neu.", "Spulenwerk is not installed completely. Please install it again."), L"Spulenwerk", MB_ICONERROR); symbol(NIM_DELETE, NULL, NULL); return 1; }
	CloseHandle(CreateThread(NULL, 0, anklopfen, NULL, 0, NULL));
	MSG m;
	while (GetMessageW(&m, NULL, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
	return 0;
}
