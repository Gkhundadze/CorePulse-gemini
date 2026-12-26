using System;
using System.Collections.Generic;

namespace CorePulse.Telemetry;

public sealed class TelemetrySnapshot
{
    public long Ts { get; set; }
    public string Mode { get; set; } = "live";
    public bool IsAdmin { get; set; }
    public bool EtwActive { get; set; }
    public HostInfo Host { get; set; } = new();
    public SystemMetrics System { get; set; } = new();
    public NetworkMetrics Network { get; set; } = new();
    public PingMetrics Ping { get; set; } = new();
    public SecuritySummary Security { get; set; } = new();
    public List<ProcessNodeDto> Processes { get; set; } = new();
    public List<RemotePortalDto> Remotes { get; set; } = new();
    public List<ConnectionDto> Connections { get; set; } = new();
    public List<SessionLeaderDto> SessionLeaders { get; set; } = new();
    public List<ProtocolSliceDto> ProtocolBreakdown { get; set; } = new();
    public List<FeedEventDto> Events { get; set; } = new();
    public List<MonitorInfoDto> Monitors { get; set; } = new();
    public int CurrentMonitorIndex { get; set; }
    public bool AutoStartEnabled { get; set; }
}

public sealed class HostInfo
{
    public string Hostname { get; set; } = "";
    public string OsVersion { get; set; } = "Windows";
    public string CpuModel { get; set; } = "";
    public int CpuCores { get; set; }
    public long UptimeSec { get; set; }
    public double HomeLat { get; set; } = 41.7151;
    public double HomeLon { get; set; } = 44.8271;
    public string HomeCity { get; set; } = "Tbilisi";
    public string HomeCountry { get; set; } = "Georgia";
    public string HomeFlag { get; set; } = "🇬🇪";
}

public sealed class SystemMetrics
{
    public double CpuPct { get; set; }
    public double? CpuTempC { get; set; }
    public double? CpuClockGhz { get; set; }
    public double? CpuPowerW { get; set; }
    public List<int> CoreLoads { get; set; } = new();
    public double RamUsedGB { get; set; }
    public double RamTotalGB { get; set; }
    public double RamAvailableGB { get; set; }
    public int RamPct { get; set; }
    public long DiskReadPerSec { get; set; }
    public long DiskWritePerSec { get; set; }
    public double? SsdTempC { get; set; }
    public List<DriveDto> Drives { get; set; } = new();
    public GpuMetrics? Gpu { get; set; }
    public BatteryMetrics? Battery { get; set; }
    public int ProcessCount { get; set; }
    public int ThreadCount { get; set; }
}

public sealed class GpuMetrics
{
    public string Name { get; set; } = "";
    public double UtilPct { get; set; }
    public double MemUsedMB { get; set; }
    public double MemTotalMB { get; set; }
    public double TempC { get; set; }
    public double PowerW { get; set; }
    public double? ClockMhz { get; set; }
    public double? FanPct { get; set; }
}

public sealed class BatteryMetrics
{
    public bool Present { get; set; }
    public int Percent { get; set; }
    public bool PluggedIn { get; set; }
    public bool Charging { get; set; }
    public int? RemainingMinutes { get; set; }
    public double? PowerW { get; set; }
}

public sealed class DriveDto
{
    public string Name { get; set; } = "";
    public string Label { get; set; } = "";
    public double TotalGB { get; set; }
    public double UsedGB { get; set; }
    public double FreeGB { get; set; }
    public double UsedPct { get; set; }
}

public sealed class NetworkMetrics
{
    public long RxBytesPerSec { get; set; }
    public long TxBytesPerSec { get; set; }
    public long RxPacketsPerSec { get; set; }
    public long TxPacketsPerSec { get; set; }
    public long SessionRxBytes { get; set; }
    public long SessionTxBytes { get; set; }
    public int ActiveConnections { get; set; }
    public List<NicDto> Nics { get; set; } = new();
}

public sealed class NicDto
{
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public long SpeedMbps { get; set; }
    public long RxBytesPerSec { get; set; }
    public long TxBytesPerSec { get; set; }
}

public sealed class PingMetrics
{
    public double LatencyMs { get; set; }
    public double JitterMs { get; set; }
    public double PacketLossPct { get; set; }
    public string Target { get; set; } = "1.1.1.1";
    public string Quality { get; set; } = "excellent"; // excellent, good, fair, poor, offline
}

