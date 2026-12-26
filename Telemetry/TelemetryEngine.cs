using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;

namespace CorePulse.Telemetry;

public sealed class TelemetryEngine : IDisposable
{
    private sealed record PrevProc(string Name, double CpuMs, ulong Read, ulong Write, ulong Other);

    private readonly EtwNetworkCollector _etw = new();
    private readonly HardwareSensorService _hardware = new();
    private readonly PingMonitorService _ping = new();
    private readonly GeoIpService _geoIp = new();
    private readonly DemoSimulator _demo = new();

    private readonly Dictionary<int, PrevProc> _prevProcs = new();
    private readonly Dictionary<string, (long Rx, long Tx)> _prevNic = new();
    private readonly Dictionary<string, (long Rx, long Tx)> _sessionByApp = new();
    private readonly HashSet<string> _seenRemotes = new();
    private readonly List<FeedEventDto> _events = new();
    private readonly List<SecurityAlertDto> _alerts = new();

    private long _prevTs;
    private long? _prevTotalRx, _prevTotalTx, _prevTotalRxPkts, _prevTotalTxPkts;
    private ulong? _prevDiskRead, _prevDiskWrite;
    private long _sessionRxTotal, _sessionTxTotal;
    private readonly bool _isAdmin = EtwNetworkCollector.IsElevated();
    private SystemMetrics _lastRealSys = new();
    private HostInfo _lastHost = new();

    public string Mode { get; set; } = "live";

    public void Start()
    {
        NativeWin32.SampleTotalCpuPercent();
        _etw.Start();
        _ping.Start();
        PushEvent("system", "windows",
            _isAdmin
                ? "CorePulse გაეშვა სრული ETW + ჰარდვეარ სენსორების რეჟიმში"
                : "CorePulse გაეშვა — აკვირდება Windows-ის სისტემას, GPU-ს, Ping-ს და ქსელს",
            _isAdmin
                ? "CorePulse started in full elevated ETW + Hardware Sensor mode"
                : "CorePulse started — monitoring live Windows system, GPU, Ping & network");
    }

    private void PushEvent(string type, string icon, string ka, string en)
    {
        _events.Insert(0, new FeedEventDto
        {
            Id = $"ev-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{_events.Count}",
            Ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            Type = type, Icon = icon, Ka = ka, En = en
        });
        if (_events.Count > 30) _events.RemoveAt(_events.Count - 1);
    }

    private void PushAlert(string severity, string procId, string ka, string en)
    {
        if (_alerts.Any(a => a.ProcessId == procId && a.Ka == ka)) return;
        _alerts.Insert(0, new SecurityAlertDto
        {
            Id = $"al-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
            Severity = severity, ProcessId = procId, Ka = ka, En = en,
            Ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
        });
        if (_alerts.Count > 12) _alerts.RemoveAt(_alerts.Count - 1);
    }

