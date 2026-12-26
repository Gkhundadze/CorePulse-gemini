using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using LibreHardwareMonitor.Hardware;
using Microsoft.Win32;

namespace CorePulse.Telemetry;

public sealed class HardwareSnapshot
{
    public string CpuModel { get; set; } = "";
    public double? CpuTempC { get; set; }
    public double? CpuClockGhz { get; set; }
    public double? CpuPowerW { get; set; }
    public List<int> CoreLoads { get; set; } = new();
    public double? SsdTempC { get; set; }
    public double? BatteryPowerW { get; set; }
    public GpuMetrics? Gpu { get; set; }
}

public sealed class HardwareSensorService : IDisposable
{
    private Computer? _computer;
    private readonly bool _hasNvidiaSmi;
    private int _tick;
    private GpuMetrics? _lastNvidiaGpu;
    public string CpuModel { get; private set; } = "";

    public HardwareSensorService()
    {
        CpuModel = ReadCpuModelFromRegistry();
        _hasNvidiaSmi = CheckNvidiaSmi();

        try
        {
            _computer = new Computer
            {
                IsCpuEnabled = true,
                IsGpuEnabled = true,
                IsMemoryEnabled = false,
                IsMotherboardEnabled = false,
                IsControllerEnabled = false,
                IsNetworkEnabled = false,
                IsStorageEnabled = true,
                IsBatteryEnabled = true
            };
            _computer.Open();
        }
        catch
        {
            _computer = null;
        }
    }

    private static string ReadCpuModelFromRegistry()
    {
        try
        {
            using var key = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DESCRIPTION\System\CentralProcessor\0");
            var name = key?.GetValue("ProcessorNameString")?.ToString();
            if (!string.IsNullOrWhiteSpace(name))
                return name.Replace("(R)", "").Replace("(TM)", "").Trim();
        }
        catch { }
        return $"{Environment.ProcessorCount}-Core Processor";
    }

