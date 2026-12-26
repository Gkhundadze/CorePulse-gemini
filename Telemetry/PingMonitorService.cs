using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.NetworkInformation;
using System.Threading;
using System.Threading.Tasks;

namespace CorePulse.Telemetry;

public sealed class PingMonitorService : IDisposable
{
    private readonly CancellationTokenSource _cts = new();
    private readonly Queue<double?> _window = new();
    private readonly object _lock = new();
    private PingMetrics _latest = new() { LatencyMs = 0, JitterMs = 0, PacketLossPct = 0, Target = "1.1.1.1", Quality = "good" };

    public void Start()
    {
        Task.Run(LoopAsync, _cts.Token);
    }

    public PingMetrics GetLatest()
    {
        lock (_lock)
        {
            return new PingMetrics
            {
                LatencyMs = _latest.LatencyMs,
                JitterMs = _latest.JitterMs,
                PacketLossPct = _latest.PacketLossPct,
                Target = _latest.Target,
                Quality = _latest.Quality
            };
        }
    }

    private async Task LoopAsync()
    {
        using var ping = new Ping();
        string[] targets = { "1.1.1.1", "8.8.8.8" };
        int targetIdx = 0;

        while (!_cts.IsCancellationRequested)
        {
            string host = targets[targetIdx];
            double? rtt = null;
            try
            {
                var reply = await ping.SendPingAsync(host, 1400);
                if (reply.Status == IPStatus.Success)
                {
                    rtt = reply.RoundtripTime;
                }
                else
                {
                    targetIdx = (targetIdx + 1) % targets.Length;
                }
            }
            catch
            {
                targetIdx = (targetIdx + 1) % targets.Length;
            }

            lock (_lock)
            {
                _window.Enqueue(rtt);
                while (_window.Count > 20) _window.Dequeue();

                var okVals = _window.Where(v => v.HasValue).Select(v => v!.Value).ToList();
                int failed = _window.Count - okVals.Count;
                double loss = _window.Count > 0 ? Math.Round((failed * 100.0) / _window.Count, 1) : 0;

                double latency = rtt ?? (okVals.Count > 0 ? okVals[^1] : 0);
                double jitter = 0;
                if (okVals.Count >= 2)
                {
                    double sumDiff = 0;
                    for (int i = 1; i < okVals.Count; i++) sumDiff += Math.Abs(okVals[i] - okVals[i - 1]);
                    jitter = Math.Round(sumDiff / (okVals.Count - 1), 1);
                }

                string quality = okVals.Count == 0 ? "offline"
                    : (loss > 5 || latency > 130 ? "poor"
                    : (latency > 75 || jitter > 18 ? "fair"
                    : (latency <= 38 && jitter <= 8 ? "excellent" : "good")));

                _latest = new PingMetrics
                {
                    LatencyMs = Math.Round(latency, 0),
                    JitterMs = jitter,
                    PacketLossPct = loss,
                    Target = host,
                    Quality = quality
                };
            }

            try { await Task.Delay(2000, _cts.Token); } catch { break; }
        }
    }

    public void Dispose()
    {
        _cts.Cancel();
        _cts.Dispose();
    }
}
