using System;
using System.IO;
using System.Threading;
using System.Windows;

namespace CorePulse;

public partial class App : System.Windows.Application
{
    private Mutex? _singleInstanceMutex;

    public static void LogError(string context, Exception ex)
    {
        try
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CorePulse");
            Directory.CreateDirectory(dir);
            File.AppendAllText(Path.Combine(dir, "error.log"), $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {context}: {ex}\n\n");
        }
        catch { }
    }

    protected override void OnStartup(StartupEventArgs e)
    {
        _singleInstanceMutex = new Mutex(true, "CorePulse_SingleInstance_v2", out bool isNew);
        if (!isNew)
        {
            Thread.Sleep(600);
            _singleInstanceMutex.Dispose();
            _singleInstanceMutex = new Mutex(true, "CorePulse_SingleInstance_v2", out isNew);
        }

        DispatcherUnhandledException += (_, args) =>
        {
            LogError("DispatcherUnhandledException", args.Exception);
            args.Handled = true;
        };

        AppDomain.CurrentDomain.UnhandledException += (_, args) =>
        {
            if (args.ExceptionObject is Exception ex) LogError("UnhandledException", ex);
        };

        base.OnStartup(e);
    }

    protected override void OnExit(ExitEventArgs e)
    {
        try { _singleInstanceMutex?.ReleaseMutex(); } catch { }
        _singleInstanceMutex?.Dispose();
        base.OnExit(e);
    }
}
