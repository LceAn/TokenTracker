using System;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TokenTrackerWin;

/// <summary>
/// The update choices the dashboard keeps, read here so the tray behaves the
/// same way: how often it looks, whether it takes pre-releases, and where it
/// reads releases from. Stored beside the other native settings, so a choice
/// survives a restart even when the dashboard never opens.
/// </summary>
internal static class UpdateSettings
{
    public const string EnabledKey = "UpdateChecker.enabled";
    public const string IntervalKey = "UpdateChecker.intervalHours";
    public const string TrackKey = "UpdateChecker.track";
    public const string SourceKey = "UpdateChecker.source";

    private static readonly string SettingsPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "TokenTracker",
        "native-settings.json");

    public static bool IsEnabled() => ResolveEnabled(ReadSettings());
    public static int IntervalHours() => ResolveInterval(ReadSettings());
    public static string Track() => ResolveTrack(ReadSettings());
    public static string Source() => ResolveSource(ReadSettings());

    internal static bool ResolveEnabled(JsonObject? settings)
    {
        if (settings?[EnabledKey] is JsonValue value && value.TryGetValue<bool>(out var enabled))
            return enabled;
        return true;
    }

    /// <summary>0 means "at startup only", which turns the timer off.</summary>
    internal static int ResolveInterval(JsonObject? settings)
    {
        if (settings?[IntervalKey] is JsonValue value && value.TryGetValue<int>(out var hours)
            && hours is 0 or 6 or 12 or 24 or 168)
        {
            return hours;
        }
        return 6;
    }

    internal static string ResolveTrack(JsonObject? settings)
    {
        if (settings?[TrackKey] is JsonValue value && value.TryGetValue<string>(out var track)
            && (track == "beta" || track == "stable"))
        {
            return track;
        }
        return "stable";
    }

    internal static string ResolveSource(JsonObject? settings)
    {
        if (settings?[SourceKey] is JsonValue value && value.TryGetValue<string>(out var source)
            && (source == "auto" || source == "github" || source == "gitee"))
        {
            return source;
        }
        return "auto";
    }

    public static void SetEnabled(bool enabled) => Write(EnabledKey, enabled);

    public static void SetInterval(int hours)
    {
        if (hours is not (0 or 6 or 12 or 24 or 168)) return;
        Write(IntervalKey, hours);
    }

    public static void SetTrack(string track)
    {
        if (track is not ("beta" or "stable")) return;
        Write(TrackKey, track);
    }

    public static void SetSource(string source)
    {
        if (source is not ("auto" or "github" or "gitee")) return;
        Write(SourceKey, source);
    }

    private static JsonObject ReadSettings()
    {
        try
        {
            if (!File.Exists(SettingsPath)) return new JsonObject();
            return JsonNode.Parse(File.ReadAllText(SettingsPath)) as JsonObject ?? new JsonObject();
        }
        catch
        {
            return new JsonObject();
        }
    }

    private static void Write(string key, JsonNode value)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(SettingsPath)!);
            var settings = ReadSettings();
            settings[key] = value;
            File.WriteAllText(SettingsPath, settings.ToJsonString());
        }
        catch
        {
            // Preferences are best effort; the defaults stay in force.
        }
    }
}