    public TelemetrySnapshot Collect(List<MonitorInfoDto> monitors, int currentMonitorIndex, bool autoStart)
    {
        long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        double dtSec = _prevTs > 0 ? Math.Max(0.25, (now - _prevTs) / 1000.0) : 1.0;
        _prevTs = now;

        // Hardware + Host always live even in demo mode
        var hw = _hardware.Sample();
        var mem = NativeWin32.GetMemoryStatus();
        var battery = NativeWin32.GetBatteryStatus();
        if (battery != null && hw.BatteryPowerW.HasValue) battery.PowerW = hw.BatteryPowerW;

        var drives = new List<DriveDto>();
        try
        {
            foreach (var d in DriveInfo.GetDrives())
            {
                if (!d.IsReady || d.DriveType != DriveType.Fixed) continue;
                double tot = d.TotalSize / 1073741824.0;
                double free = d.AvailableFreeSpace / 1073741824.0;
                double used = Math.Max(0, tot - free);
                drives.Add(new DriveDto
                {
                    Name = d.Name.TrimEnd('\\'), Label = d.VolumeLabel,
                    TotalGB = Math.Round(tot, 1), FreeGB = Math.Round(free, 1),
                    UsedGB = Math.Round(used, 1), UsedPct = tot > 0 ? Math.Round(used * 100.0 / tot, 1) : 0
                });
            }
        }
        catch { }

        _lastHost = new HostInfo
        {
            Hostname = Environment.MachineName,
            OsVersion = $"Windows {Environment.OSVersion.Version.Major}",
            CpuModel = hw.CpuModel,
            CpuCores = Environment.ProcessorCount,
            UptimeSec = Environment.TickCount64 / 1000
        };

        _lastRealSys = new SystemMetrics
        {
            RamTotalGB = mem.TotalGB, RamUsedGB = mem.UsedGB, RamAvailableGB = mem.AvailGB, RamPct = mem.Pct,
            Drives = drives, Gpu = hw.Gpu, Battery = battery
        };

        if (Mode == "demo")
        {
            return _demo.Sample(_lastHost, _lastRealSys, monitors, currentMonitorIndex, autoStart);
        }

        // 1. CPU %
        double totalCpuPct = NativeWin32.SampleTotalCpuPercent();
        var coreLoads = hw.CoreLoads.Count > 0
            ? hw.CoreLoads
            : Enumerable.Range(0, Environment.ProcessorCount)
                .Select(i => (int)Math.Clamp(totalCpuPct * (0.75 + ((i % 4) * 0.14)), 1, 100))
                .ToList();

        // 2. Network Interfaces
        long rawRx = 0, rawTx = 0, rawRxPkts = 0, rawTxPkts = 0;
        var nics = new List<NicDto>();
        try
        {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                var st = ni.GetIPStatistics();
                _prevNic.TryGetValue(ni.Name, out var prevN);
                long dRx = prevN.Rx > 0 ? Math.Max(0, (long)((st.BytesReceived - prevN.Rx) / dtSec)) : 0;
                long dTx = prevN.Tx > 0 ? Math.Max(0, (long)((st.BytesSent - prevN.Tx) / dtSec)) : 0;
                _prevNic[ni.Name] = (st.BytesReceived, st.BytesSent);

                nics.Add(new NicDto
                {
                    Name = ni.Name, Type = ni.NetworkInterfaceType.ToString(),
                    SpeedMbps = ni.Speed > 0 ? ni.Speed / 1_000_000L : 0,
                    RxBytesPerSec = dRx, TxBytesPerSec = dTx
                });

                if (!ni.Name.Contains("Teredo", StringComparison.OrdinalIgnoreCase))
                {
                    rawRx += st.BytesReceived;
                    rawTx += st.BytesSent;
                    rawRxPkts += st.UnicastPacketsReceived;
                    rawTxPkts += st.UnicastPacketsSent;
                }
            }
        }
        catch { }

        long rxBps = _prevTotalRx.HasValue ? Math.Max(0, (long)((rawRx - _prevTotalRx.Value) / dtSec)) : 0;
        long txBps = _prevTotalTx.HasValue ? Math.Max(0, (long)((rawTx - _prevTotalTx.Value) / dtSec)) : 0;
        long rxPps = _prevTotalRxPkts.HasValue ? Math.Max(0, (long)((rawRxPkts - _prevTotalRxPkts.Value) / dtSec)) : 0;
        long txPps = _prevTotalTxPkts.HasValue ? Math.Max(0, (long)((rawTxPkts - _prevTotalTxPkts.Value) / dtSec)) : 0;
        _prevTotalRx = rawRx; _prevTotalTx = rawTx; _prevTotalRxPkts = rawRxPkts; _prevTotalTxPkts = rawTxPkts;
        _sessionRxTotal += (long)(rxBps * dtSec);
        _sessionTxTotal += (long)(txBps * dtSec);

        // 3. ETW exact per-PID bytes (if elevated)
        var etwDeltas = _etw.DrainDeltas();
        bool etwActive = _etw.IsActive;

