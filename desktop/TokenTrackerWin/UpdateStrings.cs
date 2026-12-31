namespace TokenTrackerWin;

/// <summary>
/// Localized strings for the "check for updates" tray flow, mirroring the
/// <see cref="TrayStrings"/> per-locale pattern. Kept separate so the (already
/// long) positional <see cref="TrayStrings"/> record stays focused on the core
/// menu. Format placeholders: <c>{0}</c> = the new version, and for
/// <see cref="UpToDateMessage"/> the current version.
///
/// The notes of a release are shown by the dashboard's What's new page, which
/// the tray opens; the words here are the tray's own: its menu item, its
/// balloons and the outcomes a manual check reports.
/// </summary>
internal sealed record UpdateStrings(
    string CheckForUpdates,
    string Checking,
    string UpdateNow,          // "{0}" = new version
    string RestartToUpdate,   // "{0}" = new version
    string RefreshToUpdate,
    string Downloading,        // "{0}" = percent
    string Installing,
    string UpToDateTitle,
    string UpToDateMessage,    // "{0}" = current version
    string ErrorTitle,
    string ErrorMessage,
    string OpenReleasePagePrompt,
    string ApiRetryAtMessage,  // "{0}" = local date/time, only when reported by GitHub
    string IntegrityErrorTitle,
    string IntegrityErrorMessage,
    string NewVersionBalloon,  // "{0}" = new version
    string DownloadedBalloon)  // "{0}" = new version
{
    public static UpdateStrings For(string locale)
    {
        return locale switch
        {
            NativeLocalization.ChineseLocale => new(
                "检查更新",
                "正在检查更新…",
                "更新到 {0}",
                "重启以更新到 {0}",
                "刷新界面以更新到 {0}",
                "正在下载 {0}%",
                "正在安装更新…",
                "已是最新版本",
                "你正在使用最新版本（{0}）。",
                "暂时无法检查更新",
                "本次未能获取最新版本，请稍后重试。\n你也可以打开官方发布页，尝试手动下载。",
                "是否现在打开官方发布页？",
                "GitHub 接口可重试时间：{0}",
                "更新文件校验失败",
                "下载的安装包与官方校验值不符，已删除且未安装。请稍后重试或前往 GitHub 手动下载。",
                "发现新版本 {0}。点击查看更新了什么。",
                "新版本 {0} 已下载好。点击重新启动，完成更新。"),
            NativeLocalization.TraditionalChineseLocale => new(
                "檢查更新",
                "正在檢查更新…",
                "更新到 {0}",
                "重新啟動以更新至 {0}",
                "重新整理介面以更新至 {0}",
                "正在下載 {0}%",
                "正在安裝更新…",
                "已是最新版本",
                "你正在使用最新版本（{0}）。",
                "暫時無法檢查更新",
                "本次未能取得最新版本，請稍後重試。\n你也可以開啟官方發佈頁，嘗試手動下載。",
                "是否現在開啟官方發佈頁？",
                "GitHub 介面可重試時間：{0}",
                "更新檔案校驗失敗",
                "下載的安裝檔與官方校驗值不符，已刪除且未安裝。請稍後重試或前往 GitHub 手動下載。",
                "發現新版本 {0}。點擊查看更新了什麼。",
                "新版本 {0} 已下載完成。點擊重新啟動，完成更新。"),
            NativeLocalization.JapaneseLocale => new(
                "アップデートを確認",
                "アップデートを確認中…",
                "{0} に更新",
                "再起動して {0} に更新",
                "画面を再読み込みして {0} に更新",
                "ダウンロード中 {0}%",
                "アップデートをインストール中…",
                "最新バージョンです",
                "最新バージョン（{0}）を使用しています。",
                "現在アップデートを確認できません",
                "最新バージョンを取得できませんでした。しばらくしてから再度お試しください。\n公式リリースページから手動でダウンロードすることもできます。",
                "公式リリースページを開きますか？",
                "GitHub API の再試行可能日時：{0}",
                "更新ファイルの検証に失敗",
                "ダウンロードしたインストーラーが公式のチェックサムと一致しません。削除し、インストールは行いませんでした。後でもう一度試すか、GitHub から手動でダウンロードしてください。",
                "新しいバージョン {0} が利用可能です。クリックして変更内容を確認できます。",
                "新しいバージョン {0} のダウンロードが完了しました。クリックして再起動すると更新されます。"),
            NativeLocalization.KoreanLocale => new(
                "업데이트 확인",
                "업데이트 확인 중…",
                "{0}(으)로 업데이트",
                "다시 시작하여 {0}(으)로 업데이트",
                "화면을 새로 고쳐 {0}(으)로 업데이트",
                "다운로드 중 {0}%",
                "업데이트 설치 중…",
                "최신 버전입니다",
                "최신 버전({0})을 사용하고 있습니다.",
                "지금은 업데이트를 확인할 수 없습니다",
                "최신 버전을 가져오지 못했습니다. 잠시 후 다시 시도하세요.\n공식 릴리스 페이지에서 직접 다운로드할 수도 있습니다.",
                "공식 릴리스 페이지를 여시겠습니까?",
                "GitHub API 재시도 가능 시간: {0}",
                "업데이트 파일 검증 실패",
                "다운로드한 설치 파일이 공식 체크섬과 일치하지 않아 삭제했으며 설치하지 않았습니다. 나중에 다시 시도하거나 GitHub에서 직접 다운로드하세요.",
                "새 버전 {0}을(를) 사용할 수 있습니다. 클릭하여 변경 내용을 확인하세요.",
                "새 버전 {0} 다운로드가 끝났습니다. 클릭하여 다시 시작하면 업데이트됩니다."),
            // The words are upstream's; this fork's tray downloads in the
            // background and restarts, where upstream's asks first, so the
            // lines for those two steps are this fork's own.
            NativeLocalization.FrenchLocale => new(
                "Rechercher des mises à jour",
                "Recherche de mises à jour…",
                "Mettre à jour vers {0}",
                "Redémarrer pour mettre à jour vers {0}",
                "Actualiser l’interface pour passer à la version {0}",
                "Téléchargement {0} %",
                "Installation de la mise à jour…",
                "Vous êtes à jour",
                "Vous utilisez la dernière version ({0}).",
                "Impossible de vérifier les mises à jour pour le moment",
                "Impossible de récupérer la dernière version. Veuillez réessayer plus tard.\nVous pouvez aussi télécharger manuellement depuis la page officielle des versions.",
                "Ouvrir la page officielle des versions maintenant ?",
                "L'API GitHub pourra être sollicitée après : {0}",
                "Échec de la vérification de mise à jour",
                "L'installateur téléchargé ne correspond pas à la somme de contrôle officielle. Il a été supprimé et rien n'a été installé. Réessayez plus tard ou téléchargez manuellement depuis GitHub.",
                "La version {0} est disponible. Cliquez pour voir les nouveautés.",
                "La version {0} est téléchargée. Cliquez pour redémarrer et installer la mise à jour."),
            _ => new(
                "Check for Updates",
                "Checking for updates…",
                "Update to {0}",
                "Restart to update to {0}",
                "Refresh the dashboard to update to {0}",
                "Downloading {0}%",
                "Installing update…",
                "You're up to date",
                "You're on the latest version ({0}).",
                "Couldn't check for updates right now",
                "Couldn't get the latest version. Please try again later.\nYou can also try downloading manually from the official release page.",
                "Open the official release page now?",
                "GitHub API can be retried after: {0}",
                "Update verification failed",
                "The downloaded installer didn't match the official checksum. It was deleted and nothing was installed. Try again later or download manually from GitHub.",
                "Version {0} is available. Click to see what's new.",
                "Version {0} is downloaded. Click to restart and update."),
        };
    }
}