public sealed class SecuritySummary
{
    public int Score { get; set; } = 98;
    public int EncryptedCount { get; set; }
    public int UnencryptedCount { get; set; }
    public int UnknownAppCount { get; set; }
    public int VpnActiveCount { get; set; }
    public List<SecurityAlertDto> Alerts { get; set; } = new();
}

public sealed class SecurityAlertDto
{
    public string Id { get; set; } = "";
    public string Severity { get; set; } = "info"; // info, warn, high
    public string ProcessId { get; set; } = "";
    public string Ka { get; set; } = "";
    public string En { get; set; } = "";
    public long Ts { get; set; }
}

public sealed class ProcessNodeDto
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Title { get; set; } = "";
    public string Category { get; set; } = "app";
    public string Color { get; set; } = "#818cf8";
    public string Icon { get; set; } = "cube";
    public string CatKa { get; set; } = "";
    public string CatEn { get; set; } = "";
    public string DescKa { get; set; } = "";
    public string DescEn { get; set; } = "";
    public bool Safe { get; set; } = true;
    public bool Recognized { get; set; } = true;
    public int PrimaryPid { get; set; }
    public string ExePath { get; set; } = "";
    public int Instances { get; set; }
    public double CpuPct { get; set; }
    public double RamMB { get; set; }
    public long IoReadPerSec { get; set; }
    public long IoWritePerSec { get; set; }
    public long RxBytesPerSec { get; set; }
    public long TxBytesPerSec { get; set; }
    public long SessionRxBytes { get; set; }
    public long SessionTxBytes { get; set; }
    public bool ExactEtw { get; set; }
    public int ConnCount { get; set; }
    public List<string> RemoteGroupIds { get; set; } = new();
    public List<ConnectionDto> Connections { get; set; } = new();
}

public sealed class RemotePortalDto
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
    public string Ka { get; set; } = "";
    public string En { get; set; } = "";
    public string Kind { get; set; } = "cloud";
    public string Color { get; set; } = "#38bdf8";
    public string Country { get; set; } = "";
    public string CountryCode { get; set; } = "";
    public string Flag { get; set; } = "🌐";
    public string City { get; set; } = "";
    public double Lat { get; set; }
    public double Lon { get; set; }
    public bool HasGeo { get; set; }
    public int Connections { get; set; }
    public long RxBytesPerSec { get; set; }
    public long TxBytesPerSec { get; set; }
    public List<string> Processes { get; set; } = new();
    public List<string> Protocols { get; set; } = new();
}

public sealed class ConnectionDto
{
    public string Id { get; set; } = "";
    public int Pid { get; set; }
    public string ProcessKey { get; set; } = "";
    public string ProcessTitle { get; set; } = "";
    public string Category { get; set; } = "";
    public string Color { get; set; } = "#38bdf8";
    public string Proto { get; set; } = "TCP";
    public string State { get; set; } = "";
    public int LocalPort { get; set; }
    public string RemoteIp { get; set; } = "";
    public string RemoteHost { get; set; } = "";
    public string RemoteGroupId { get; set; } = "";
    public string RemoteLabel { get; set; } = "";
    public int RemotePort { get; set; }
    public string PortProto { get; set; } = "";
    public bool Encrypted { get; set; }
    public string PortKa { get; set; } = "";
    public string PortEn { get; set; } = "";
    public string Flag { get; set; } = "🌐";
    public string City { get; set; } = "";
    public string Country { get; set; } = "";
    public long RxBytesPerSec { get; set; }
    public long TxBytesPerSec { get; set; }
}

public sealed class SessionLeaderDto
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    public string Color { get; set; } = "#38bdf8";
    public string Icon { get; set; } = "cube";
    public long RxBytes { get; set; }
    public long TxBytes { get; set; }
    public long TotalBytes { get; set; }
}

public sealed class ProtocolSliceDto
{
    public string Key { get; set; } = "";
    public string Ka { get; set; } = "";
    public string En { get; set; } = "";
    public string Color { get; set; } = "#38bdf8";
    public int Count { get; set; }
    public double Pct { get; set; }
}

public sealed class FeedEventDto
{
    public string Id { get; set; } = "";
    public long Ts { get; set; }
    public string Type { get; set; } = "inbound";
    public string Icon { get; set; } = "globe";
    public string Ka { get; set; } = "";
    public string En { get; set; } = "";
}

public sealed class MonitorInfoDto
{
    public int Index { get; set; }
    public string Name { get; set; } = "";
    public int Width { get; set; }
    public int Height { get; set; }
    public bool Primary { get; set; }
}