        // 4. Processes & IO Counters
        var pidToGroup = new Dictionary<int, string>();
        var groupMap = new Dictionary<string, ProcessNodeDto>();
        var groupIoOther = new Dictionary<string, long>();
        var nextProcs = new Dictionary<int, PrevProc>();
        ulong sumRead = 0, sumWrite = 0;
        int procCount = 0, threadCount = 0;
        int cores = Math.Max(1, Environment.ProcessorCount);

        var allProcs = Process.GetProcesses();
        procCount = allProcs.Length;

        foreach (var p in allProcs)
        {
            try
            {
                if (p.Id == 0) continue;
                int pid = p.Id;
                string pName = p.ProcessName;
                long ramBytes = p.WorkingSet64;
                int threads = p.Threads.Count;
                threadCount += threads;

                double cpuMs = 0;
                try { cpuMs = p.TotalProcessorTime.TotalMilliseconds; } catch { }

                NativeWin32.TryGetProcessIo(p, out ulong rBytes, out ulong wBytes, out ulong oBytes);
                sumRead += rBytes; sumWrite += wBytes;

                double pCpuPct = 0;
                long ioR = 0, ioW = 0, ioO = 0;
                if (_prevProcs.TryGetValue(pid, out var prev) && prev.Name == pName)
                {
                    pCpuPct = Math.Clamp(((Math.Max(0, cpuMs - prev.CpuMs)) / (dtSec * 1000.0 * cores)) * 100.0, 0, 100);
                    ioR = (long)(Math.Max(0UL, rBytes >= prev.Read ? rBytes - prev.Read : 0) / dtSec);
                    ioW = (long)(Math.Max(0UL, wBytes >= prev.Write ? wBytes - prev.Write : 0) / dtSec);
                    ioO = (long)(Math.Max(0UL, oBytes >= prev.Other ? oBytes - prev.Other : 0) / dtSec);
                }
                nextProcs[pid] = new PrevProc(pName, cpuMs, rBytes, wBytes, oBytes);

                var meta = KnowledgeBase.DescribeProcess(pName);
                pidToGroup[pid] = meta.Key;

                if (!groupMap.TryGetValue(meta.Key, out var g))
                {
                    string exePath = "";
                    try { exePath = p.MainModule?.FileName ?? ""; } catch { }

                    g = new ProcessNodeDto
                    {
                        Id = meta.Key, Name = pName, Title = meta.Title, Category = meta.Category,
                        Color = meta.Cat.Color, Icon = meta.Cat.Icon, CatKa = meta.Cat.Ka, CatEn = meta.Cat.En,
                        DescKa = meta.Ka, DescEn = meta.En, Safe = meta.Safe, Recognized = meta.Recognized,
                        PrimaryPid = pid, ExePath = exePath, ExactEtw = etwActive
                    };
                    groupMap[meta.Key] = g;
                    groupIoOther[meta.Key] = 0;
                }

                g.Instances++;
                g.CpuPct += pCpuPct;
                g.RamMB += ramBytes / 1048576.0;
                g.IoReadPerSec += ioR;
                g.IoWritePerSec += ioW;
                groupIoOther[meta.Key] += ioO;

                if (etwActive && etwDeltas.TryGetValue(pid, out var ed))
                {
                    g.RxBytesPerSec += (long)(ed.Rx / dtSec);
                    g.TxBytesPerSec += (long)(ed.Tx / dtSec);
                }
            }
            catch { }
            finally { try { p.Dispose(); } catch { } }
        }
        _prevProcs.Clear();
        foreach (var kv in nextProcs) _prevProcs[kv.Key] = kv.Value;

        long diskReadBps = _prevDiskRead.HasValue && sumRead >= _prevDiskRead.Value ? (long)((sumRead - _prevDiskRead.Value) / dtSec) : 0;
        long diskWriteBps = _prevDiskWrite.HasValue && sumWrite >= _prevDiskWrite.Value ? (long)((sumWrite - _prevDiskWrite.Value) / dtSec) : 0;
        _prevDiskRead = sumRead; _prevDiskWrite = sumWrite;

