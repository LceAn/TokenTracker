using System.Globalization;
using System.Text.Json;

namespace TokenTrackerWin;

// Project only known, numeric limits into the dashboard and the tray. Account
// names, provider diagnostics and authorization details stay out of this snapshot.
internal sealed class TrayLimitMonitor
{
    internal readonly record struct Window(string Provider, string Field, string Label);
    internal readonly record struct Reading(double Used, DateTimeOffset? Reset);
    internal readonly record struct Reset(string Label, bool NearLimit);

    private static readonly Dictionary<string, Window> Sources = new(StringComparer.Ordinal) {
        ["claude5h"] = new("claude", "five_hour", "Claude 5h"),
        ["claude7d"] = new("claude", "seven_day", "Claude 7d"),
        ["codex5h"] = new("codex", "primary_window", "Codex 5h"),
        ["codex7d"] = new("codex", "secondary_window", "Codex 7d"),
        ["codexCredits"] = new("codex", "credit_window", "Codex Credits"),
        ["codexSpark5h"] = new("codex", "spark_primary_window", "Spark 5h"),
        ["codexSpark7d"] = new("codex", "spark_secondary_window", "Spark 7d"),
        ["cursorPlan"] = new("cursor", "primary_window", "Cursor Plan"),
        ["cursorAuto"] = new("cursor", "secondary_window", "Cursor Auto"),
        ["cursorAPI"] = new("cursor", "tertiary_window", "Cursor API"),
        ["geminiPro"] = new("gemini", "primary_window", "Gemini Pro"),
        ["geminiFlash"] = new("gemini", "secondary_window", "Gemini Flash"),
        ["geminiLite"] = new("gemini", "tertiary_window", "Gemini Lite"),
        ["kimiWeekly"] = new("kimi", "primary_window", "Kimi 7d"),
        ["kimi5h"] = new("kimi", "secondary_window", "Kimi 5h"),
        ["kimiTotal"] = new("kimi", "tertiary_window", "Kimi Month"),
        ["kiroMonth"] = new("kiro", "primary_window", "Kiro Month"),
        ["kiroBonus"] = new("kiro", "secondary_window", "Kiro Bonus"),
        ["copilotPremium"] = new("copilot", "primary_window", "Copilot Premium"),
        ["copilotChat"] = new("copilot", "secondary_window", "Copilot Chat"),
        ["antigravityClaude5h"] = new("antigravity", "secondary_window", "Ag Claude 5h"),
        ["antigravityClaudeWeekly"] = new("antigravity", "primary_window", "Ag Claude 7d"),
        ["antigravityGemini5h"] = new("antigravity", "quaternary_window", "Ag Gemini 5h"),
        ["antigravityGeminiWeekly"] = new("antigravity", "tertiary_window", "Ag Gemini 7d"),
    };

    public static bool IsLimit(string? key) => key is not null && Sources.ContainsKey(key);
    public static string Label(string key) => Sources.TryGetValue(key, out var entry) ? entry.Label : "";
    private readonly Dictionary<string, Reading> _observed = new();
    public Dictionary<string, string> Values { get; } = new();

    public void Clear()
    {
        Values.Clear();
        _observed.Clear();
    }

    public IReadOnlyList<Reset> Update(string json, DateTimeOffset now)
    {
        Values.Clear();
        var changes = new List<Reset>();
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return changes;
            foreach (var (id, spec) in Sources)
            {
                if (!doc.RootElement.TryGetProperty(spec.Provider, out var provider)
                    || provider.ValueKind != JsonValueKind.Object || !Flag(provider, "configured"))
                {
                    _observed.Remove(id);
                    continue;
                }
                if (Flag(provider, "cached") || Flag(provider, "stale")
                    || (provider.TryGetProperty("provenance", out var provenance) && Flag(provenance, "stale"))
                    || (provider.TryGetProperty("error", out var error) && error.ValueKind is not
                        (JsonValueKind.False or JsonValueKind.Null) && error.ToString().Length != 0)
                    || !provider.TryGetProperty(spec.Field, out var window) || window.ValueKind != JsonValueKind.Object)
                    continue;
                var claude = spec.Provider == "claude";
                if (!window.TryGetProperty(claude ? "utilization" : "used_percent", out var value)
                    || value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var used)
                    || !double.IsFinite(used) || used < 0) continue;
                var reset = window.TryGetProperty(claude ? "resets_at" : "reset_at", out var stamp) ? ParseTime(stamp) : null;
                if (reset is not null && reset <= now) continue;
                double left = Math.Clamp(100 - used, 0, 100);
                Values[id] = left is > 0 and < 1 ? "<1%" : Math.Round(left, MidpointRounding.AwayFromZero).ToString(CultureInfo.InvariantCulture) + "%";

                // A lower reading alone can mean an account change or calibration.
                // Require the previous deadline to pass and a new one to be in effect.
                if (_observed.TryGetValue(id, out var before) && before.Reset is { } due && due <= now
                    && now - due < TimeSpan.FromMinutes(15) && reset > now && used < before.Used)
                    changes.Add(new Reset(spec.Label, before.Used >= 80));
                _observed[id] = new(used, reset);
            }
        }
        catch (JsonException) { Values.Clear(); }
        return changes;
    }

    private static bool Flag(JsonElement item, string name) => item.ValueKind == JsonValueKind.Object
        && item.TryGetProperty(name, out var flag) && flag.ValueKind == JsonValueKind.True;

    private static DateTimeOffset? ParseTime(JsonElement stamp)
    {
        if (stamp.ValueKind == JsonValueKind.String && DateTimeOffset.TryParse(stamp.GetString(),
            CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var parsed)) return parsed;
        if (stamp.ValueKind != JsonValueKind.Number || !stamp.TryGetInt64(out var timestamp) || timestamp <= 0) return null;
        if (timestamp < 100_000_000_000L) return DateTimeOffset.FromUnixTimeSeconds(timestamp);
        return timestamp <= 253402300799999L ? DateTimeOffset.FromUnixTimeMilliseconds(timestamp) : null;
    }

    public static string Notification(string locale, IEnumerable<Reset> changes)
    {
        var names = string.Join(" · ", changes.Select(c => c.Label));
        return locale switch {
            "zh-CN" => names + " 限额已重置",
            "zh-TW" => names + " 額度已重設",
            "ja" => names + " の上限がリセットされました",
            "ko" => names + " 한도가 초기화되었습니다",
            "de" => names + " – Kontingent zurückgesetzt",
            "fr" => names + " – quota réinitialisé",
            _ => names + " — quota reset",
        };
    }
}
