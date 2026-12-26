using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Shell;
using CorePulse.Telemetry;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using Forms = System.Windows.Forms;

namespace CorePulse;

public partial class MainWindow : Window
{
    private const string VirtualHost = "app.corepulse";
    private const string AutoStartRegKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Run";
    private const string AutoStartAppName = "CorePulse";
    private static readonly string SettingsPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CorePulse", "settings.json");

    private sealed class AppSettings
    {
        public int? MonitorIndex { get; set; }
    }

    private TelemetryEngine? _engine;
    private readonly CancellationTokenSource _cts = new();
    private readonly JsonSerializerOptions _jsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false
    };

    private Forms.NotifyIcon? _trayIcon;
    private int _currentMonitorIdx;
    private bool _isExiting;
    private bool _isFullscreen;
    private bool _webReady;
    private string _pendingMode = "live";

    [DllImport("user32.dll")]
    private static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    public MainWindow()
    {
        InitializeComponent();

        // Restore last used monitor (or CLI --monitor=N), falling back to Primary or Secondary cleanly
        var screens = Forms.Screen.AllScreens;
        int defaultIdx = Array.FindIndex(screens, s => !s.Primary);
        if (defaultIdx < 0) defaultIdx = 0;

        int? savedIdx = LoadSavedMonitorIndex();
        int? cliIdx = ParseMonitorArg();
        int chosen = cliIdx ?? savedIdx ?? defaultIdx;
        if (chosen < 0 || chosen >= screens.Length) chosen = 0;
        _currentMonitorIdx = chosen;

        var initialArea = screens.Length > 0 ? screens[_currentMonitorIdx].WorkingArea : new Rectangle(0, 0, 1280, 720);
        WindowStartupLocation = WindowStartupLocation.Manual;
        Left = initialArea.X;
        Top = initialArea.Y;
        Width = initialArea.Width;
        Height = initialArea.Height;

        WindowChrome.SetWindowChrome(this, new WindowChrome
        {
            CaptionHeight = 0,
            CornerRadius = new CornerRadius(0),
            GlassFrameThickness = new Thickness(0),
            ResizeBorderThickness = new Thickness(6),
            UseAeroCaptionButtons = false
        });

        SetupSystemTray();
    }

    private static int? ParseMonitorArg()
    {
        try
        {
            foreach (var arg in Environment.GetCommandLineArgs())
            {
                if (arg.Equals("--monitor=primary", StringComparison.OrdinalIgnoreCase))
                {
                    int pi = Array.FindIndex(Forms.Screen.AllScreens, s => s.Primary);
                    return pi >= 0 ? pi : 0;
                }
                if (arg.StartsWith("--monitor=", StringComparison.OrdinalIgnoreCase) &&
                    int.TryParse(arg["--monitor=".Length..], out int idx))
                {
                    return idx;
                }
            }
        }
        catch { }
        return null;
    }

    private static int? LoadSavedMonitorIndex()
    {
        try
        {
            if (!File.Exists(SettingsPath)) return null;
            var s = JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(SettingsPath));
            return s?.MonitorIndex;
        }
        catch { return null; }
    }

    private static void SaveMonitorIndex(int index)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(SettingsPath)!);
            File.WriteAllText(SettingsPath, JsonSerializer.Serialize(new AppSettings { MonitorIndex = index }));
        }
        catch { }
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        MoveToMonitor(_currentMonitorIdx, fullscreen: false);
        Activate();

        // Start heavy hardware/ETW telemetry engine asynchronously off the UI thread so the window opens instantly!
        _ = Task.Run(() =>
        {
            try
            {
                var eng = new TelemetryEngine { Mode = _pendingMode };
                eng.Start();
                _engine = eng;
                StartTelemetryLoop();
            }
            catch (Exception ex)
            {
                App.LogError("TelemetryEngineInit", ex);
            }
        });

        await InitWebViewAsync();
    }

    private async Task InitWebViewAsync()
    {
        try
        {
            string userData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "CorePulse", "WebView2Data");
            Directory.CreateDirectory(userData);

            var env = await CoreWebView2Environment.CreateAsync(null, userData, new CoreWebView2EnvironmentOptions
            {
                AdditionalBrowserArguments = "--enable-gpu-rasterization --enable-webgl --ignore-gpu-blocklist --disable-background-timer-throttling --disable-renderer-backgrounding"
            });

            await WebView.EnsureCoreWebView2Async(env);

            var core = WebView.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreDevToolsEnabled = true;

            string wwwroot = ResolveWwwRoot();
            core.SetVirtualHostNameToFolderMapping(
                VirtualHost, wwwroot, CoreWebView2HostResourceAccessKind.Allow);

            core.WebMessageReceived += OnWebMessageReceived;
            core.NavigationCompleted += (_, _) =>
            {
                _webReady = true;
                PushImmediateSnapshot();
            };

            core.Navigate($"https://{VirtualHost}/index.html");
        }
        catch (Exception ex)
        {
            App.LogError("InitWebViewAsync", ex);
            System.Windows.MessageBox.Show(
                $"WebView2 initialization failed: {ex.Message}",
                "CorePulse", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private static string ResolveWwwRoot()
    {
        string baseDir = AppContext.BaseDirectory;
        string candidate = Path.Combine(baseDir, "wwwroot");
        if (Directory.Exists(candidate)) return candidate;

        var dir = new DirectoryInfo(baseDir);
        for (int i = 0; i < 5 && dir != null; i++)
        {
            string test = Path.Combine(dir.FullName, "wwwroot");
            if (Directory.Exists(test)) return test;
            dir = dir.Parent;
        }
        return candidate;
    }

    private void StartTelemetryLoop()
    {
        Task.Run(async () =>
        {
            while (!_cts.IsCancellationRequested)
            {
                try
                {
                    var eng = _engine;
                    if (_webReady && eng != null)
                    {
                        var snap = eng.Collect(GetMonitorList(), _currentMonitorIdx, IsAutoStartEnabled());
                        string json = JsonSerializer.Serialize(snap, _jsonOpts);
                        _ = Dispatcher.BeginInvoke(() =>
                        {
                            try { WebView.CoreWebView2?.PostWebMessageAsJson(json); } catch { }
                        });
                    }
                }
                catch (Exception ex)
                {
                    App.LogError("TelemetryLoop", ex);
                }

                try { await Task.Delay(1000, _cts.Token); } catch { break; }
            }
        }, _cts.Token);
    }

    private void PushImmediateSnapshot()
    {
        Task.Run(() =>
        {
            try
            {
                var eng = _engine;
                if (eng == null) return;
                var snap = eng.Collect(GetMonitorList(), _currentMonitorIdx, IsAutoStartEnabled());
                string json = JsonSerializer.Serialize(snap, _jsonOpts);
                _ = Dispatcher.BeginInvoke(() =>
                {
                    try { WebView.CoreWebView2?.PostWebMessageAsJson(json); } catch { }
                });
            }
            catch { }
        });
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            string action = root.TryGetProperty("action", out var act) ? act.GetString() ?? "" : "";

            switch (action)
            {
                case "setMode":
                    string mode = root.TryGetProperty("mode", out var m) ? m.GetString() ?? "live" : "live";
                    _pendingMode = mode == "demo" ? "demo" : "live";
                    if (_engine != null) _engine.Mode = _pendingMode;
                    PushImmediateSnapshot();
                    break;

                case "windowDrag":
                    if (WindowState == WindowState.Maximized) WindowState = WindowState.Normal;
                    var hwnd = new WindowInteropHelper(this).Handle;
                    ReleaseCapture();
                    SendMessage(hwnd, 0xA1, (IntPtr)2, IntPtr.Zero);
                    break;

                case "windowMinimize":
                    WindowState = WindowState.Minimized;
                    break;

                case "windowMaximize":
                    ToggleFullscreenOrMaximize();
                    break;

                case "windowTray":
                    Hide();
                    break;

                case "windowClose":
                    ExitApplication();
                    break;

                case "moveToMonitor":
                    if (root.TryGetProperty("index", out var idxEl))
                    {
                        MoveToMonitor(idxEl.GetInt32(), _isFullscreen);
                        PushImmediateSnapshot();
                    }
                    break;

                case "toggleFullscreen":
                    ToggleFullscreenOrMaximize();
                    break;

                case "toggleAutostart":
                    SetAutoStart(!IsAutoStartEnabled());
                    PushImmediateSnapshot();
                    break;

                case "restartAsAdmin":
                    RestartElevated();
                    break;

                case "openFileLocation":
                    if (root.TryGetProperty("path", out var pathEl))
                    {
                        string p = pathEl.GetString() ?? "";
                        if (!string.IsNullOrWhiteSpace(p) && File.Exists(p))
                        {
                            Process.Start(new ProcessStartInfo("explorer.exe", $"/select,\"{p}\"") { UseShellExecute = true });
                        }
                    }
                    break;

                case "killProcess":
                    if (root.TryGetProperty("name", out var nameEl))
                    {
                        string procName = nameEl.GetString() ?? "";
                        if (!string.IsNullOrWhiteSpace(procName) && !procName.Equals("CorePulse", StringComparison.OrdinalIgnoreCase))
                        {
                            foreach (var proc in Process.GetProcessesByName(procName))
                            {
                                try { proc.Kill(true); } catch { }
                                finally { proc.Dispose(); }
                            }
                            PushImmediateSnapshot();
                        }
                    }
                    break;

                case "copyText":
                    if (root.TryGetProperty("text", out var txtEl))
                    {
                        string txt = txtEl.GetString() ?? "";
                        if (!string.IsNullOrEmpty(txt)) System.Windows.Clipboard.SetText(txt);
                    }
                    break;
            }
        }
        catch (Exception ex)
        {
            App.LogError("OnWebMessageReceived", ex);
        }
    }

    private List<MonitorInfoDto> GetMonitorList()
    {
        var screens = Forms.Screen.AllScreens;
        var list = new List<MonitorInfoDto>(screens.Length);
        for (int i = 0; i < screens.Length; i++)
        {
            var s = screens[i];
            list.Add(new MonitorInfoDto
            {
                Index = i,
                Name = s.Primary ? $"Monitor {i + 1} (Primary)" : $"Monitor {i + 1}",
                Width = s.Bounds.Width,
                Height = s.Bounds.Height,
                Primary = s.Primary
            });
        }
        return list;
    }

    private void MoveToMonitor(int index, bool fullscreen)
    {
        var screens = Forms.Screen.AllScreens;
        if (screens.Length == 0) return;
        if (index < 0 || index >= screens.Length) index = 0;
        _currentMonitorIdx = index;
        _isFullscreen = fullscreen;
        SaveMonitorIndex(index);

        var area = fullscreen ? screens[index].Bounds : screens[index].WorkingArea;
        WindowState = WindowState.Normal;
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd != IntPtr.Zero)
        {
            // Two-pass MoveWindow ensures pixel-exact placement across mixed-DPI monitors (e.g. 1440p + 1080p)
            MoveWindow(hwnd, area.X, area.Y, area.Width, area.Height, true);
            _ = Dispatcher.BeginInvoke(async () =>
            {
                await Task.Delay(90);
                MoveWindow(hwnd, area.X, area.Y, area.Width, area.Height, true);
                Activate();
            });
        }
        else
        {
            Left = area.X; Top = area.Y; Width = area.Width; Height = area.Height;
        }
    }

    private void ToggleFullscreenOrMaximize()
    {
        MoveToMonitor(_currentMonitorIdx, !_isFullscreen);
    }

    private static bool IsAutoStartEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(AutoStartRegKey, false);
            return key?.GetValue(AutoStartAppName) != null;
        }
        catch { return false; }
    }

    private static void SetAutoStart(bool enable)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(AutoStartRegKey, true);
            if (key == null) return;
            if (enable)
            {
                string? exe = Environment.ProcessPath;
                if (!string.IsNullOrWhiteSpace(exe)) key.SetValue(AutoStartAppName, $"\"{exe}\"");
            }
            else
            {
                key.DeleteValue(AutoStartAppName, false);
            }
        }
        catch { }
    }

    private void RestartElevated()
    {
        try
        {
            SaveMonitorIndex(_currentMonitorIdx);
            string? exe = Environment.ProcessPath;
            if (string.IsNullOrWhiteSpace(exe)) return;
            var psi = new ProcessStartInfo(exe)
            {
                Arguments = $"--monitor={_currentMonitorIdx}",
                UseShellExecute = true,
                Verb = "runas"
            };
            Process.Start(psi);
            ExitApplication();
        }
        catch { }
    }

    private void SetupSystemTray()
    {
        _trayIcon = new Forms.NotifyIcon
        {
            Icon = CreateCorePulseTrayIcon(),
            Text = "CorePulse — 3D Telemetry Studio",
            Visible = true
        };

        var menu = new Forms.ContextMenuStrip();
        menu.Items.Add("გახსნა / Show CorePulse", null, (_, _) => ShowAndActivate());
        menu.Items.Add(new Forms.ToolStripSeparator());

        var screens = Forms.Screen.AllScreens;
        for (int i = 0; i < screens.Length; i++)
        {
            int monIdx = i;
            string label = screens[i].Primary
                ? $"მონიტორი {i + 1} (მთავარი · {screens[i].Bounds.Width}×{screens[i].Bounds.Height})"
                : $"მონიტორი {i + 1} (მეორე · {screens[i].Bounds.Width}×{screens[i].Bounds.Height})";
            menu.Items.Add(label, null, (_, _) => Dispatcher.Invoke(() =>
            {
                ShowAndActivate();
                MoveToMonitor(monIdx, _isFullscreen);
            }));
        }

        menu.Items.Add(new Forms.ToolStripSeparator());
        menu.Items.Add("⚡ Admin რეჟიმი (ზუსტი ETW + ტემპერატურა)", null, (_, _) => Dispatcher.Invoke(RestartElevated));
        menu.Items.Add("გასვლა / Exit", null, (_, _) => Dispatcher.Invoke(ExitApplication));

        _trayIcon.ContextMenuStrip = menu;
        _trayIcon.DoubleClick += (_, _) => Dispatcher.Invoke(ShowAndActivate);
    }

    private void ShowAndActivate()
    {
        Show();
        if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
        Activate();
    }

    private static System.Drawing.Icon CreateCorePulseTrayIcon()
    {
        using var bmp = new Bitmap(32, 32);
        using var g = Graphics.FromImage(bmp);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.Clear(Color.Transparent);

        using var bgBrush = new SolidBrush(Color.FromArgb(255, 6, 12, 26));
        g.FillEllipse(bgBrush, 1, 1, 30, 30);

        using var ringPen = new Pen(Color.FromArgb(255, 34, 211, 238), 2.8f);
        g.DrawArc(ringPen, 4, 4, 24, 24, -40, 210);

        using var ringPen2 = new Pen(Color.FromArgb(255, 244, 114, 182), 2.8f);
        g.DrawArc(ringPen2, 4, 4, 24, 24, 185, 115);

        using var coreBrush = new SolidBrush(Color.FromArgb(255, 103, 232, 249));
        g.FillEllipse(coreBrush, 11, 11, 10, 10);

        IntPtr hIcon = bmp.GetHicon();
        return System.Drawing.Icon.FromHandle(hIcon);
    }

    private void MainWindow_Closing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        if (!_isExiting)
        {
            e.Cancel = true;
            Hide();
        }
    }

    private void ExitApplication()
    {
        _isExiting = true;
        _cts.Cancel();
        if (_trayIcon != null)
        {
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
        }
        _engine?.Dispose();
        System.Windows.Application.Current.Shutdown();
    }
}
