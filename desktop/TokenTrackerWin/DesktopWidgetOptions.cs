using System.Globalization;

namespace TokenTrackerWin;

/// <summary>Persistent choices shared by the dashboard, tray and the floating WebView.
/// The dashboard sends one field at a time. An old or malformed client cannot replace
/// the overlay position, chosen quota windows or another independent field.</summary>
internal sealed record DesktopWidgetOptions
{
    public string? Design { get; init; }
    public string? ClockDesign { get; init; }
    public string? FocusDesign { get; init; }
    public string? CalendarDesign { get; init; }

    private string? CurrentDesign => View switch {
        "clock" => ClockDesign,
        "focus" => FocusDesign,
        "calendar" => CalendarDesign,
        "quota" => Design,
        _ => null,
    };

    private DesktopWidgetOptions WithDesign(string? value) => View switch {
        "clock" => this with { ClockDesign = value },
        "focus" => this with { FocusDesign = value },
        "calendar" => this with { CalendarDesign = value },
        "quota" => this with { Design = value },
        _ => this,
    };
    public string View { get; init; } = "quota";
    public string Size { get; init; } = "standard";
    public string Surface { get; init; } = "glass";
    public string Theme { get; init; } = "auto";
    public string Period { get; init; } = "30";
    public string Primary { get; init; } = "tokens";
    public string Secondary { get; init; } = "cost";
    public bool Topmost { get; init; } = true;
    public bool Locked { get; init; }
    public bool TrayStats { get; init; } = true;
    public string TrayPrimary { get; init; } = "tokens";
    public string TraySecondary { get; init; } = "cost";
    public string TrayIcon { get; init; } = "auto";
    public bool TrayResetToast { get; init; }
    public bool TrayResetEffect { get; init; }
    public string TrayDesign { get; init; } = "symbol";
    public string TrayClick { get; init; } = "dashboard";

    private static bool Metric(string? value) =>
        value is "tokens" or "cost" or "conversations" or "week" or "month" or "average" or "active" or "totalTokens" or "totalCost" or "clock" or "date" || TrayLimitMonitor.IsLimit(value);
    private static bool Tone(string? value) => value is "auto" or "light" or "dark";
    private static bool Mode(string? value) => value is "quota" or "summary" or "heatmap" or "trend" or "models" or "activity" or "clock" or "calendar" or "focus";
    private static bool IsSize(string? value) => value is "compact" or "standard" or "wide" or "square";
    private static bool IsSurface(string? value) => value is "glass" or "solid" or "dunes" or "ocean";
    private static bool IsPeriod(string? value) => value is "7" or "30" or "90";

    // The shared widget parser in the two WebViews validates individual values.
    // The host stores one bounded string and never executes or injects this payload.
    private static bool SmallDesign(string? value) => value is { Length: > 0 and <= 1024 }
        && value[0] == '{' && value[^1] == '}' && !value.Any(char.IsControl);

    private static string SafeSecond(string primary, string? secondary) =>
        (Metric(secondary) || secondary == "none") && secondary != primary
            ? secondary! : primary == "cost" ? "tokens" : "cost";

    public DesktopWidgetOptions Normalize()
    {
        var primary = Metric(Primary) ? Primary : "tokens";
        var trayPrimary = Metric(TrayPrimary) ? TrayPrimary : "tokens";
        return this with {
            Design = SmallDesign(Design) ? Design : null,
            ClockDesign = SmallDesign(ClockDesign) ? ClockDesign : null,
            FocusDesign = SmallDesign(FocusDesign) ? FocusDesign : null,
            CalendarDesign = SmallDesign(CalendarDesign) ? CalendarDesign : null,
            View = Mode(View) ? View : "quota",
            Size = IsSize(Size) ? Size : "standard",
            Surface = IsSurface(Surface) ? Surface : "glass",
            Theme = Tone(Theme) ? Theme : "auto",
            Period = IsPeriod(Period) ? Period : "30",
            Primary = primary, Secondary = SafeSecond(primary, Secondary),
            TrayPrimary = trayPrimary, TraySecondary = SafeSecond(trayPrimary, TraySecondary),
            TrayIcon = Tone(TrayIcon) ? TrayIcon : "auto",
            TrayDesign = TrayDesign is "brand" or "bars" ? TrayDesign : "symbol",
            TrayClick = TrayClick == "widget" ? "widget" : "dashboard",
        };
    }

