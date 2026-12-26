using System;
using System.Collections.Generic;
using System.Linq;

namespace CorePulse.Telemetry;

public sealed class DemoSimulator
{
    private int _t;
    private readonly List<FeedEventDto> _events = new();
    private readonly Dictionary<string, (long Rx, long Tx)> _sessionTotals = new();
    private readonly Random _rng = new();

    private sealed record DemoRemote(string Ip, string Label, string Ka, string En, string Kind, string Color, string Country, string Code, string Flag, string City, double Lat, double Lon, int Port, string Proto);
    private sealed record DemoApp(string RawName, int Instances, double BaseCpu, double BaseRamMB, long RxBase, long TxBase, long IoBase, DemoRemote[] Remotes);

    private readonly DemoApp[] _apps =
    {
        new("chrome", 16, 13.5, 2140, 2450000, 210000, 560000, new[] {
            new DemoRemote("142.250.185.14", "Google / YouTube", "YouTube ვიდეო და Google სერვერები (ფრანკფურტი)", "YouTube & Google Cloud (Frankfurt)", "cloud", "#38bdf8", "Germany", "DE", "🇩🇪", "Frankfurt", 50.11, 8.68, 443, "TCP"),
            new DemoRemote("104.18.32.7", "Cloudflare CDN", "Cloudflare ვებ-ქსელი (ლონდონი)", "Cloudflare Edge (London)", "cdn", "#fb923c", "United Kingdom", "GB", "🇬🇧", "London", 51.51, -0.13, 443, "TCP")
        }),
        new("steam", 4, 8.2, 740, 4800000, 145000, 3400000, new[] {
            new DemoRemote("155.133.248.34", "Steam / Valve", "Steam თამაშების CDN სერვერი (ვენა)", "Valve Steam CDN (Vienna)", "gaming", "#f43f5e", "Austria", "AT", "🇦🇹", "Vienna", 48.21, 16.37, 443, "TCP"),
            new DemoRemote("162.254.197.42", "Steam Matchmaking", "ონლაინ მატჩის სერვერი (ვარშავა)", "Online Game Matchmaking (Warsaw)", "gaming", "#f43f5e", "Poland", "PL", "🇵🇱", "Warsaw", 52.23, 21.01, 27020, "UDP")
        }),
        new("discord", 5, 4.8, 540, 260000, 225000, 95000, new[] {
            new DemoRemote("162.159.135.232", "Discord Voice", "Discord ხმოვანი არხი (ამსტერდამი)", "Discord Voice & Chat (Amsterdam)", "social", "#a855f7", "Netherlands", "NL", "🇳🇱", "Amsterdam", 52.37, 4.90, 50014, "UDP")
        }),
        new("antigravity", 6, 9.4, 1420, 420000, 185000, 720000, new[] {
            new DemoRemote("34.117.59.81", "Google AI Cloud", "AI მოდელების სერვერი (აშშ, ვირჯინია)", "Cloud AI Compute (Ashburn, US)", "dev", "#10b981", "United States", "US", "🇺🇸", "Ashburn", 39.04, -77.49, 443, "TCP")
        }),
        new("spotify", 3, 2.3, 360, 340000, 32000, 140000, new[] {
            new DemoRemote("35.186.224.25", "Spotify Audio", "მუსიკის სტრიმინგი (სტოკჰოლმი)", "Spotify Audio CDN (Stockholm)", "cdn", "#f59e0b", "Sweden", "SE", "🇸🇪", "Stockholm", 59.33, 18.07, 443, "TCP")
        }),
        new("rvpnservice", 1, 1.1, 82, 165000, 140000, 48000, new[] {
            new DemoRemote("26.142.88.14", "Radmin VPN Tunnel", "დაშიფრული VPN გვირაბი (პარიზი)", "Encrypted VPN Tunnel (Paris)", "vpn", "#2dd4bf", "France", "FR", "🇫🇷", "Paris", 48.86, 2.35, 4899, "UDP")
        }),
        new("svchost", 38, 3.4, 680, 95000, 54000, 420000, new[] {
            new DemoRemote("20.190.159.68", "Microsoft Cloud", "Windows Cloud & Telemetry (დუბლინი)", "Microsoft Azure (Dublin)", "cloud", "#60a5fa", "Ireland", "IE", "🇮🇪", "Dublin", 53.35, -6.26, 443, "TCP"),
            new DemoRemote("1.1.1.1", "Cloudflare DNS", "დომენების ძიება DNS", "Fast DNS Resolver", "cdn", "#fb923c", "Singapore", "SG", "🇸🇬", "Singapore", 1.35, 103.82, 53, "UDP")
        }),
        new("msmpeng", 1, 2.8, 310, 18000, 12000, 680000, Array.Empty<DemoRemote>())
    };

