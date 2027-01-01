using System.Text.Json;
using TokenTrackerWin;
using Xunit;

namespace TokenTrackerWin.Tests;

public class DesktopWidgetTests
{
    [Fact]
    public void UpgradePreservesOldWindowAndQuotaSelection()
    {
        var prior = QuotaWidgetSettings.Parse("""{"Enabled":true,"X":-334,"Y":12,"Selected":["first","first","next","extra"]}""");
        Assert.True(prior.Enabled);
        Assert.Equal(-334, prior.X);
        Assert.Equal(12, prior.Y);
        Assert.Equal(new[] { "first", "next" }, prior.Selected);
        Assert.Equal("quota", prior.Options.View);
        Assert.Equal((320, 144), prior.Options.Dimensions(false));
        Assert.True(prior.Options.Topmost);
    }

    [Fact]
    public void InvalidStoredFieldsFallBackWithoutDiscardingOthers()
    {
        var state = QuotaWidgetSettings.Parse("""{"X":12,"Options":{"View":"file","Theme":"fake","Size":null,"Primary":"week","Secondary":"week","Period":"999","TrayIcon":"fake","TrayStats":false,"Locked":true}}""");
        Assert.Equal(12, state.X);
        Assert.Equal("quota", state.Options.View);
        Assert.Equal("auto", state.Options.TrayIcon);
        Assert.Equal("auto", state.Options.Theme);
        Assert.Equal("standard", state.Options.Size);
        Assert.Equal("30", state.Options.Period);
        Assert.Equal("week", state.Options.Primary);
        Assert.Equal("cost", state.Options.Secondary);
        Assert.False(state.Options.TrayStats);
        Assert.True(state.Options.Locked);
    }

    [Theory]
    [InlineData("widgetView", "unknown")]
    [InlineData("widgetPeriod", 7)]
    [InlineData("widgetSize", "small")]
    [InlineData("widgetLocked", "true")]
    [InlineData("trayClick", "launch")]
    [InlineData("trayPrimary", "none")]
    [InlineData("traySecondary", "tokens")]
    [InlineData("widgetX", 122)]
    [InlineData("widgetSelected", "id")]
    public void BridgeRejectsUnsupportedKeysAndValues(string key, object value)
    {
        var settings = new DesktopWidgetOptions();
        Assert.Same(settings, settings.Change(key, value));
    }

    [Fact]
    public void FieldUpdatesRoundTripWithoutCouplingTheTrayAndOverlay()
    {
        var prefs = new DesktopWidgetOptions()
            .Change("widgetView", "activity").Change("widgetSurface", "ocean").Change("widgetSize", "compact")
            .Change("widgetLocked", true).Change("widgetTopmost", false).Change("widgetTheme", "dark")
            .Change("widgetPeriod", "7").Change("widgetPrimary", "cost")
            .Change("trayPrimary", "week").Change("traySecondary", "none").Change("trayStats", false)
            .Change("trayClick", "widget").Change("trayIcon", "light");
        Assert.Equal((280, 136), prefs.Dimensions(false));
        Assert.Equal((360, 340), prefs.Dimensions(true));
        Assert.Equal((408, 184), prefs.Change("widgetSize", "wide").Dimensions(false));
        Assert.Equal("tokens", prefs.Secondary);
        Assert.Equal("week", prefs.TrayPrimary);
        Assert.Equal("none", prefs.TraySecondary);
        Assert.Equal("cost", prefs.Primary);
        Assert.False(prefs.IsLight(true));
        Assert.False(prefs.DarkGlyph(true));
        Assert.False(prefs.Topmost);
        Assert.True(prefs.Locked);
        Assert.Equal("widget", prefs.TrayClick);
        Assert.Equal("7", prefs.Period);
        var json = JsonSerializer.Serialize(new QuotaWidgetSettings { Options = prefs });
        Assert.Equal(prefs, QuotaWidgetSettings.Parse(json).Options);
        using var bridge = JsonDocument.Parse(JsonSerializer.Serialize(prefs.Snapshot()));
        Assert.Equal("activity", bridge.RootElement.GetProperty("view").GetString());
        Assert.Equal("ocean", bridge.RootElement.GetProperty("surface").GetString());
        Assert.False(bridge.RootElement.GetProperty("trayStats").GetBoolean());
    }