        // 5. Sockets + GeoIP Classification
        var rawSockets = NativeWin32.GetAllSockets();
        var connections = new List<ConnectionDto>();
        var remoteMap = new Dictionary<string, RemotePortalDto>();
        int encryptedCount = 0, unencryptedCount = 0, vpnCount = 0;

        foreach (var s in rawSockets)
        {
            bool est = s.State is "ESTABLISHED" or "SYN_SENT" or "CLOSE_WAIT";
            bool activeUdp = s.Proto == "UDP" && s.LocalPort > 0 && s.LocalPort != 5353 && s.LocalPort != 1900;
            if (!est && !activeUdp) continue;

            if (!pidToGroup.TryGetValue(s.Pid, out var procKey)) procKey = "system";
            if (!groupMap.TryGetValue(procKey, out var grp)) continue;

            var geo = _geoIp.Classify(s.RemoteIp);
            var pm = KnowledgeBase.DescribePort(s.RemotePort > 0 ? s.RemotePort : s.LocalPort, s.Proto);

            if (geo.Kind == "vpn") vpnCount++;
            if (geo.Kind != "local" && geo.Kind != "lan")
            {
                if (pm.Encrypted) encryptedCount++;
                else unencryptedCount++;

                if (!pm.Encrypted && s.RemotePort == 80)
                {
                    PushAlert("warn", grp.Id,
                        $"{grp.Title} იყენებს დაუშიფრავ HTTP კავშირს ({geo.Label})",
                        $"{grp.Title} using unencrypted HTTP to {geo.Label}");
                }
                if (!grp.Recognized)
                {
                    PushAlert("warn", grp.Id,
                        $"უცნობი პროგრამა ({grp.Title}) უკავშირდება გარე სერვერს: {geo.Flag} {geo.Label}",
                        $"Unrecognized app ({grp.Title}) connecting externally to {geo.Flag} {geo.Label}");
                }
            }

            var cd = new ConnectionDto
            {
                Id = $"{s.Pid}-{s.Proto}-{s.LocalPort}-{s.RemoteIp}-{s.RemotePort}",
                Pid = s.Pid, ProcessKey = grp.Id, ProcessTitle = grp.Title,
                Category = grp.Category, Color = grp.Color, Proto = s.Proto, State = s.State,
                LocalPort = s.LocalPort, RemoteIp = s.RemoteIp, RemoteGroupId = geo.GroupId,
                RemoteLabel = geo.Label, RemotePort = s.RemotePort > 0 ? s.RemotePort : s.LocalPort,
                PortProto = pm.Proto, Encrypted = pm.Encrypted, PortKa = pm.Ka, PortEn = pm.En,
                Flag = geo.Flag, City = geo.City, Country = geo.Country
            };

            grp.ConnCount++;
            if (!grp.RemoteGroupIds.Contains(geo.GroupId)) grp.RemoteGroupIds.Add(geo.GroupId);
            if (grp.Connections.Count < 30) grp.Connections.Add(cd);
            connections.Add(cd);

            if (!remoteMap.TryGetValue(geo.GroupId, out var rp))
            {
                rp = new RemotePortalDto
                {
                    Id = geo.GroupId, Label = geo.Label, Ka = geo.Ka, En = geo.En,
                    Kind = geo.Kind, Color = geo.Color, Country = geo.Country, CountryCode = geo.CountryCode,
                    Flag = geo.Flag, City = geo.City, Lat = geo.Lat, Lon = geo.Lon, HasGeo = geo.HasGeo
                };
                remoteMap[geo.GroupId] = rp;
            }
            rp.Connections++;
            if (!rp.Processes.Contains(grp.Id)) rp.Processes.Add(grp.Id);
            if (!rp.Protocols.Contains(pm.Proto)) rp.Protocols.Add(pm.Proto);

            if (geo.Kind != "local" && _seenRemotes.Add(geo.GroupId) && _seenRemotes.Count < 90)
            {
                PushEvent("outbound", grp.Icon,
                    $"{geo.Flag} {grp.Title} დაუკავშირდა: {geo.Label} ({pm.Proto})",
                    $"{geo.Flag} {grp.Title} connected to {geo.Label} ({pm.Proto})");
            }
        }

