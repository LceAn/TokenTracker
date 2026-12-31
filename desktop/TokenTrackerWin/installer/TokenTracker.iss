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

#define MyAppName "TokenTracker"
#define MyAppExeName "TokenTracker.exe"
#define MyAppURL "https://github.com/LceAn/TokenTracker"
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
UninstallDisplayName={#MyAppName} Community Edition
AppPublisher=TokenTracker Community Edition (LceAn)
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}/releases
AppComments=Community edition of TokenTracker, maintained by LceAn. Based on upstream {#MyAppUpstreamVersion}.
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
OutputBaseFilename=TokenTracker-Setup-v{#MyAppVersion}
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
english.WelcomeLabel1=Welcome to the TokenTracker Community Edition Setup Wizard
english.WelcomeLabel2=This wizard installs TokenTracker Community Edition {#MyAppVersion} on your computer. It does not need administrator rights. The next page says what the community edition is, and what to know before installing.
chinesesimplified.WelcomeLabel1=欢迎使用 TokenTracker 社区版安装向导
chinesesimplified.WelcomeLabel2=这个安装程序会把 TokenTracker 社区版 {#MyAppVersion} 装到你的电脑上，不需要管理员权限。下一页说明社区版是什么，以及安装前要知道的事。
chinesetraditional.WelcomeLabel1=歡迎使用 TokenTracker 社群版安裝精靈
chinesetraditional.WelcomeLabel2=這個安裝程式會把 TokenTracker 社群版 {#MyAppVersion} 安裝到你的電腦，不需要系統管理員權限。下一頁說明社群版是什麼，以及安裝前要知道的事。

[CustomMessages]
english.CommunityCaption=About this edition
english.CommunityDescription=What the community edition is, and what was found on this computer.
english.IntroWhat=TokenTracker Community Edition is built on the open-source project TokenTracker by @xiufengsun (MIT license) and maintained by LceAn. Token Tracker counts the usage of your AI coding tools locally, on your own computer, and never reads the conversations.
english.IntroCloud=The edition adds a choice of cloud under Settings: the official cloud, this fork's hosted instance (free), or a server you deploy yourself. New installs start on the hosted instance.
english.IntroBased=Based on upstream {#MyAppUpstreamVersion}. Free to use, under the MIT license.
english.IntroLink=Project page and source code
english.FoundCommunity=TokenTracker Community Edition %1 is already installed on this computer. %2
english.UpgradeAction=It will be upgraded in place to %1. Your usage data and settings are kept.
english.RepairAction=%1 will be installed again over it. Your usage data and settings are kept.
english.DowngradeAction=This is an older version than the one installed: installing it goes back to %1. Your usage data and settings are kept.
english.FoundOfficial=The official TokenTracker %1 is installed on this computer. The community edition installs into the same place and replaces it; your usage data and settings are kept. To go back to the official release later, run its installer again.
english.DataKept=Setup replaces the program files only. Your data folder and settings are left alone, and uninstalling does not remove them either.
english.RunningCaption=TokenTracker is running
english.RunningDescription=It has to close before the new version can be installed.
english.RunningText=Next asks TokenTracker to save its state and quit, then goes on with the setup; you can open it again afterwards. To install later instead, choose Cancel.
english.RunningOldText=This version of TokenTracker cannot be asked to quit: setup closes it when it installs the files, and your usage data is not affected. To quit it yourself first, choose Cancel, then choose Quit in its tray menu.
english.StillRunning=TokenTracker did not quit within 10 seconds. Continuing will end it by force; your usage data is not affected. Continue?

chinesesimplified.CommunityCaption=关于社区版
chinesesimplified.CommunityDescription=社区版是什么，以及这台电脑上已经装了什么。
chinesesimplified.IntroWhat=TokenTracker 社区版基于开源项目 TokenTracker（作者 @xiufengsun，MIT 协议），由 LceAn 维护。它在你的电脑上本地统计各个 AI 编程工具的用量，不读取对话内容。
chinesesimplified.IntroCloud=社区版多了「在设置里切换云端」：官方云、本分支的在线版（免费），或自己部署的服务器。新安装默认连在线版。
chinesesimplified.IntroBased=基于上游 {#MyAppUpstreamVersion}。免费使用，同样以 MIT 协议发布。
chinesesimplified.IntroLink=项目主页与源代码
chinesesimplified.FoundCommunity=这台电脑上已经安装了 TokenTracker 社区版 %1。%2
chinesesimplified.UpgradeAction=安装会原地升级到 %1，用量数据和设置都会保留。
chinesesimplified.RepairAction=安装会在它上面重新安装 %1，用量数据和设置都会保留。
chinesesimplified.DowngradeAction=这是比已安装版本更旧的版本，安装后会降级到 %1。用量数据和设置都会保留。
chinesesimplified.FoundOfficial=这台电脑上已经安装了官方版 TokenTracker %1。社区版会安装在同一位置并替换它；用量数据和设置都会保留。以后想换回官方版，运行官方的安装包即可。
chinesesimplified.DataKept=安装只替换程序文件，不改动你的数据目录和设置；卸载时也不会删除它们。
chinesesimplified.RunningCaption=TokenTracker 正在运行
chinesesimplified.RunningDescription=安装新版本之前，需要先关闭它。
chinesesimplified.RunningText=点「下一步」会让 TokenTracker 先保存状态并退出，然后继续安装；安装完成后可以重新打开它。想以后再安装，请点「取消」。
chinesesimplified.RunningOldText=这个版本的 TokenTracker 不能应请求退出：安装程序会在替换文件时直接关闭它，用量数据不受影响。想先自己退出，请点「取消」，再在它的托盘菜单里点「退出」。
chinesesimplified.StillRunning=TokenTracker 没有在 10 秒内退出。继续安装会强制结束它，用量数据不受影响。要继续吗？

chinesetraditional.CommunityCaption=關於社群版
chinesetraditional.CommunityDescription=社群版是什麼，以及這台電腦上已經安裝了什麼。
chinesetraditional.IntroWhat=TokenTracker 社群版基於開源專案 TokenTracker（作者 @xiufengsun，MIT 授權），由 LceAn 維護。它在你的電腦上本機統計各個 AI 程式設計工具的用量，不讀取對話內容。
chinesetraditional.IntroCloud=社群版多了「在設定裡切換雲端」：官方雲、本分支的線上版（免費），或自己部署的伺服器。新安裝預設連線上版。
chinesetraditional.IntroBased=基於上游 {#MyAppUpstreamVersion}。免費使用，同樣以 MIT 授權發佈。
chinesetraditional.IntroLink=專案首頁與原始碼
chinesetraditional.FoundCommunity=這台電腦上已經安裝了 TokenTracker 社群版 %1。%2
chinesetraditional.UpgradeAction=安裝會原地升級到 %1，用量資料和設定都會保留。
chinesetraditional.RepairAction=安裝會在它之上重新安裝 %1，用量資料和設定都會保留。
chinesetraditional.DowngradeAction=這是比已安裝版本更舊的版本，安裝後會降級到 %1。用量資料和設定都會保留。
chinesetraditional.FoundOfficial=這台電腦上已經安裝了官方版 TokenTracker %1。社群版會安裝到同一個位置並取代它；用量資料和設定都會保留。之後想換回官方版，執行官方的安裝檔即可。
chinesetraditional.DataKept=安裝只替換程式檔案，不改動你的資料目錄和設定；解除安裝時也不會刪除它們。
chinesetraditional.RunningCaption=TokenTracker 正在執行
chinesetraditional.RunningDescription=安裝新版本之前，需要先關閉它。
chinesetraditional.RunningText=按「下一步」會讓 TokenTracker 先儲存狀態並結束，然後繼續安裝；安裝完成後可以重新開啟它。想之後再安裝，請按「取消」。
chinesetraditional.RunningOldText=這個版本的 TokenTracker 不能應請求退出：安裝程式會在取代檔案時直接關閉它，用量資料不受影響。想先自己退出，請按「取消」，再在它的系統匣選單裡按「退出」。
chinesetraditional.StillRunning=TokenTracker 沒有在 10 秒內結束。繼續安裝會強制結束它，用量資料不受影響。要繼續嗎？

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
; The fork builder passes a normalized absolute path so the extra
; "installer\..\" does not push long dependency paths past MAX_PATH.
Source: "{#PayloadDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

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
function CanAskTrayToQuit(): Boolean;
begin
  Result := IsCommunityVersion(InstalledVersion) and
    (CompareVersions(InstalledVersion, FirstQuitAwareVersion) >= 0);
  if Result then
    Result := FileExists(AddBackslash(InstalledDir) + '{#MyAppExeName}');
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
  Result := 'This update needs a matching TokenTracker installation. Please use TokenTracker-Setup.exe.';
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
  Exe := AddBackslash(InstalledDir) + '{#MyAppExeName}';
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