    private static bool CheckNvidiaSmi()
    {
        try
        {
            var psi = new ProcessStartInfo("nvidia-smi", "--version")
            {
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            using var p = Process.Start(psi);
            p?.WaitForExit(1500);
            return p is { ExitCode: 0 };
        }
        catch { return false; }
    }

    public HardwareSnapshot Sample()
    {
        var snap = new HardwareSnapshot { CpuModel = CpuModel };
        var coreLoads = new List<(int idx, int pct)>();
        var clocks = new List<double>();

        if (_computer != null)
        {
            try
            {
                foreach (var hw in _computer.Hardware)
                {
                    hw.Update();
                    foreach (var sub in hw.SubHardware) sub.Update();

                    if (hw.HardwareType == HardwareType.Cpu)
                    {
                        if (!string.IsNullOrWhiteSpace(hw.Name)) snap.CpuModel = hw.Name.Replace("(R)", "").Replace("(TM)", "").Trim();
                        foreach (var s in hw.Sensors)
                        {
                            if (!s.Value.HasValue) continue;
                            double val = s.Value.Value;

                            if (s.SensorType == SensorType.Temperature)
                            {
                                if (s.Name.Contains("Package", StringComparison.OrdinalIgnoreCase) ||
                                    s.Name.Contains("Tctl", StringComparison.OrdinalIgnoreCase) ||
                                    s.Name.Contains("Average", StringComparison.OrdinalIgnoreCase) ||
                                    !snap.CpuTempC.HasValue)
                                {
                                    if (val is > 10 and < 120) snap.CpuTempC = Math.Round(val, 1);
                                }
                            }
                            else if (s.SensorType == SensorType.Clock && s.Name.Contains("Core", StringComparison.OrdinalIgnoreCase))
                            {
                                if (val > 200) clocks.Add(val);
                            }
                            else if (s.SensorType == SensorType.Power && s.Name.Contains("Package", StringComparison.OrdinalIgnoreCase))
                            {
                                if (val is > 0 and < 300) snap.CpuPowerW = Math.Round(val, 1);
                            }
                            else if (s.SensorType == SensorType.Load && s.Name.Contains("CPU Core #", StringComparison.OrdinalIgnoreCase))
                            {
                                coreLoads.Add((coreLoads.Count, (int)Math.Clamp(Math.Round(val), 0, 100)));
                            }
                        }
                    }
                    else if (hw.HardwareType is HardwareType.GpuNvidia or HardwareType.GpuAmd or HardwareType.GpuIntel)
                    {
                        // Prefer discrete NVIDIA/AMD GPU over integrated GPU if both exist
                        bool isDiscrete = hw.HardwareType is HardwareType.GpuNvidia or HardwareType.GpuAmd;
                        if (snap.Gpu != null && !isDiscrete) continue;

                        var gm = new GpuMetrics { Name = hw.Name };
                        foreach (var s in hw.Sensors)
                        {
                            if (!s.Value.HasValue) continue;
                            double val = s.Value.Value;
                            if (s.SensorType == SensorType.Load && s.Name.Contains("Core", StringComparison.OrdinalIgnoreCase))
                                gm.UtilPct = Math.Round(val, 1);
                            else if (s.SensorType == SensorType.Temperature && (s.Name.Contains("Core", StringComparison.OrdinalIgnoreCase) || gm.TempC == 0))
                                gm.TempC = Math.Round(val, 1);
                            else if (s.SensorType == SensorType.SmallData && s.Name.Contains("Memory Used", StringComparison.OrdinalIgnoreCase))
                                gm.MemUsedMB = Math.Round(val, 0);
                            else if (s.SensorType == SensorType.SmallData && s.Name.Contains("Memory Total", StringComparison.OrdinalIgnoreCase))
                                gm.MemTotalMB = Math.Round(val, 0);
                            else if (s.SensorType == SensorType.Power && gm.PowerW == 0)
                                gm.PowerW = Math.Round(val, 1);
                            else if (s.SensorType == SensorType.Clock && s.Name.Contains("Core", StringComparison.OrdinalIgnoreCase))
                                gm.ClockMhz = Math.Round(val, 0);
                            else if (s.SensorType == SensorType.Control && s.Name.Contains("Fan", StringComparison.OrdinalIgnoreCase))
                                gm.FanPct = Math.Round(val, 0);
                        }
                        if (gm.TempC > 0 || gm.MemTotalMB > 0 || gm.UtilPct > 0) snap.Gpu = gm;
                    }
                    else if (hw.HardwareType == HardwareType.Storage)
                    {
                        foreach (var s in hw.Sensors)
                        {
                            if (s.SensorType == SensorType.Temperature && s.Value is > 10 and < 100)
                            {
                                snap.SsdTempC = snap.SsdTempC.HasValue
                                    ? Math.Max(snap.SsdTempC.Value, Math.Round(s.Value.Value, 1))
                                    : Math.Round(s.Value.Value, 1);
                            }
                        }
                    }
                    else if (hw.HardwareType == HardwareType.Battery)
                    {
                        foreach (var s in hw.Sensors)
                        {
                            if (s.SensorType == SensorType.Power && s.Value is > 0 and < 250)
                                snap.BatteryPowerW = Math.Round(s.Value.Value, 1);
                        }
                    }
                }
            }
            catch { }
        }

        if (clocks.Count > 0)
            snap.CpuClockGhz = Math.Round(clocks.Average() / 1000.0, 2);

        if (coreLoads.Count > 0)
            snap.CoreLoads = coreLoads.Select(c => c.pct).ToList();

        // Supplement or fallback GPU via nvidia-smi (works reliably even without Admin rights!)
        if (_hasNvidiaSmi && (_tick % 2 == 0 || _lastNvidiaGpu == null))
        {
            var nv = PollNvidiaSmi();
            if (nv != null) _lastNvidiaGpu = nv;
        }
        _tick++;

        if (_lastNvidiaGpu != null)
        {
            if (snap.Gpu == null || snap.Gpu.TempC <= 0 || snap.Gpu.MemTotalMB <= 0)
            {
                snap.Gpu = _lastNvidiaGpu;
            }
            else if (snap.Gpu.PowerW <= 0)
            {
                snap.Gpu.PowerW = _lastNvidiaGpu.PowerW;
            }
        }

        return snap;
    }

    private static GpuMetrics? PollNvidiaSmi()
    {
        try
        {
            var psi = new ProcessStartInfo(
                "nvidia-smi",
                "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw,clocks.current.graphics --format=csv,noheader,nounits")
            {
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            using var p = Process.Start(psi);
            if (p == null) return null;
            string output = p.StandardOutput.ReadToEnd();
            p.WaitForExit(1200);
            if (string.IsNullOrWhiteSpace(output)) return null;

            var line = output.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
            if (line == null) return null;
            var parts = line.Split(',');
            if (parts.Length < 6) return null;

            double Parse(int idx) => idx < parts.Length &&
                double.TryParse(parts[idx].Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var v) ? v : 0;

            return new GpuMetrics
            {
                Name = parts[0].Trim(),
                UtilPct = Math.Round(Parse(1), 1),
                MemUsedMB = Math.Round(Parse(2), 0),
                MemTotalMB = Math.Round(Parse(3), 0),
                TempC = Math.Round(Parse(4), 1),
                PowerW = Math.Round(Parse(5), 1),
                ClockMhz = parts.Length > 6 ? Math.Round(Parse(6), 0) : null
            };
        }
        catch { return null; }
    }

    public void Dispose()
    {
        try { _computer?.Close(); } catch { }
    }
}
