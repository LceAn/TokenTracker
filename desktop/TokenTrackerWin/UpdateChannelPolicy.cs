using System.IO;
using System.Text.Json.Nodes;

namespace TokenTrackerWin;

/// <summary>
/// Persists the user's update channel choice alongside the other native
/// settings. A missing or unreadable value means "follow the channel this build
/// came from": a fork build keeps following the fork, and an official build
/// keeps its historical behaviour, until the user picks something else.
/// The custom channel is two entries: the id, and the repository it names.
/// </summary>
internal static class UpdateChannelPolicy
{
    public const string ChannelKey = "UpdateChecker.updateChannel";
    public const string CustomRepoKey = "UpdateChecker.updateChannelRepo";

    private static readonly string SettingsPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "TokenTracker",
        "native-settings.json");

    /// <summary>The channel to follow: the stored choice when it is valid, otherwise <paramref name="defaultChannel"/>.</summary>
    public static UpdateChannel GetSelected(UpdateChannel defaultChannel)
        => ResolveSelected(ReadSettings(), defaultChannel);

    /// <summary>
    /// The repository stored for the custom channel, as <c>owner/repo</c>, or
    /// null when none usable is stored.
    /// </summary>
    public static string? GetCustomRepo()
    {
        var stored = ReadSettings()[CustomRepoKey] is JsonValue value && value.TryGetValue<string>(out var repo) ? repo : null;
        return UpdateChannel.TryNormalizeCustomRepo(stored, out var ownerRepo) ? ownerRepo : null;
    }

    internal static UpdateChannel ResolveSelected(JsonObject? settings, UpdateChannel defaultChannel)
    {
        var customRepo = settings?[CustomRepoKey] is JsonValue repo && repo.TryGetValue<string>(out var stored) ? stored : null;
        if (settings?[ChannelKey] is JsonValue value
            && value.TryGetValue<string>(out var id)
            && UpdateChannel.TryFromId(id, customRepo, out var channel))
        {
            return channel;
        }

        // A "custom" id with no usable repository lands here too: the choice
        // falls back to this build's own channel rather than to a guess.
        return defaultChannel;
    }

    public static void SetSelected(UpdateChannel channel)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(SettingsPath)!);
            var settings = ReadSettings();
            settings[ChannelKey] = channel.Id;
            if (channel.IsCustom) settings[CustomRepoKey] = channel.OwnerRepo;
            File.WriteAllText(SettingsPath, settings.ToJsonString());
        }
        catch
        {
            // Preferences are best effort. A failed write leaves the default
            // channel in place for the next launch.
        }
    }

    /// <summary>
    /// Remember the repository the custom channel names, without following it
    /// yet: the dashboard sends this before it sends the channel id. What cannot
    /// be read as a repository clears it.
    /// </summary>
    public static void SetCustomRepo(string? input)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(SettingsPath)!);
            var settings = ReadSettings();
            if (UpdateChannel.TryNormalizeCustomRepo(input, out var ownerRepo)) settings[CustomRepoKey] = ownerRepo;
            else settings.Remove(CustomRepoKey);
            File.WriteAllText(SettingsPath, settings.ToJsonString());
        }
        catch
        {
            // As above.
        }
    }

    private static JsonObject ReadSettings()
    {
        try
        {
            if (!File.Exists(SettingsPath)) return new JsonObject();
            return JsonNode.Parse(File.ReadAllText(SettingsPath))?.AsObject() ?? new JsonObject();
        }
        catch
        {
            return new JsonObject();
        }
    }
}
