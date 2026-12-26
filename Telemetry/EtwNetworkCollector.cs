using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Security.Principal;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Diagnostics.Tracing.Parsers;
using Microsoft.Diagnostics.Tracing.Session;

namespace CorePulse.Telemetry;

public sealed class EtwNetworkCollector : IDisposable
{
    private sealed class PidBucket
    {
        public long RxBytes;
        public long TxBytes;
        public long RxPackets;
        public long TxPackets;
    }

    private readonly ConcurrentDictionary<int, PidBucket> _buckets = new();
    private TraceEventSession? _session;
    private Task? _worker;
    public bool IsActive { get; private set; }
    public static bool IsElevated()
    {
        try
        {
            using var id = WindowsIdentity.GetCurrent();
            return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
        }
        catch { return false; }
    }

    public void Start()
    {
        if (!IsElevated()) return;

        _worker = Task.Run(() =>
        {
            try
            {
                _session = new TraceEventSession(KernelTraceEventParser.KernelSessionName);
                _session.EnableKernelProvider(KernelTraceEventParser.Keywords.NetworkTCPIP);

                _session.Source.Kernel.TcpIpRecv += e => AddRx(e.ProcessID, e.size);
                _session.Source.Kernel.TcpIpRecvIPV6 += e => AddRx(e.ProcessID, e.size);
                _session.Source.Kernel.UdpIpRecv += e => AddRx(e.ProcessID, e.size);
                _session.Source.Kernel.UdpIpRecvIPV6 += e => AddRx(e.ProcessID, e.size);

                _session.Source.Kernel.TcpIpSend += e => AddTx(e.ProcessID, e.size);
                _session.Source.Kernel.TcpIpSendIPV6 += e => AddTx(e.ProcessID, e.size);
                _session.Source.Kernel.UdpIpSend += e => AddTx(e.ProcessID, e.size);
                _session.Source.Kernel.UdpIpSendIPV6 += e => AddTx(e.ProcessID, e.size);

                IsActive = true;
                _session.Source.Process();
            }
            catch
            {
                IsActive = false;
            }
        });
    }

    private void AddRx(int pid, int size)
    {
        if (pid <= 0 || size <= 0) return;
        var b = _buckets.GetOrAdd(pid, _ => new PidBucket());
        Interlocked.Add(ref b.RxBytes, size);
        Interlocked.Increment(ref b.RxPackets);
    }

    private void AddTx(int pid, int size)
    {
        if (pid <= 0 || size <= 0) return;
        var b = _buckets.GetOrAdd(pid, _ => new PidBucket());
        Interlocked.Add(ref b.TxBytes, size);
        Interlocked.Increment(ref b.TxPackets);
    }

    public Dictionary<int, (long Rx, long Tx, long RxPkts, long TxPkts)> DrainDeltas()
    {
        var result = new Dictionary<int, (long, long, long, long)>();
        if (!IsActive) return result;
        foreach (var kv in _buckets)
        {
            long rx = Interlocked.Exchange(ref kv.Value.RxBytes, 0);
            long tx = Interlocked.Exchange(ref kv.Value.TxBytes, 0);
            long rxp = Interlocked.Exchange(ref kv.Value.RxPackets, 0);
            long txp = Interlocked.Exchange(ref kv.Value.TxPackets, 0);
            if (rx > 0 || tx > 0) result[kv.Key] = (rx, tx, rxp, txp);
        }
        return result;
    }

    public void Dispose()
    {
        IsActive = false;
        try { _session?.Stop(true); } catch { }
        try { _session?.Dispose(); } catch { }
    }
}