    public TelemetrySnapshot Sample(HostInfo realHost, SystemMetrics realSys, List<MonitorInfoDto> monitors, int curMon, bool autoStart)
    {
        _t++;
        double w1 = Math.Sin(_t * 0.28) * 0.5 + 0.5;
        double w2 = Math.Cos(_t * 0.19 + 1.1) * 0.5 + 0.5;
        double burst = (_t % 10 is 0 or 1) ? 1.75 : 1.0;

        long totalRx = 0, totalTx = 0, totalRead = 0, totalWrite = 0;
        double totalCpu = 0;

        var processes = new List<ProcessNodeDto>();
        var connections = new List<ConnectionDto>();
        var remoteMap = new Dictionary<string, RemotePortalDto>();

        for (int i = 0; i < _apps.Length; i++)
        {
            var app = _apps[i];
            double phase = Math.Sin(_t * 0.34 + i * 1.3) * 0.42 + 0.78;
            double mult = i == 1 ? phase * burst : (i == 0 ? 0.75 + w1 * 0.9 : phase);

            double cpu = Math.Round(Math.Max(0.4, app.BaseCpu * mult + _rng.NextDouble() * 1.6), 1);
            double ram = Math.Round(app.BaseRamMB + Math.Sin(_t * 0.12 + i) * 35);
            long rx = (long)(app.RxBase * mult * (0.72 + _rng.NextDouble() * 0.55));
            long tx = (long)(app.TxBase * phase * (0.72 + _rng.NextDouble() * 0.55));
            long ioR = (long)(app.IoBase * mult * 0.7);
            long ioW = (long)(app.IoBase * phase * 0.3);

            totalRx += rx; totalTx += tx; totalRead += ioR; totalWrite += ioW; totalCpu += cpu;

            var meta = KnowledgeBase.DescribeProcess(app.RawName);
            _sessionTotals.TryGetValue(meta.Key, out var prevTot);
            long sRx = prevTot.Rx + rx + (long)(app.RxBase * 18); // Pre-warmed realistic session totals
            long sTx = prevTot.Tx + tx + (long)(app.TxBase * 14);
            _sessionTotals[meta.Key] = (prevTot.Rx + rx, prevTot.Tx + tx);

            var appConns = new List<ConnectionDto>();
            foreach (var r in app.Remotes)
            {
                var pm = KnowledgeBase.DescribePort(r.Port, r.Proto);
                string gKey = r.Label.ToLowerInvariant().Replace(" ", "-");
                long cRx = rx / Math.Max(1, app.Remotes.Length);
                long cTx = tx / Math.Max(1, app.Remotes.Length);

                if (!remoteMap.TryGetValue(gKey, out var rp))
                {
                    rp = new RemotePortalDto
                    {
                        Id = gKey, Label = r.Label, Ka = r.Ka, En = r.En, Kind = r.Kind, Color = r.Color,
                        Country = r.Country, CountryCode = r.Code, Flag = r.Flag, City = r.City,
                        Lat = r.Lat, Lon = r.Lon, HasGeo = true
                    };
                    remoteMap[gKey] = rp;
                }
                rp.Connections++;
                rp.RxBytesPerSec += cRx;
                rp.TxBytesPerSec += cTx;
                if (!rp.Processes.Contains(meta.Key)) rp.Processes.Add(meta.Key);
                if (!rp.Protocols.Contains(pm.Proto)) rp.Protocols.Add(pm.Proto);

                var cd = new ConnectionDto
                {
                    Id = $"{meta.Key}-{r.Ip}-{r.Port}", Pid = 2000 + i * 111, ProcessKey = meta.Key,
                    ProcessTitle = meta.Title, Category = meta.Category, Color = meta.Cat.Color,
                    Proto = r.Proto, State = r.Proto == "UDP" ? "ACTIVE" : "ESTABLISHED",
                    LocalPort = 52000 + i * 73, RemoteIp = r.Ip, RemoteGroupId = gKey, RemoteLabel = r.Label,
                    RemotePort = r.Port, PortProto = pm.Proto, Encrypted = pm.Encrypted,
                    PortKa = pm.Ka, PortEn = pm.En, Flag = r.Flag, City = r.City, Country = r.Country,
                    RxBytesPerSec = cRx, TxBytesPerSec = cTx
                };
                appConns.Add(cd);
                connections.Add(cd);
            }

            processes.Add(new ProcessNodeDto
            {
                Id = meta.Key, Name = app.RawName, Title = meta.Title, Category = meta.Category,
                Color = meta.Cat.Color, Icon = meta.Cat.Icon, CatKa = meta.Cat.Ka, CatEn = meta.Cat.En,
                DescKa = meta.Ka, DescEn = meta.En, Safe = true, Recognized = true,
                PrimaryPid = 2000 + i * 111, ExePath = $@"C:\Program Files\{meta.Title}\{app.RawName}.exe",
                Instances = app.Instances, CpuPct = cpu, RamMB = ram, IoReadPerSec = ioR, IoWritePerSec = ioW,
                RxBytesPerSec = rx, TxBytesPerSec = tx, SessionRxBytes = sRx, SessionTxBytes = sTx,
                ExactEtw = true, ConnCount = appConns.Count,
                RemoteGroupIds = appConns.Select(c => c.RemoteGroupId).Distinct().ToList(),
                Connections = appConns
            });
        }

        if (_t == 1 || _t % 4 == 0)
        {
            (string type, string icon, string ka, string en)[] feedPool = {
                ("inbound", "globe", "🇩🇪 Google Chrome იღებს 4K ვიდეო პაკეტებს ფრანკფურტიდან (HTTPS · დაშიფრული)", "🇩🇪 Google Chrome streaming encrypted HTTPS video from Frankfurt"),
                ("inbound", "gamepad", "🇦🇹 Steam ტვირთავს თამაშის განახლებას ვენის სერვერიდან და წერს SSD-ზე", "🇦🇹 Steam downloading game update from Vienna CDN to SSD"),
                ("outbound", "chat", "🇳🇱 Discord ცვლის დაბალი დაყოვნების ხმოვან UDP პაკეტებს (ამსტერდამი)", "🇳🇱 Discord exchanging low-latency UDP voice packets (Amsterdam)"),
                ("dev", "code", "🇺🇸 Antigravity IDE სინქრონიზდება Google AI ღრუბელთან (ვირჯინია)", "🇺🇸 Antigravity IDE syncing securely with US Cloud AI"),
                ("system", "shield", "🇫🇷 Radmin VPN ინარჩუნებს დაშიფრულ გვირაბს · სისტემა დაცულია", "🇫🇷 Radmin VPN encrypted tunnel healthy · system secure")
            };
            var pick = feedPool[(_t / 4) % feedPool.Length];
            _events.Insert(0, new FeedEventDto
            {
                Id = $"demo-{_t}", Ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                Type = pick.type, Icon = pick.icon, Ka = pick.ka, En = pick.en
            });
            if (_events.Count > 24) _events.RemoveAt(_events.Count - 1);
        }

        int coreCount = Math.Max(8, realHost.CpuCores);
        double cpuPct = Math.Clamp(Math.Round(totalCpu * 0.9, 1), 16, 88);
        var coreLoads = Enumerable.Range(0, coreCount)
            .Select(idx => (int)Math.Clamp(cpuPct * (0.55 + ((Math.Sin(_t * 0.5 + idx * 0.9) + 1) * 0.42)), 4, 98))
            .ToList();

        var gpu = realSys.Gpu != null
            ? new GpuMetrics
            {
                Name = realSys.Gpu.Name, UtilPct = Math.Round(26 + w1 * 38, 1),
                MemUsedMB = Math.Round(2400 + w2 * 1100), MemTotalMB = realSys.Gpu.MemTotalMB,
                TempC = Math.Round(51 + w1 * 14, 1), PowerW = Math.Round(34 + w1 * 42, 1),
                ClockMhz = Math.Round(1520 + w1 * 340), FanPct = Math.Round(35 + w1 * 28)
            }
            : new GpuMetrics
            {
                Name = "NVIDIA GeForce RTX 3060 Laptop GPU", UtilPct = Math.Round(28 + w1 * 36, 1),
                MemUsedMB = 2640, MemTotalMB = 6144, TempC = Math.Round(52 + w1 * 13, 1),
                PowerW = Math.Round(38 + w1 * 40, 1), ClockMhz = 1710, FanPct = 42
            };

        return new TelemetrySnapshot
        {
            Ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            Mode = "demo",
            IsAdmin = true,
            EtwActive = true,
            Host = realHost,
            System = new SystemMetrics
            {
                CpuPct = cpuPct,
                CpuTempC = Math.Round(54 + w1 * 12, 1),
                CpuClockGhz = Math.Round(3.4 + w1 * 1.1, 2),
                CpuPowerW = Math.Round(24 + w1 * 22, 1),
                CoreLoads = coreLoads,
                RamTotalGB = realSys.RamTotalGB > 0 ? realSys.RamTotalGB : 16.0,
                RamUsedGB = Math.Round((realSys.RamTotalGB > 0 ? realSys.RamTotalGB : 16.0) * (0.54 + w2 * 0.14), 1),
                RamAvailableGB = Math.Round((realSys.RamTotalGB > 0 ? realSys.RamTotalGB : 16.0) * (0.46 - w2 * 0.14), 1),
                RamPct = (int)Math.Round((0.54 + w2 * 0.14) * 100),
                DiskReadPerSec = totalRead,
                DiskWritePerSec = totalWrite,
                SsdTempC = 41.5,
                Drives = realSys.Drives,
                Gpu = gpu,
                Battery = realSys.Battery ?? new BatteryMetrics { Present = true, Percent = 92, PluggedIn = true, Charging = false, PowerW = 48.2 },
                ProcessCount = 248,
                ThreadCount = 3420
            },
            Network = new NetworkMetrics
            {
                RxBytesPerSec = totalRx, TxBytesPerSec = totalTx,
                RxPacketsPerSec = totalRx / 950, TxPacketsPerSec = totalTx / 680,
                SessionRxBytes = processes.Sum(p => p.SessionRxBytes),
                SessionTxBytes = processes.Sum(p => p.SessionTxBytes),
                ActiveConnections = connections.Count,
                Nics = new List<NicDto>
                {
                    new() { Name = "WiFi 6", Type = "Wireless80211", SpeedMbps = 866, RxBytesPerSec = totalRx, TxBytesPerSec = totalTx },
                    new() { Name = "Radmin VPN", Type = "Ethernet", SpeedMbps = 100, RxBytesPerSec = 165000, TxBytesPerSec = 140000 }
                }
            },
            Ping = new PingMetrics
            {
                LatencyMs = Math.Round(24 + w2 * 11, 0),
                JitterMs = Math.Round(2.1 + w1 * 3.4, 1),
                PacketLossPct = 0,
                Target = "1.1.1.1",
                Quality = "excellent"
            },
            Security = new SecuritySummary
            {
                Score = 97,
                EncryptedCount = connections.Count(c => c.Encrypted),
                UnencryptedCount = connections.Count(c => !c.Encrypted),
                UnknownAppCount = 0,
                VpnActiveCount = 1,
                Alerts = new List<SecurityAlertDto>
                {
                    new() { Id = "sec-ok", Severity = "info", ProcessId = "rvpnservice", Ka = "ყველა მთავარი კავშირი დაშიფრულია (HTTPS/TLS + Radmin VPN)", En = "All primary connections encrypted (HTTPS/TLS + Radmin VPN)", Ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() }
                }
            },
            Processes = processes,
            Remotes = remoteMap.Values.ToList(),
            Connections = connections,
            SessionLeaders = processes.OrderByDescending(p => p.SessionRxBytes + p.SessionTxBytes).Take(8)
                .Select(p => new SessionLeaderDto { Id = p.Id, Title = p.Title, Color = p.Color, Icon = p.Icon, RxBytes = p.SessionRxBytes, TxBytes = p.SessionTxBytes, TotalBytes = p.SessionRxBytes + p.SessionTxBytes }).ToList(),
            ProtocolBreakdown = BuildDemoProtocols(connections),
            Events = _events.ToList(),
            Monitors = monitors,
            CurrentMonitorIndex = curMon,
            AutoStartEnabled = autoStart
        };
    }

