namespace TokenTrackerWin;

/// <summary>
/// Localized strings for an update that crosses channels: a community-fork
/// build switching to an official release, or this build switching to the
/// release of a repository the user named. Kept apart from
/// <see cref="UpdateStrings"/> because an official build never needs them.
/// </summary>
internal sealed record UpdateChannelStrings(
    string SwitchTitle,
    string SwitchPrompt,   // "{0}" = official version, "{1}" = current version
    string SwitchNow,      // "{0}" = official version (tray menu item)
    string SwitchBalloon,  // "{0}" = official version
    string CustomSwitchTitle,
    string CustomSwitchPrompt,   // "{0}" = release version, "{1}" = current version, "{2}" = owner/repo
    string CustomSwitchNow,      // "{0}" = release version, "{1}" = owner/repo (tray menu item)
    string CustomSwitchBalloon)  // "{0}" = release version, "{1}" = owner/repo
{
    public static UpdateChannelStrings For(string locale)
    {
        return locale switch
        {
            NativeLocalization.ChineseLocale => new(
                "切换到官方版本",
                "这会把社区分支版本（当前 {1}）替换为官方版本 {0}，社区分支独有的功能会被移除。\n之后想回到社区分支，需要重新安装社区分支的安装包。\n\n现在切换吗？",
                "切换到官方版本 {0}",
                "官方版本 {0} 可用，点击托盘菜单即可切换。",
                "切换到第三方仓库的版本",
                "这会把当前版本（{1}）替换为 {2} 发布的 {0}。\n这不是本项目的官方版本，也不是社区分支版本，而是第三方发布的安装包；安装后应用就按那个项目运行。只在信任它的发布者时继续。\n之后想回来，需要重新安装现在的安装包。\n\n现在切换吗？",
                "切换到 {2} 的 {0}",
                "{2} 发布了 {0}，点击托盘菜单即可切换。"),
            NativeLocalization.TraditionalChineseLocale => new(
                "切換到官方版本",
                "這會把社群分支版本（目前 {1}）替換為官方版本 {0}，社群分支獨有的功能會被移除。\n之後想回到社群分支，需要重新安裝社群分支的安裝檔。\n\n現在切換嗎？",
                "切換到官方版本 {0}",
                "官方版本 {0} 可用，點擊系統匣選單即可切換。",
                "切換到第三方倉庫的版本",
                "這會把目前版本（{1}）替換為 {2} 發布的 {0}。\n這不是本專案的官方版本，也不是社群分支版本，而是第三方發布的安裝檔；安裝後應用程式就依那個專案運行。只在信任它的發布者時繼續。\n之後想回來，需要重新安裝現在的安裝檔。\n\n現在切換嗎？",
                "切換到 {2} 的 {0}",
                "{2} 發布了 {0}，點擊系統匣選單即可切換。"),
            NativeLocalization.JapaneseLocale => new(
                "公式バージョンに切り替え",
                "コミュニティフォーク版（現在 {1}）を公式バージョン {0} に置き換えます。フォーク独自の機能は削除されます。\nフォークに戻すには、フォークのインストーラーをもう一度実行する必要があります。\n\n切り替えますか？",
                "公式バージョン {0} に切り替え",
                "公式バージョン {0} が利用可能です。トレイメニューから切り替えられます。",
                "サードパーティのリポジトリのバージョンに切り替え",
                "現在のバージョン（{1}）を {2} が公開した {0} に置き換えます。\nこれは本プロジェクトの公式版でもコミュニティフォーク版でもなく、第三者が公開するインストーラーです。インストール後はそのプロジェクトとして動作します。公開者を信頼できる場合のみ続けてください。\n元に戻すには、現在のインストーラーをもう一度実行する必要があります。\n\n切り替えますか？",
                "{2} の {0} に切り替え",
                "{2} が {0} を公開しました。トレイメニューから切り替えられます。"),
            NativeLocalization.KoreanLocale => new(
                "공식 버전으로 전환",
                "커뮤니티 포크 버전(현재 {1})을 공식 버전 {0}(으)로 교체합니다. 포크 전용 기능은 제거됩니다.\n포크로 돌아오려면 포크 설치 파일을 다시 실행해야 합니다.\n\n전환할까요?",
                "공식 버전 {0}(으)로 전환",
                "공식 버전 {0}을(를) 사용할 수 있습니다. 트레이 메뉴에서 전환하세요.",
                "서드파티 저장소의 버전으로 전환",
                "현재 버전({1})을 {2}에서 공개한 {0}(으)로 교체합니다.\n이는 이 프로젝트의 공식 버전도 커뮤니티 포크 버전도 아닌, 제3자가 공개한 설치 파일이며 설치 후에는 그 프로젝트로 동작합니다. 게시자를 신뢰하는 경우에만 계속하세요.\n돌아오려면 현재 설치 파일을 다시 실행해야 합니다.\n\n전환할까요?",
                "{2}의 {0}(으)로 전환",
                "{2}에서 {0}을(를) 공개했습니다. 트레이 메뉴에서 전환하세요."),
            _ => new(
                "Switch to the official release",
                "This replaces the community fork build (current {1}) with the official release {0}. Features that exist only in the fork will be removed.\nTo come back to the fork afterwards, install the fork's setup again.\n\nSwitch now?",
                "Switch to official {0}",
                "Official release {0} is available — choose it in the tray menu to switch.",
                "Switch to a third-party repository's release",
                "This replaces the current build ({1}) with {0} published by {2}.\nThat is neither this project's official release nor its community fork, but an installer published by someone else; afterwards the app runs as that project. Continue only if you trust its publisher.\nTo come back afterwards, install the current setup again.\n\nSwitch now?",
                "Switch to {0} from {2}",
                "{2} published {0} — choose it in the tray menu to switch."),
        };
    }
}
