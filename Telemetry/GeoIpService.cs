using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace CorePulse.Telemetry;

public sealed class GeoRecord
{
    public string GroupId { get; set; } = "";
    public string Label { get; set; } = "";
    public string Ka { get; set; } = "";
    public string En { get; set; } = "";
    public string Kind { get; set; } = "external";
    public string Color { get; set; } = "#e879f9";
    public string Country { get; set; } = "";
    public string CountryCode { get; set; } = "";
    public string Flag { get; set; } = "🌐";
    public string City { get; set; } = "";
    public double Lat { get; set; }
    public double Lon { get; set; }
    public bool HasGeo { get; set; }
    public string Hostname { get; set; } = "";
}

public sealed class GeoIpService : IDisposable
{
    private readonly ConcurrentDictionary<string, GeoRecord> _cache = new();
    private readonly ConcurrentDictionary<string, byte> _inFlight = new();
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(4) };
    private readonly string _cacheFile;
    private readonly SemaphoreSlim _rateLimiter = new(3, 3);
    private int _dirtyCounter;

    public GeoIpService()
    {
        string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CorePulse");
        Directory.CreateDirectory(dir);
        _cacheFile = Path.Combine(dir, "geoip-cache.json");
        LoadDiskCache();
    }

    public static string CountryCodeToFlag(string? code)
    {
        if (string.IsNullOrWhiteSpace(code) || code.Length != 2) return "🌐";
        string u = code.ToUpperInvariant();
        if (u[0] < 'A' || u[0] > 'Z' || u[1] < 'A' || u[1] > 'Z') return "🌐";
        int first = 0x1F1E6 + (u[0] - 'A');
        int second = 0x1F1E6 + (u[1] - 'A');
        return char.ConvertFromUtf32(first) + char.ConvertFromUtf32(second);
    }

    public GeoRecord Classify(string? ip)
    {
        if (string.IsNullOrWhiteSpace(ip) || ip == "*" || ip == "0.0.0.0" || ip == "::")
        {
            return new GeoRecord
            {
                GroupId = "local-listen", Label = "Local Network", Ka = "ლოკალური მოლოდინის პორტი",
                En = "Local listening endpoint", Kind = "local", Color = "#64748b", Flag = "💻"
            };
        }

        if (ip == "127.0.0.1" || ip == "::1" || ip.StartsWith("127."))
        {
            return new GeoRecord
            {
                GroupId = "localhost", Label = "This PC (Localhost)", Ka = "შიდა კავშირი თავად კომპიუტერში",
                En = "Internal loopback inside this PC", Kind = "local", Color = "#34d399", Flag = "💻"
            };
        }

        string low = ip.ToLowerInvariant();
        if (ip.StartsWith("192.168.") || ip.StartsWith("10.") || low.StartsWith("fe80:") || IsPrivate172(ip))
        {
            return new GeoRecord
            {
                GroupId = "lan", Label = "Home Wi-Fi / LAN", Ka = "სახლის Wi-Fi / როუტერი და ლოკალური ქსელი",
                En = "Home Wi-Fi / LAN router or local device", Kind = "lan", Color = "#14b8a6", Flag = "🏠"
            };
        }

        if (ip.StartsWith("26."))
        {
            return new GeoRecord
            {
                GroupId = "vpn-tunnel", Label = "Radmin VPN Tunnel", Ka = "Radmin VPN დაშიფრული ვირტუალური გვირაბი",
                En = "Radmin VPN encrypted virtual LAN tunnel", Kind = "vpn", Color = "#2dd4bf",
                Flag = "🛡️", Country = "VPN", City = "Private Tunnel", Lat = 50.1109, Lon = 8.6821, HasGeo = true
            };
        }

        if (_cache.TryGetValue(ip, out var cached)) return cached;

        // Instant well-known cloud/service heuristic while async GeoIP enriches real city/country
        var instant = MatchKnownPrefix(ip, low);
        EnqueueGeoEnrichment(ip, instant);
        return instant;
    }

    private static bool IsPrivate172(string ip)
    {
        if (!ip.StartsWith("172.")) return false;
        var parts = ip.Split('.');
        return parts.Length >= 2 && int.TryParse(parts[1], out int second) && second is >= 16 and <= 31;
    }

    private static GeoRecord MatchKnownPrefix(string ip, string low)
    {
        if (ip.StartsWith("142.250.") || ip.StartsWith("142.251.") || ip.StartsWith("172.217.") || ip.StartsWith("216.58.") || ip.StartsWith("8.8.") ||
            low.StartsWith("2001:4860:") || low.StartsWith("2a00:1450:") || low.StartsWith("2607:f8b0:"))
        {
            return new GeoRecord
            {
                GroupId = "google", Label = "Google / YouTube", Ka = "Google & YouTube ღრუბლოვანი სერვერები",
                En = "Google & YouTube global cloud", Kind = "cloud", Color = "#38bdf8",
                Country = "Germany", CountryCode = "DE", Flag = "🇩🇪", City = "Frankfurt", Lat = 50.1109, Lon = 8.6821, HasGeo = true
            };
        }
        if (low.StartsWith("2607:6bc0:"))
        {
            return new GeoRecord
            {
                GroupId = "zoom", Label = "Zoom Servers", Ka = "Zoom ვიდეო-ზარების სერვერი",
                En = "Zoom video conferencing servers", Kind = "social", Color = "#a855f7",
                Country = "Netherlands", CountryCode = "NL", Flag = "🇳🇱", City = "Amsterdam", Lat = 52.3676, Lon = 4.9041, HasGeo = true
            };
        }
        if (ip.StartsWith("1.1.1.") || ip.StartsWith("1.0.0.") || ip.StartsWith("104.16.") || ip.StartsWith("104.17.") || ip.StartsWith("104.18.") ||
            low.StartsWith("2606:4700:") || low.StartsWith("2a06:98c1:"))
        {
            return new GeoRecord
            {
                GroupId = "cloudflare", Label = "Cloudflare CDN", Ka = "Cloudflare სწრაფი ვებ-ქსელი და DNS",
                En = "Cloudflare global edge & fast DNS", Kind = "cdn", Color = "#fb923c",
                Country = "Germany", CountryCode = "DE", Flag = "🇩🇪", City = "Frankfurt", Lat = 50.1109, Lon = 8.6821, HasGeo = true
            };
        }
        if (ip.StartsWith("162.159."))
        {
            return new GeoRecord
            {
                GroupId = "discord", Label = "Discord Servers", Ka = "Discord ჩატის და ხმოვანი სერვერები",
                En = "Discord chat & voice servers", Kind = "social", Color = "#a855f7",
                Country = "Netherlands", CountryCode = "NL", Flag = "🇳🇱", City = "Rotterdam", Lat = 51.9244, Lon = 4.4777, HasGeo = true
            };
        }
        if (ip.StartsWith("20.") || ip.StartsWith("40.") || ip.StartsWith("52.") || ip.StartsWith("13.") || ip.StartsWith("204.79.") ||
            low.StartsWith("2620:1ec:") || low.StartsWith("2a01:111:") || low.StartsWith("2603:10"))
        {
            return new GeoRecord
            {
                GroupId = "microsoft", Label = "Microsoft Cloud", Ka = "Microsoft / Windows & Azure სერვერები",
                En = "Microsoft Windows & Azure cloud", Kind = "cloud", Color = "#60a5fa",
                Country = "Netherlands", CountryCode = "NL", Flag = "🇳🇱", City = "Amsterdam", Lat = 52.3676, Lon = 4.9041, HasGeo = true
            };
        }
        if (ip.StartsWith("140.82."))
        {
            return new GeoRecord
            {
                GroupId = "github", Label = "GitHub", Ka = "GitHub კოდის სერვერები",
                En = "GitHub code hosting", Kind = "dev", Color = "#10b981",
                Country = "United States", CountryCode = "US", Flag = "🇺🇸", City = "Ashburn", Lat = 39.0438, Lon = -77.4874, HasGeo = true
            };
        }
        if (ip.StartsWith("155.133.") || ip.StartsWith("162.254."))
        {
            return new GeoRecord
            {
                GroupId = "steam", Label = "Steam / Valve", Ka = "Steam თამაშების და განახლებების სერვერი",
                En = "Valve / Steam gaming CDN", Kind = "gaming", Color = "#f43f5e",
                Country = "Austria", CountryCode = "AT", Flag = "🇦🇹", City = "Vienna", Lat = 48.2082, Lon = 16.3738, HasGeo = true
            };
        }
        if (ip.StartsWith("157.240.") || ip.StartsWith("31.13.") || low.StartsWith("2a03:2880:"))
        {
            return new GeoRecord
            {
                GroupId = "meta", Label = "Meta / Social", Ka = "Facebook / Instagram / WhatsApp სერვერები",
                En = "Meta social CDN", Kind = "social", Color = "#818cf8",
                Country = "Sweden", CountryCode = "SE", Flag = "🇸🇪", City = "Stockholm", Lat = 59.3293, Lon = 18.0686, HasGeo = true
            };
        }
        if (ip.StartsWith("3.") || ip.StartsWith("18.") || ip.StartsWith("54.") || ip.StartsWith("34.") || ip.StartsWith("35.") || low.StartsWith("2600:9000:"))
        {
            return new GeoRecord
            {
                GroupId = "aws", Label = "AWS / Cloud Apps", Ka = "Amazon / Google Cloud აპლიკაციების სერვერი",
                En = "Global cloud application server (AWS/GCP)", Kind = "cloud", Color = "#f59e0b",
                Country = "United States", CountryCode = "US", Flag = "🇺🇸", City = "Virginia", Lat = 38.95, Lon = -77.45, HasGeo = true
            };
        }

        string shortIp = ip.Length > 18 ? ip[..16] + "…" : ip;
        return new GeoRecord
        {
            GroupId = "ext-" + shortIp,
            Label = $"Server ({shortIp})",
            Ka = $"გარე ინტერნეტ სერვერი ({ip})",
            En = $"External internet server ({ip})",
            Kind = "external",
            Color = "#e879f9",
            Flag = "🌐"
        };
    }

    private void EnqueueGeoEnrichment(string ip, GeoRecord baseline)
    {
        if (_cache.Count > 500 || !_inFlight.TryAdd(ip, 1)) return;

        Task.Run(async () =>
        {
            try
            {
                await _rateLimiter.WaitAsync();
                try
                {
                    using var resp = await _http.GetAsync($"https://ipwho.is/{Uri.EscapeDataString(ip)}?fields=success,country,country_code,city,latitude,longitude,connection");
                    if (!resp.IsSuccessStatusCode)
                    {
                        _cache[ip] = baseline;
                        return;
                    }
                    string json = await resp.Content.ReadAsStringAsync();
                    using var doc = JsonDocument.Parse(json);
                    var root = doc.RootElement;
                    if (root.TryGetProperty("success", out var okProp) && okProp.GetBoolean())
                    {
                        string country = root.TryGetProperty("country", out var c) ? c.GetString() ?? "" : "";
                        string cc = root.TryGetProperty("country_code", out var ccp) ? ccp.GetString() ?? "" : "";
                        string city = root.TryGetProperty("city", out var ci) ? ci.GetString() ?? "" : "";
                        double lat = root.TryGetProperty("latitude", out var la) ? la.GetDouble() : baseline.Lat;
                        double lon = root.TryGetProperty("longitude", out var lo) ? lo.GetDouble() : baseline.Lon;
                        string org = "";
                        if (root.TryGetProperty("connection", out var conn) && conn.TryGetProperty("org", out var op))
                            org = op.GetString() ?? "";

                        string flag = CountryCodeToFlag(cc);
                        string niceOrg = !string.IsNullOrWhiteSpace(org) ? TrimOrg(org) : baseline.Label;
                        bool keepBrand = baseline.Kind != "external";
                        string label = keepBrand ? baseline.Label : niceOrg;
                        string groupId = keepBrand ? baseline.GroupId : ("org-" + label.ToLowerInvariant().Replace(" ", "-"));
                        string locStr = !string.IsNullOrWhiteSpace(city) ? $"{city}, {country}" : country;

                        _cache[ip] = new GeoRecord
                        {
                            GroupId = groupId,
                            Label = label,
                            Ka = $"{label} — სერვერი მდებარეობს: {flag} {locStr}",
                            En = $"{label} — server located in {flag} {locStr}",
                            Kind = baseline.Kind,
                            Color = baseline.Color,
                            Country = country,
                            CountryCode = cc,
                            Flag = flag,
                            City = city,
                            Lat = lat,
                            Lon = lon,
                            HasGeo = Math.Abs(lat) > 0.01 || Math.Abs(lon) > 0.01
                        };

                        if (Interlocked.Increment(ref _dirtyCounter) % 5 == 0) SaveDiskCache();
                    }
                    else
                    {
                        _cache[ip] = baseline;
                    }
                }
                finally
                {
                    _rateLimiter.Release();
                }
            }
            catch
            {
                _cache[ip] = baseline;
            }
            finally
            {
                _inFlight.TryRemove(ip, out _);
            }
        });
    }

    private static string TrimOrg(string org)
    {
        var clean = org.Replace(", Inc.", "").Replace(" Inc.", "").Replace(" LLC", "").Replace(" Ltd.", "").Replace(" Corporation", "").Trim();
        return clean.Length > 22 ? clean[..20] + "…" : clean;
    }

    private void LoadDiskCache()
    {
        try
        {
            if (!File.Exists(_cacheFile)) return;
            var dict = JsonSerializer.Deserialize<System.Collections.Generic.Dictionary<string, GeoRecord>>(File.ReadAllText(_cacheFile));
            if (dict == null) return;
            foreach (var kv in dict) _cache[kv.Key] = kv.Value;
        }
        catch { }
    }

    public void SaveDiskCache()
    {
        try
        {
            var json = JsonSerializer.Serialize(_cache);
            File.WriteAllText(_cacheFile, json);
        }
        catch { }
    }

    public void Dispose()
    {
        SaveDiskCache();
        _http.Dispose();
        _rateLimiter.Dispose();
    }
}