    public DesktopWidgetOptions Change(string key, object? value) => (key, value) switch {
        ("widgetDesign", string x) when x.Length == 0 || SmallDesign(x) => WithDesign(x.Length == 0 ? null : x),
        ("widgetView", string x) when Mode(x) => this with { View = x },
        ("widgetSize", string x) when IsSize(x) => this with { Size = x },
        ("widgetSurface", string x) when IsSurface(x) => this with { Surface = x },
        ("widgetTheme", string x) when Tone(x) => this with { Theme = x },
        ("widgetPeriod", string x) when IsPeriod(x) => this with { Period = x },
        ("widgetPrimary", string x) when Metric(x) => this with { Primary = x, Secondary = x == Secondary ? Primary : Secondary },
        ("widgetSecondary", string x) when (Metric(x) || x == "none") && x != Primary => this with { Secondary = x },
        ("widgetTopmost", bool x) => this with { Topmost = x },
        ("widgetLocked", bool x) => this with { Locked = x },
        ("trayResetToast", bool x) => this with { TrayResetToast = x },
        ("trayResetEffect", bool x) => this with { TrayResetEffect = x },
        ("trayDesign", "symbol" or "brand" or "bars") => this with { TrayDesign = (string)value },
        ("trayStats", bool x) => this with { TrayStats = x },
        ("trayPrimary", string x) when Metric(x) => this with { TrayPrimary = x, TraySecondary = x == TraySecondary ? TrayPrimary : TraySecondary },
        ("traySecondary", string x) when (Metric(x) || x == "none") && x != TrayPrimary => this with { TraySecondary = x },
        ("trayIcon", string x) when Tone(x) => this with { TrayIcon = x },
        ("trayClick", "widget" or "dashboard") => this with { TrayClick = (string)value },
        _ => this,
    };

    public (int Width, int Height) Dimensions(bool expanded) =>
        expanded ? (Size == "wide" ? 408 : 360, 340) : Size switch {
            "compact" => (280, 136),
            "wide" => (408, 184),
            "square" => (252, 252),
            _ => (320, View == "quota" ? 144 : 160),
        };

    private bool NeedsMetric(bool enabled, Func<string, bool> wants) =>
        (TrayStats && (wants(TrayPrimary) || wants(TraySecondary)))
        || (enabled && View == "summary" && (wants(Primary) || wants(Secondary)));

    public bool NeedsTotal(bool enabled) => NeedsMetric(enabled, id => id is "totalTokens" or "totalCost");

    // Avoid quota requests for a chart, and avoid rich usage requests for a quota or summary.
    public (bool Limits, bool Rich) Polling(bool enabled, bool petVisible) =>
        (petVisible || (enabled && View == "quota") || TrayResetToast || TrayResetEffect || NeedsMetric(enabled, TrayLimitMonitor.IsLimit),
         petVisible || (enabled && View is "heatmap" or "trend" or "models" or "activity"));

    public bool IsLight(bool systemLight) => Theme == "auto" ? systemLight : Theme == "light";
    public bool DarkGlyph(bool lightTaskbar) => TrayIcon == "auto" ? lightTaskbar : TrayIcon == "dark";

    public object Snapshot() => new {
        design = CurrentDesign, view = View, size = Size, surface = Surface, theme = Theme, period = Period,
        primary = Primary, secondary = Secondary, topmost = Topmost, locked = Locked,
        trayStats = TrayStats, trayPrimary = TrayPrimary, traySecondary = TraySecondary,
        trayIcon = TrayIcon, trayClick = TrayClick, trayDesign = TrayDesign,
        trayResetToast = TrayResetToast, trayResetEffect = TrayResetEffect,
    };