    [Theory]
    [InlineData("quota", true, false)]
    [InlineData("summary", false, false)]
    [InlineData("trend", false, true)]
    [InlineData("heatmap", false, true)]
    [InlineData("models", false, true)]
    [InlineData("activity", false, true)]
    public void FetchesOnlyRequiredDataAndSharesThePetPoller(string mode, bool quota, bool rich)
    {
        var prefs = new DesktopWidgetOptions().Change("widgetView", mode);
        Assert.Equal((quota, rich), prefs.Polling(true, false));
        Assert.Equal((false, false), prefs.Polling(false, false));
        Assert.Equal((true, true), prefs.Polling(true, true));
        Assert.Equal((true, true), prefs.Polling(false, true));
    }

    [Fact]
    public void DailyProjectionSortsAndDeduplicatesWhileKeepingBillableSemantics()
    {
        using var json = JsonDocument.Parse("""
        {"weeks":[[{"day":"2026-11-03","total_tokens":-1},{"day":"2026-11-02","total_tokens":4,"models":{"private-name":1}},null],
                   [{"day":"2026-11-01","total_tokens":11,"billable_total_tokens":3},{"day":"2026-11-02","billable_total_tokens":0,"total_tokens":8},
                    {"day":"bad","total_tokens":123}]]}
        """);
        var data = UsagePoller.WidgetDays(json.RootElement)!;
        Assert.Equal(new long[] { 3, 8, 0 }, data.Select(d => d.Tokens));
        Assert.DoesNotContain("private-name", JsonSerializer.Serialize(data));
        using var missing = JsonDocument.Parse("{}");
        Assert.Null(UsagePoller.WidgetDays(missing.RootElement));
    }

    [Fact]
    public void NativeReadingUsesTheChosenCurrencyAndDimensions()
    {
        var stats = new UsagePoller.UsageStats(100, 1.5m, 3, 420, 5, 1100, 92, 3, 8, []);
        var options = new DesktopWidgetOptions();
        var text = options.TrayReading(stats, "zh-CN", "今天", "tokens", "€3.00", false);
        Assert.Contains("€3.00", text);
        Assert.Contains("100", text);
        text = options.Change("trayPrimary", "active").Change("traySecondary", "conversations")
            .TrayReading(stats, "en", "Today", "tokens", "€3.00", false);
        Assert.Equal("Active 5/7 · Chats 3", text);
        using var data = JsonDocument.Parse(JsonSerializer.Serialize(DesktopWidgetOptions.Usage(stats, "€", 2, false)));
        Assert.Equal("€3.00", data.RootElement.GetProperty("cost").GetString());
        Assert.Equal(JsonValueKind.Null, data.RootElement.GetProperty("daily").ValueKind);
        Assert.Equal(JsonValueKind.Null, data.RootElement.GetProperty("models").ValueKind);
        Assert.Equal("App", DesktopWidgetOptions.Tooltip("App", null));
        var tip = DesktopWidgetOptions.Tooltip("App", new string('a', 57) + "🟠🟠🟠");
        Assert.InRange(tip.Length, 1, 63);
        Assert.False(char.IsHighSurrogate(tip[^2]));
    }

