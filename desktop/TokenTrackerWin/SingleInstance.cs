using System.IO;
using System.IO.Pipes;

namespace TokenTrackerWin;

/// <summary>
/// Single-instance activation and deep-link forwarding. Subsequent manual launches
/// bring the dashboard forward; <c>tokentracker://</c> links retain their own handler;
/// a launch with <c>--quit</c> asks the live instance to leave, for the installer.
/// </summary>
internal static class SingleInstance
{
    private const string PipeName = "TokenTracker.Windows.Tray.DeepLink";
    public const string ActivateMessage = "activate";
    // The installer's request (installer\TokenTracker.iss): the tray quits the
    // way it does from its own menu, saving its state, instead of being ended
    // by the Restart Manager. Any process of this user could already end the
    // app; this only makes it orderly.
    public const string QuitArgument = "--quit";
    public const string QuitMessage = "quit";

    /// <summary>
    /// Try to hand <paramref name="payload"/> to an already-running instance. Returns
    /// true if delivered (caller should then exit). Short timeout so a cold start where
    /// nobody is listening fails fast.
    /// </summary>
    public static bool TryForwardToPrimary(string payload)
    {
        try
        {
            using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.Out);
            client.Connect(1500);
            using var writer = new StreamWriter(client) { AutoFlush = true };
            writer.WriteLine(payload);
            return true;
        }
        catch { return false; }
    }

    /// <summary>
    /// Start listening (primary instance only). Handlers run on a thread-pool thread
    /// and must marshal to the UI thread themselves.
    /// </summary>
    public static void StartListener(Action onActivate, Action<string> onDeepLink, Action onQuit, CancellationToken token)
    {
        _ = Task.Run(async () =>
        {
            while (!token.IsCancellationRequested)
            {
                try
                {
                    using var server = new NamedPipeServerStream(
                        PipeName, PipeDirection.In, 1,
                        PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
                    await server.WaitForConnectionAsync(token);
                    using var reader = new StreamReader(server);
                    var line = await reader.ReadLineAsync();
                    if (line == ActivateMessage) onActivate();
                    else if (line == QuitMessage) onQuit();
                    else if (!string.IsNullOrWhiteSpace(line)) onDeepLink(line);
                }
                catch (OperationCanceledException) { break; }
                catch { /* drop this connection, keep listening */ }
            }
        }, token);
    }
}