        // 6. If ETW is NOT active, proportionally attribute NIC Rx/Tx across active network processes
        if (!etwActive && (rxBps > 0 || txBps > 0))
        {
            var netApps = groupMap.Values.Where(g => g.ConnCount > 0).ToList();
            double totalWeight = netApps.Sum(g => Math.Max(1.0, g.ConnCount * 4.0 + (groupIoOther[g.Id] / 4096.0) + (g.IoReadPerSec / 16384.0)));
            if (totalWeight > 0)
            {
                foreach (var g in netApps)
                {
                    double w = Math.Max(1.0, g.ConnCount * 4.0 + (groupIoOther[g.Id] / 4096.0) + (g.IoReadPerSec / 16384.0));
                    double share = w / totalWeight;
                    g.RxBytesPerSec = (long)(rxBps * share);
                    g.TxBytesPerSec = (long)(txBps * share);
                }
            }
        }

        // Attribute speeds onto remote portals & accumulate per-app session bytes
        foreach (var g in groupMap.Values)
        {
            g.CpuPct = Math.Round(g.CpuPct, 1);
            g.RamMB = Math.Round(g.RamMB, 0);

            if (g.RxBytesPerSec > 0 || g.TxBytesPerSec > 0)
            {
                _sessionByApp.TryGetValue(g.Id, out var prevS);
                long nRx = prevS.Rx + (long)(g.RxBytesPerSec * dtSec);
                long nTx = prevS.Tx + (long)(g.TxBytesPerSec * dtSec);
                _sessionByApp[g.Id] = (nRx, nTx);
                g.SessionRxBytes = nRx;
                g.SessionTxBytes = nTx;

                int cCount = Math.Max(1, g.Connections.Count);
                long perRx = g.RxBytesPerSec / cCount;
                long perTx = g.TxBytesPerSec / cCount;
                foreach (var c in g.Connections)
                {
                    c.RxBytesPerSec = perRx;
                    c.TxBytesPerSec = perTx;
                    if (remoteMap.TryGetValue(c.RemoteGroupId, out var rp))
                    {
                        rp.RxBytesPerSec += perRx;
                        rp.TxBytesPerSec += perTx;
                    }
                }
            }
            else if (_sessionByApp.TryGetValue(g.Id, out var prevS))
            {
                g.SessionRxBytes = prevS.Rx;
                g.SessionTxBytes = prevS.Tx;
            }
        }

        // Rank top processes & remotes
        var topProcs = groupMap.Values
            .OrderByDescending(g => g.ConnCount * 140.0 + (g.RxBytesPerSec + g.TxBytesPerSec) / 1024.0 + g.CpuPct * 40.0 + g.RamMB * 0.08)
            .Take(28)
            .ToList();

        var topRemotes = remoteMap.Values
            .OrderByDescending(r => (r.Kind == "local" ? 0 : 100000L) + r.RxBytesPerSec + r.TxBytesPerSec + r.Connections * 35000L)
            .Take(16)
            .ToList();

        // Session GB Leaderboard
        var leaders = groupMap.Values
            .Where(g => g.SessionRxBytes + g.SessionTxBytes > 0)
            .OrderByDescending(g => g.SessionRxBytes + g.SessionTxBytes)
            .Take(8)
            .Select(g => new SessionLeaderDto
            {
                Id = g.Id, Title = g.Title, Color = g.Color, Icon = g.Icon,
                RxBytes = g.SessionRxBytes, TxBytes = g.SessionTxBytes, TotalBytes = g.SessionRxBytes + g.SessionTxBytes
            }).ToList();

        // Protocol breakdown
        var protoSlices = BuildProtocolBreakdown(connections);

        // Security score
        int unknownNetApps = topProcs.Count(p => !p.Recognized && p.ConnCount > 0);
        int secScore = Math.Clamp(100 - unencryptedCount * 3 - unknownNetApps * 6, 45, 100);
        if (vpnCount > 0) secScore = Math.Min(100, secScore + 2);