    public static object Usage(UsagePoller.UsageStats s, string symbol, decimal rate, bool chineseUnits, IReadOnlyDictionary<string, string>? limits = null)
    {
        string Tokens(long n) => UsagePoller.FormatTokens(n, chineseUnits);
        return new {
            tokens = Tokens(s.TodayTokens), cost = symbol + (s.TodayCostUsd * rate).ToString("0.00", CultureInfo.InvariantCulture),
            conversations = s.TodayConversations.ToString(CultureInfo.InvariantCulture),
            week = Tokens(s.Last7dTokens), month = Tokens(s.Last30dTokens), average = Tokens(s.Last30dAvgPerDay),
            active = s.Last7dActiveDays.ToString(CultureInfo.InvariantCulture),
            totalTokens = s.Total is { } t ? Tokens(t.Tokens) : null,
            totalCost = s.Total?.Cost is { } c ? symbol + (c * rate).ToString("0.00", CultureInfo.InvariantCulture) : null,
            limits,
            models = s.ModelsUnavailable ? null : s.TopModels?.Select(m => new { name = m.Name, percent = m.Percent, source = m.Source }).ToArray(),
            daily = s.Daily?.Select(d => new { day = d.Day, tokens = d.Tokens }).ToArray(),
        };
    }

    public string TrayReading(UsagePoller.UsageStats s, string locale, string today, string unit, string cost, bool chineseUnits, IReadOnlyDictionary<string, string>? limits = null, string? totalCost = null)
    {
        var labels = locale switch {
            "zh-CN" => ("会话", "近7天", "近30天", "日均", "活跃"),
            "zh-TW" => ("工作階段", "近7天", "近30天", "日均", "活躍"),
            "ja" => ("会話", "7日", "30日", "日平均", "活動日"),
            "ko" => ("대화", "7일", "30일", "일평균", "활동"),
            "fr" => ("Sessions", "7 j", "30 j", "Moy.", "Actif"),
            "de" => ("Sitzungen", "7 T", "30 T", "Ø", "Aktiv"),
            _ => ("Chats", "7d", "30d", "Avg.", "Active"),
        };
        string Count(long value) => UsagePoller.FormatTokens(value, chineseUnits);
        var totalLabel = locale switch {
            "zh-CN" => "累计", "zh-TW" => "累計", "ja" => "累計", "ko" => "전체", "de" => "Gesamt", _ => "Total",
        };
        string Format(string key) => key switch {
            "clock" => DateTime.Now.ToString("HH:mm", CultureInfo.CurrentCulture),
            "date" => DateTime.Now.ToString("d", CultureInfo.CurrentCulture),
            "totalTokens" => $"{totalLabel} {(s.Total is { } total ? Count(total.Tokens) : "—")} {unit}",
            "totalCost" => $"{totalLabel} {totalCost ?? "—"}",
            _ when TrayLimitMonitor.IsLimit(key) => $"{TrayLimitMonitor.Label(key)} {limits?.GetValueOrDefault(key) ?? "—"}",
            "tokens" => $"{today} {Count(s.TodayTokens)} {unit}",
            "cost" => $"{today} {cost}",
            "conversations" => $"{labels.Item1} {s.TodayConversations}",
            "week" => $"{labels.Item2} {Count(s.Last7dTokens)}",
            "month" => $"{labels.Item3} {Count(s.Last30dTokens)}",
            "average" => $"{labels.Item4} {Count(s.Last30dAvgPerDay)}",
            "active" => $"{labels.Item5} {s.Last7dActiveDays}/7",
            _ => "",
        };
        var primary = Format(TrayPrimary);
        var secondary = TrayPrimary == "tokens" && TraySecondary == "cost" ? cost : Format(TraySecondary);
        return secondary.Length == 0 ? primary : $"{primary} · {secondary}";
    }

    // Keep the first metric meaningful even on shells with a short tooltip limit.
    public static string Tooltip(string app, string? reading)
    {
        var text = string.IsNullOrWhiteSpace(reading) ? app : app + "\n" + reading;
        if (text.Length <= 63) return text;
        return text[..(char.IsHighSurrogate(text[61]) ? 61 : 62)] + "…";
    }
}