    [Fact]
    public void LimitSlotsUseOnlyWhitelistedFieldsAndKeepStaleDataOut()
    {
        var monitor = new TrayLimitMonitor();
        var now = DateTimeOffset.Parse("2026-07-01T00:00:00Z");
        var first = monitor.Update("""
            {"claude":{"configured":true,"five_hour":{"utilization":83,"resets_at":"2026-07-01T00:01:00Z"}},
             "codex":{"configured":true,"primary_window":{"used_percent":99.8}},
             "cursor":{"configured":true,"cached":true,"primary_window":{"used_percent":20}},
             "kiro":{"configured":false,"secondary_window":{"used_percent":20}}}
            """, now);
        Assert.Empty(first);
        Assert.Equal(2, monitor.Values.Count);
        Assert.Equal("17%", monitor.Values["claude5h"]);
        Assert.Equal("<1%", monitor.Values["codex5h"]);
        var after = """
            {"claude":{"configured":true,"five_hour":{"utilization":1,"resets_at":"2026-07-01T05:01:00Z"}}}
            """;
        var changed = Assert.Single(monitor.Update(after, now.AddMinutes(2)));
        Assert.True(changed.NearLimit);
        Assert.Empty(monitor.Update(after, now.AddMinutes(3)));
        Assert.Empty(monitor.Update("bad", now));
        Assert.Empty(monitor.Values);
    }

    [Fact]
    public void LimitDropsAloneDoNotImplyAReset()
    {
        var monitor = new TrayLimitMonitor();
        var now = DateTimeOffset.FromUnixTimeSeconds(1782864000);
        monitor.Update("""{"codex":{"configured":true,"primary_window":{"used_percent":95,"reset_at":1782865000}}}""",now);
        Assert.Empty(monitor.Update("""{"codex":{"configured":true,"primary_window":{"used_percent":1,"reset_at":1782867000000}}}""",now));
        Assert.Equal("99%", monitor.Values["codex5h"]);
        monitor.Clear();
        Assert.Empty(monitor.Values);
    }

    [Fact]
    public void ExtraPollsAreGatedByVisibleSlotsAndNotificationPreferences()
    {
        var options = new DesktopWidgetOptions();
        Assert.False(options.NeedsTotal(false));
        Assert.False(options.Polling(false, false).Limits);
        options = options.Change("traySecondary", "kiroMonth").Change("trayPrimary", "totalCost");
        Assert.True(options.Polling(false, false).Limits);
        Assert.True(options.NeedsTotal(false));
        options = options.Change("trayStats", false);
        Assert.False(options.Polling(false, false).Limits);
        Assert.False(options.NeedsTotal(false));
        Assert.True(options.Change("trayResetEffect", true).Polling(false, false).Limits);
        Assert.True(options.Change("trayResetToast", true).Polling(false, false).Limits);
        options = options.Change("widgetView", "summary").Change("widgetPrimary", "totalTokens")
            .Change("widgetSecondary", "geminiLite");
        Assert.True(options.NeedsTotal(true));
        Assert.True(options.Polling(true, false).Limits);
        Assert.False(options.Polling(false, false).Limits);
        Assert.Equal("2024-07-01", UsagePoller.TotalStart("2026-07-21"));
        Assert.Equal("brand", options.Change("trayDesign", "brand").TrayDesign);
        Assert.Equal(options, options.Change("trayDesign", "unknown"));
        Assert.Equal(options, options.Change("trayPrimary", "unknown"));
    }

    [Fact]
    public void WorkshopDesignsAreBoundedAndKeptPerWidget()
    {
        var settings = new DesktopWidgetOptions()
            .Change("widgetSize", "square").Change("widgetView", "clock").Change("widgetDesign", """{"seconds":true}""")
            .Change("widgetView", "focus").Change("widgetDesign", """{"minutes":20}""").Normalize();
        Assert.Equal((252, 252), settings.Dimensions(false));
        Assert.Equal("""{"seconds":true}""", settings.ClockDesign);
        Assert.Equal("""{"minutes":20}""", settings.FocusDesign);
        Assert.Null(settings.Design);
        Assert.Equal(settings, settings.Change("widgetDesign", "{" + new string('a', 2048) + "}"));
        Assert.Null(settings.Change("widgetDesign", "").FocusDesign);
    }
}