        return new TelemetrySnapshot
        {
            Ts = now,
            Mode = "live",
            IsAdmin = _isAdmin,
            EtwActive = etwActive,
            Host = _lastHost,
            System = new SystemMetrics
            {
                CpuPct = totalCpuPct,
                CpuTempC = hw.CpuTempC,
                CpuClockGhz = hw.CpuClockGhz,
                CpuPowerW = hw.CpuPowerW,
                CoreLoads = coreLoads,
                RamTotalGB = mem.TotalGB,
                RamUsedGB = mem.UsedGB,
                RamAvailableGB = mem.AvailGB,
                RamPct = mem.Pct,
                DiskReadPerSec = diskReadBps,
                DiskWritePerSec = diskWriteBps,
                SsdTempC = hw.SsdTempC,
                Drives = drives,
                Gpu = hw.Gpu,
                Battery = battery,
                ProcessCount = procCount,
                ThreadCount = threadCount
            },
            Network = new NetworkMetrics
            {
                RxBytesPerSec = rxBps,
                TxBytesPerSec = txBps,
                RxPacketsPerSec = rxPps,
                TxPacketsPerSec = txPps,
                SessionRxBytes = _sessionRxTotal,
                SessionTxBytes = _sessionTxTotal,
                ActiveConnections = connections.Count,
                Nics = nics
            },
            Ping = _ping.GetLatest(),
            Security = new SecuritySummary
            {
                Score = secScore,
                EncryptedCount = encryptedCount,
                UnencryptedCount = unencryptedCount,
                UnknownAppCount = unknownNetApps,
                VpnActiveCount = vpnCount,
                Alerts = _alerts.ToList()
            },
            Processes = topProcs,
            Remotes = topRemotes,
            Connections = connections.Take(120).ToList(),
            SessionLeaders = leaders,
            ProtocolBreakdown = protoSlices,
            Events = _events.ToList(),
            Monitors = monitors,
            CurrentMonitorIndex = currentMonitorIndex,
            AutoStartEnabled = autoStart
        };
    }

    private static List<ProtocolSliceDto> BuildProtocolBreakdown(List<ConnectionDto> conns)
    {
        int total = Math.Max(1, conns.Count);
        int https = conns.Count(c => c.Encrypted && c.Proto.StartsWith("TCP"));
        int udp = conns.Count(c => c.Proto == "UDP" && c.RemotePort != 53);
        int dns = conns.Count(c => c.RemotePort == 53 || c.PortProto == "DNS");
        int http = conns.Count(c => !c.Encrypted && c.RemotePort == 80);
        int other = Math.Max(0, conns.Count - https - udp - dns - http);

        return new List<ProtocolSliceDto>
        {
            new() { Key = "https", Ka = "დაშიფრული ვები (HTTPS/TLS)", En = "Encrypted Web (HTTPS/TLS)", Color = "#22d3ee", Count = https, Pct = Math.Round(https * 100.0 / total, 1) },
            new() { Key = "udp", Ka = "ხმა / ვიდეო / თამაში (UDP)", En = "Voice / Gaming (UDP)", Color = "#a855f7", Count = udp, Pct = Math.Round(udp * 100.0 / total, 1) },
            new() { Key = "dns", Ka = "დომენების ძიება (DNS)", En = "DNS Lookups", Color = "#fb923c", Count = dns, Pct = Math.Round(dns * 100.0 / total, 1) },
            new() { Key = "http", Ka = "დაუშიფრავი (HTTP)", En = "Unencrypted (HTTP)", Color = "#f43f5e", Count = http, Pct = Math.Round(http * 100.0 / total, 1) },
            new() { Key = "other", Ka = "ლოკალური / სხვა", En = "Local / Other", Color = "#34d399", Count = other, Pct = Math.Round(other * 100.0 / total, 1) }
        }.Where(s => s.Count > 0).ToList();
    }

    public void Dispose()
    {
        _etw.Dispose();
        _hardware.Dispose();
        _ping.Dispose();
        _geoIp.Dispose();
    }
}
