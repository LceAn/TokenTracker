; ─────────────────────────────────────────────────────────────────────────
; TokenTracker.iss — Inno Setup script for the Windows tray app, the
; community edition's installer.
;
; Builds a per-user installer (no admin / UAC) that matches the app's own
; design: tokentracker:// protocol and launch-at-startup are registered by
; the app at runtime under HKCU, so the installer only lays down files +
; shortcuts and never touches machine-wide state.
;
; The wizard says what this edition is before anything is installed, tells
; the reader what it found already on the machine (an older community
; edition, or the official release this one replaces in place), and asks a
; running TokenTracker to quit instead of having it killed. A silent run
; (/VERYSILENT, which the app's own updater uses) shows none of that and
; behaves as it always did.
;
; Inputs:
;   ISCC.exe /DMyAppVersion=2.1.1 [/DMyAppUpstreamVersion=v1.5.34] TokenTracker.iss
;
; Expects the self-contained publish output next to this script at
; ..\publish\ (TokenTracker.exe + the .NET runtime + EmbeddedServer\),
; produced by:
;   dotnet publish ... --self-contained true -o TokenTrackerWin\publish
;   Copy-Item TokenTrackerWin\EmbeddedServer  TokenTrackerWin\publish\EmbeddedServer
; ─────────────────────────────────────────────────────────────────────────

; MyAppVersion is the version Windows shows for the installation (Add/Remove
; Programs) and that names the installer file. Upstream passes its release
; version; the community fork passes its own ("2.1.1"), which is also what the
; app reports. Either way both installers share the AppId below, so they
; replace each other in place whatever their versions.
#ifndef MyAppVersion
  #define MyAppVersion "0.0.0"
#endif
; The upstream release this build carries, for the page about this edition.
#ifndef MyAppUpstreamVersion
  #define MyAppUpstreamVersion ""
#endif

#define MyAppName "DuneTally"
#define MyAppExeName "DuneTally.exe"
#define MyAppURL "https://github.com/LceAn/DuneTally"
#ifndef PayloadDir
  #define PayloadDir "..\publish"
#endif

[Setup]
; Stable per-product GUID — keep constant so upgrades replace in place and
; uninstall stays a single Add/Remove Programs entry.
AppId={{8F2A6C71-4E9D-4B7A-9C3E-1D5F0A2B6E84}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
; What "Apps & features" shows: the edition is the point, so it is in the
; name and the publisher line.
UninstallDisplayName={#MyAppName}
AppPublisher=LceAn
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}/releases
AppComments=DuneTally by LceAn, based on TokenTracker by xiufengsun (MIT).
; Per-user install: no admin rights, lands in %LOCALAPPDATA%\Programs.
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\{#MyAppName}
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\{#MyAppExeName}
SetupIconFile=..\assets\trayicon.ico
OutputDir=Output
#ifdef RuntimeKey
OutputBaseFilename=TokenTracker-Update-{#RuntimeKey}
#else
OutputBaseFilename=DuneTally-Setup-v{#MyAppVersion}
#endif
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; The welcome page is where the edition introduces itself.
DisableWelcomePage=no
WizardImageFile=wizard-community.png
WizardSmallImageFile=wizard-community-small.png
; A language picker only when the system's language is none of the three on
; offer; otherwise that language is used without asking.
ShowLanguageDialog=auto
; Close a running tray instance (and its EmbeddedServer\node.exe child, which
; holds a file lock) before overwriting its files on upgrade. CloseApplications
; must be the official yes/force/no value — there is no ForceCloseApplications
; [Setup] directive, and Inno 6.7.1 rejects it (CI "Compile Windows review
; installer"). force is the backstop when the old host crashed mid-update and
; left node.exe holding files (#1115). Silent upgrades also pass
; /FORCECLOSEAPPLICATIONS on the command line. We drive the relaunch ourselves
; after a silent update, so don't let Restart Manager do it. In the wizard,
; [Code] asks a running app to quit itself first (see RunningPage).
CloseApplications=force
RestartApplications=no

; English ships with Inno; the Chinese message files are bundled here (UTF-8
; with BOM) since Inno does not include them.
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"
Name: "chinesetraditional"; MessagesFile: "ChineseTraditional.isl"

; The welcome page's own words, per language: the stock ones name the app
; only, and the edition is what someone is about to install.
[Messages]
english.WelcomeLabel1=Welcome to DuneTally
english.WelcomeLabel2=Install DuneTally {#MyAppVersion} for this Windows account. No administrator access is needed.
chinesesimplified.WelcomeLabel1=欢迎安装 DuneTally · 砂记
chinesesimplified.WelcomeLabel2=即将为当前 Windows 用户安装 DuneTally {#MyAppVersion}，无需管理员权限。
chinesetraditional.WelcomeLabel1=歡迎安裝 DuneTally · 砂記
chinesetraditional.WelcomeLabel2=即將為目前的 Windows 使用者安裝 DuneTally {#MyAppVersion}，不需系統管理員權限。

[CustomMessages]
english.CommunityCaption=About DuneTally
english.CommunityDescription=Check your installation before continuing.
english.IntroWhat=DuneTally tracks AI coding usage and cost locally, with a dashboard, a system tray and desktop widgets.
english.IntroCloud=Use it locally or connect DuneTally Server to sync devices. Choose a server in Settings.
english.IntroBased=Based on TokenTracker by @xiufengsun (MIT).
english.IntroLink=Project page and source code
english.FoundCommunity=Version %1 is installed. %2
english.UpgradeAction=It will be upgraded in place to %1. Your usage data and settings are kept.
english.RepairAction=%1 will be installed again over it. Your usage data and settings are kept.
english.DowngradeAction=This is an older version than the one installed: installing it goes back to %1. Your usage data and settings are kept.
english.FoundOfficial=TokenTracker %1 is installed. DuneTally will replace it in its current folder and reuse its settings.
english.DataKept=Setup replaces the program files only. Your data folder and settings are left alone, and uninstalling does not remove them either.
english.RunningCaption=Close the running app
english.RunningDescription=It has to close before the new version can be installed.
english.RunningText=Continue to close the running app and install DuneTally. Choose Cancel to install later.
english.RunningOldText=This older version must close before installation. You can also cancel and exit it from the tray first.
english.StillRunning=The app is still running after 10 seconds. Continue and force it to close?

chinesesimplified.CommunityCaption=关于 DuneTally
chinesesimplified.CommunityDescription=继续前请确认安装信息。
chinesesimplified.IntroWhat=DuneTally 在本机统计 AI 编程用量和费用，可在用量页、系统托盘和桌面小组件中查看。
chinesesimplified.IntroCloud=可离线使用，也可在设置中连接 DuneTally Server，同步多台设备的用量。
chinesesimplified.IntroBased=基于 @xiufengsun 的 TokenTracker 二次开发（MIT）。
chinesesimplified.IntroLink=项目主页与源代码
chinesesimplified.FoundCommunity=已安装版本 %1。%2
chinesesimplified.UpgradeAction=安装会原地升级到 %1，用量数据和设置都会保留。
chinesesimplified.RepairAction=安装会在它上面重新安装 %1，用量数据和设置都会保留。
chinesesimplified.DowngradeAction=这是比已安装版本更旧的版本，安装后会降级到 %1。用量数据和设置都会保留。
chinesesimplified.FoundOfficial=检测到 TokenTracker %1。DuneTally 将安装到原目录，替换原程序并沿用设置。
chinesesimplified.DataKept=安装只替换程序文件，不改动你的数据目录和设置；卸载时也不会删除它们。
chinesesimplified.RunningCaption=退出正在运行的程序
chinesesimplified.RunningDescription=安装新版本之前，需要先关闭它。
chinesesimplified.RunningText=选择「下一步」退出当前程序并继续安装。也可选择「取消」稍后再安装。
chinesesimplified.RunningOldText=安装前需要退出旧版程序。你也可以先取消安装，再从托盘菜单退出旧版。
chinesesimplified.StillRunning=程序在 10 秒内未退出。要强制关闭并继续安装吗？

chinesetraditional.CommunityCaption=關於 DuneTally
chinesetraditional.CommunityDescription=繼續前請確認安裝資訊。
chinesetraditional.IntroWhat=DuneTally 在本機統計 AI 程式設計用量與費用，可在用量頁面、系統匣與桌面小工具中查看。
chinesetraditional.IntroCloud=可離線使用，也可在設定中連線至 DuneTally Server，同步多台裝置的用量。
chinesetraditional.IntroBased=基於 @xiufengsun 的 TokenTracker 二次開發（MIT）。
chinesetraditional.IntroLink=專案首頁與原始碼
chinesetraditional.FoundCommunity=已安裝版本 %1。%2
chinesetraditional.UpgradeAction=安裝會原地升級到 %1，用量資料和設定都會保留。
chinesetraditional.RepairAction=安裝會在它之上重新安裝 %1，用量資料和設定都會保留。
chinesetraditional.DowngradeAction=這是比已安裝版本更舊的版本，安裝後會降級到 %1。用量資料和設定都會保留。
chinesetraditional.FoundOfficial=偵測到 TokenTracker %1。DuneTally 將安裝在原目錄，取代原程式並沿用設定。
chinesetraditional.DataKept=安裝只替換程式檔案，不改動你的資料目錄和設定；解除安裝時也不會刪除它們。
chinesetraditional.RunningCaption=結束正在執行的程式
chinesetraditional.RunningDescription=安裝新版本之前，需要先關閉它。
chinesetraditional.RunningText=按「下一步」結束目前的程式並繼續安裝，或按「取消」稍後再安裝。
chinesetraditional.RunningOldText=安裝前需要結束舊版程式。也可以先取消安裝，再從系統匣選單結束舊版。
chinesetraditional.StillRunning=程式在 10 秒內未結束。要強制關閉並繼續安裝嗎？

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
; The fork builder passes a normalized absolute path so the extra
; "installer\..\" does not push long dependency paths past MAX_PATH.
Source: "{#PayloadDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

; The old updater restarts the previous path. Supply an apphost for the
; new DLL only where the legacy executable was already installed.
Source: "{#PayloadDir}\{#MyAppExeName}"; DestDir: "{app}"; DestName: "TokenTracker.exe"; Flags: ignoreversion; Check: HasLegacyHost

[UninstallDelete]
Type: filesandordirs; Name: "{app}\EmbeddedServer\tokentracker\dashboard\hot"

[Icons]
Name: "{userprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{userdesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
; Whether to launch afterwards is decided in [Code] when the wizard reaches
; its last page: after closing a running TokenTracker, or on a first install.
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent unchecked

[Code]
const
  // The uninstall entry Inno writes for the AppId above, per user (and per
  // machine, should an administrator have run an installer that elevated).
  UninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F2A6C71-4E9D-4B7A-9C3E-1D5F0A2B6E84}_is1';
  // The mutex the tray app holds while it runs, whichever edition it is.
  TrayMutex = 'TokenTracker.Windows.Tray.SingleInstance';
  // The fork numbers its own releases from 2.0.0; the official release is on
  // 1.x for now. That, not the publisher line, tells the two apart here.
  FirstCommunityVersion = '2.0.0';
  // The first community build that leaves the tray on request (--quit)
  // instead of having to be ended by force.
  FirstQuitAwareVersion = '2.1.1';
  QuitTimeoutMs = 10000;

var
  InstalledVersion: String;     // '' when nothing of this AppId is installed
  InstalledDir: String;         // where, when something is
  WasRunning: Boolean;          // TokenTracker was running and we asked it to quit
  CommunityPage: TWizardPage;
  RunningPage: TWizardPage;

// Milliseconds since Windows started, to time the wait for the app to quit.
function GetTickCount(): DWORD;
  external 'GetTickCount@kernel32.dll stdcall';

// The leading number of a dotted version, taking it off the string.
function NextNumber(var S: String): Integer;
var
  P: Integer;
begin
  P := Pos('.', S);
  if P > 0 then
  begin
    Result := StrToIntDef(Copy(S, 1, P - 1), 0);
    Delete(S, 1, P);
  end
  else
  begin
    Result := StrToIntDef(S, 0);
    S := '';
  end;
end;

// Numeric dotted compare: <0 when a is older than b, 0 when the same.
function CompareVersions(A, B: String): Integer;
var
  X, Y: Integer;
begin
  while (A <> '') or (B <> '') do
  begin
    X := NextNumber(A);
    Y := NextNumber(B);
    if X <> Y then
    begin
      Result := X - Y;
      Exit;
    end;
  end;
  Result := 0;
end;

// What is installed under this AppId, from the uninstall entry: its version
// and its folder. False when nothing is.
function ReadInstalledVersion(): Boolean;
begin
  Result := False;
  InstalledVersion := '';
  InstalledDir := '';
  if RegQueryStringValue(HKCU, UninstallKey, 'DisplayVersion', InstalledVersion) or
     RegQueryStringValue(HKLM, UninstallKey, 'DisplayVersion', InstalledVersion) then
  begin
    if not RegQueryStringValue(HKCU, UninstallKey, 'Inno Setup: App Path', InstalledDir) then
      RegQueryStringValue(HKLM, UninstallKey, 'Inno Setup: App Path', InstalledDir);
    Result := InstalledVersion <> '';
    Log('Found installed version ' + InstalledVersion + ' in ' + InstalledDir);
  end;
end;

function IsCommunityVersion(AVersion: String): Boolean;
begin
  Result := (AVersion <> '') and (CompareVersions(AVersion, FirstCommunityVersion) >= 0);
end;

// The tray holds its single-instance mutex while it runs.
function IsTrayRunning(): Boolean;
begin
  Result := CheckForMutexes(TrayMutex);
end;

// Whether the app that is running can be asked to quit: a community build from
// FirstQuitAwareVersion on, with its program where the uninstall entry says.
// Anything else — an older community build, the official release, an app this
// setup has no entry for — is closed by the Restart Manager when the files are
// laid down (CloseApplications=force), as it always was.
function HasLegacyHost(): Boolean;
begin
  Result := (InstalledDir <> '') and
    (CompareText(RemoveBackslashUnlessRoot(InstalledDir), RemoveBackslashUnlessRoot(ExpandConstant('{app}'))) = 0) and
    FileExists(AddBackslash(InstalledDir) + 'TokenTracker.exe');
end;

function InstalledTrayExe(): String;
begin
  Result := AddBackslash(InstalledDir) + '{#MyAppExeName}';
  if not FileExists(Result) then
    Result := AddBackslash(InstalledDir) + 'TokenTracker.exe';
end;

function CanAskTrayToQuit(): Boolean;
begin
  Result := IsCommunityVersion(InstalledVersion) and
    (CompareVersions(InstalledVersion, FirstQuitAwareVersion) >= 0);
  if Result then
    Result := FileExists(InstalledTrayExe());
end;

function InitializeSetup(): Boolean;
begin
  Result := True;
  ReadInstalledVersion();
#ifdef RuntimeKey
  // This asset is for the updater only. Never offer it as a fresh install.
  Result := WizardSilent() and IsCommunityVersion(InstalledVersion) and
    (CompareVersions(InstalledVersion, '{#MyAppVersion}') < 0);
#endif
end;

#ifdef RuntimeKey
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Manifest: String;
begin
  Result := 'This update needs a matching DuneTally installation. Please use DuneTally-Setup.exe.';
  if CompareText(RemoveBackslashUnlessRoot(InstalledDir), RemoveBackslashUnlessRoot(ExpandConstant('{app}'))) <> 0 then Exit;
  Manifest := ExpandConstant('{app}\TokenTracker.runtime.json');
  if not FileExists(Manifest) then Exit;
  if CompareText(GetSHA256OfFile(Manifest), '{#RuntimeKey}') = 0 then Result := '';
end;
#endif

procedure OpenProjectPage(Sender: TObject);
var
  ErrorCode: Integer;
begin
  ShellExec('open', '{#MyAppURL}', '', '', SW_SHOWNORMAL, ewNoWait, ErrorCode);
end;

// A paragraph of the page: wrapped, as wide as the page.
function AddText(Page: TWizardPage; const Text: String; Top: Integer): Integer;
var
  Label_: TNewStaticText;
begin
  Label_ := TNewStaticText.Create(WizardForm);
  Label_.Parent := Page.Surface;
  Label_.Left := 0;
  Label_.Top := Top;
  Label_.Width := Page.SurfaceWidth;
  Label_.AutoSize := False;
  Label_.WordWrap := True;
  Label_.Caption := Text;
  // Three lines of room per sentence: English runs longer than Chinese.
  Label_.Height := ScaleY(66);
  Result := Top + Label_.Height + ScaleY(8);
end;

procedure AddLink(Page: TWizardPage; const Text: String; Top: Integer);
var
  Link: TNewStaticText;
begin
  Link := TNewStaticText.Create(WizardForm);
  Link.Parent := Page.Surface;
  Link.Left := 0;
  Link.Top := Top;
  Link.Caption := Text;
  Link.Font.Color := clBlue;
  Link.Font.Style := [fsUnderline];
  Link.Cursor := crHand;
  Link.OnClick := @OpenProjectPage;
end;

procedure InitializeWizard();
var
  Top: Integer;
  Action: String;
begin
  WasRunning := False;

  // The page about this edition, right after the welcome.
  CommunityPage := CreateCustomPage(wpWelcome,
    CustomMessage('CommunityCaption'), CustomMessage('CommunityDescription'));
  Top := 0;
  if InstalledVersion = '' then
  begin
    Top := AddText(CommunityPage, CustomMessage('IntroWhat'), Top);
    Top := AddText(CommunityPage, CustomMessage('IntroCloud'), Top);
    Top := AddText(CommunityPage, CustomMessage('IntroBased'), Top);
    AddLink(CommunityPage, CustomMessage('IntroLink'), Top);
  end
  else
  begin
    if IsCommunityVersion(InstalledVersion) then
    begin
      if CompareVersions('{#MyAppVersion}', InstalledVersion) > 0 then
        Action := FmtMessage(CustomMessage('UpgradeAction'), ['{#MyAppVersion}'])
      else if CompareVersions('{#MyAppVersion}', InstalledVersion) < 0 then
        Action := FmtMessage(CustomMessage('DowngradeAction'), ['{#MyAppVersion}'])
      else
        Action := FmtMessage(CustomMessage('RepairAction'), ['{#MyAppVersion}']);
      Top := AddText(CommunityPage, FmtMessage(CustomMessage('FoundCommunity'), [InstalledVersion, Action]), Top);
    end
    else
    begin
      Top := AddText(CommunityPage, FmtMessage(CustomMessage('FoundOfficial'), [InstalledVersion]), Top);
      Top := AddText(CommunityPage, CustomMessage('IntroWhat'), Top);
    end;
    Top := AddText(CommunityPage, CustomMessage('DataKept'), Top);
    AddLink(CommunityPage, CustomMessage('IntroLink'), Top);
  end;

  // The running app, asked to quit just before the files are laid down:
  // after the "ready to install" page, before Inno's own "preparing to install".
  RunningPage := CreateCustomPage(wpReady,
    CustomMessage('RunningCaption'), CustomMessage('RunningDescription'));
  // What the page promises depends on whether the app can be asked at all.
  if CanAskTrayToQuit() then
    AddText(RunningPage, CustomMessage('RunningText'), 0)
  else
    AddText(RunningPage, CustomMessage('RunningOldText'), 0);
end;

// The running page is only for a running app.
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = RunningPage.ID) and not IsTrayRunning();
end;

// Ask the running TokenTracker to quit itself: the tray saves its state and
// leaves, the way it does from its own menu. Only an app that knows the
// request is asked (CanAskTrayToQuit).
function AskTrayToQuit(): Boolean;
var
  Exe: String;
  Started: DWORD;
  ErrorCode: Integer;
begin
  Result := False;
  if not CanAskTrayToQuit() then
    Exit;
  Exe := InstalledTrayExe();
  Log('Asking the running TokenTracker to quit: ' + Exe + ' --quit');
  ShellExec('open', Exe, '--quit', InstalledDir, SW_HIDE, ewNoWait, ErrorCode);
  Started := GetTickCount;
  while GetTickCount - Started < QuitTimeoutMs do
  begin
    if not IsTrayRunning() then
    begin
      Log('TokenTracker has quit');
      Result := True;
      Exit;
    end;
    Sleep(250);
  end;
  Log('TokenTracker is still running after the request');
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = RunningPage.ID then
  begin
    WasRunning := True;
    // An app that was not asked is closed with the files, as its page has
    // said. The question is for one that was asked and did not go.
    if CanAskTrayToQuit() then
      if not AskTrayToQuit() then
        Result := SuppressibleMsgBox(CustomMessage('StillRunning'), mbConfirmation,
          MB_OKCANCEL, IDOK) = IDOK;
  end;
end;

// Whether to launch afterwards: yes after we closed a running TokenTracker
// (it comes back), and on a first install; not when upgrading an app that
// was not running.
procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = wpFinished) and (WizardForm.RunList.Items.Count > 0) then
    WizardForm.RunList.Checked[0] := WasRunning or (InstalledVersion = '');
end;