    private static List<ProtocolSliceDto> BuildDemoProtocols(List<ConnectionDto> conns)
    {
        int total = Math.Max(1, conns.Count);
        int https = conns.Count(c => c.PortProto == "HTTPS");
        int udp = conns.Count(c => c.Proto == "UDP" && c.RemotePort != 53);
        int dns = conns.Count(c => c.RemotePort == 53);
        int other = Math.Max(0, conns.Count - https - udp - dns);

        return new List<ProtocolSliceDto>
        {
            new() { Key = "https", Ka = "დაშიფრული ვები (HTTPS)", En = "Encrypted Web (HTTPS)", Color = "#22d3ee", Count = https, Pct = Math.Round(https * 100.0 / total, 1) },
            new() { Key = "udp", Ka = "ხმა / თამაში (UDP)", En = "Voice / Gaming (UDP)", Color = "#a855f7", Count = udp, Pct = Math.Round(udp * 100.0 / total, 1) },
            new() { Key = "dns", Ka = "მისამართის ძიება (DNS)", En = "DNS Lookups", Color = "#fb923c", Count = dns, Pct = Math.Round(dns * 100.0 / total, 1) },
            new() { Key = "other", Ka = "სხვა / ლოკალური", En = "Other / Local", Color = "#34d399", Count = other, Pct = Math.Round(other * 100.0 / total, 1) }
        }.Where(s => s.Count > 0).ToList();
    }
}
