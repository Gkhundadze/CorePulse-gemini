using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net;
using System.Runtime.InteropServices;

namespace CorePulse.Telemetry;

public static class NativeWin32
{
    [StructLayout(LayoutKind.Sequential)]
    public struct IO_COUNTERS
    {
        public ulong ReadOperationCount;
        public ulong WriteOperationCount;
        public ulong OtherOperationCount;
        public ulong ReadTransferCount;
        public ulong WriteTransferCount;
        public ulong OtherTransferCount;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    public struct MEMORYSTATUSEX
    {
        public uint dwLength;
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SYSTEM_POWER_STATUS
    {
        public byte ACLineStatus;
        public byte BatteryFlag;
        public byte BatteryLifePercent;
        public byte SystemStatusFlag;
        public int BatteryLifeTime;
        public int BatteryFullLifeTime;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct FILETIME
    {
        public uint dwLowDateTime;
        public uint dwHighDateTime;
        public ulong ToUInt64() => ((ulong)dwHighDateTime << 32) | dwLowDateTime;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_TCPROW_OWNER_PID
    {
        public uint state;
        public uint localAddr;
        public byte lp1, lp2, lp3, lp4;
        public uint remoteAddr;
        public byte rp1, rp2, rp3, rp4;
        public uint owningPid;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_TCP6ROW_OWNER_PID
    {
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 16)]
        public byte[] localAddr;
        public uint localScopeId;
        public byte lp1, lp2, lp3, lp4;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 16)]
        public byte[] remoteAddr;
        public uint remoteScopeId;
        public byte rp1, rp2, rp3, rp4;
        public uint state;
        public uint owningPid;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_UDPROW_OWNER_PID
    {
        public uint localAddr;
        public byte lp1, lp2, lp3, lp4;
        public uint owningPid;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetProcessIoCounters(IntPtr hProcess, out IO_COUNTERS ioCounters);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX lpBuffer);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS lpSystemPowerStatus);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetSystemTimes(out FILETIME idleTime, out FILETIME kernelTime, out FILETIME userTime);

    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedTcpTable(IntPtr pTcpTable, ref int dwOutBufLen, bool sort, int ipVersion, int tblClass, uint reserved);

    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedUdpTable(IntPtr pUdpTable, ref int dwOutBufLen, bool sort, int ipVersion, int tblClass, uint reserved);

    public sealed record RawSocket(int Pid, string Proto, string State, string LocalIp, int LocalPort, string RemoteIp, int RemotePort);

    private static ulong _prevIdle, _prevKernel, _prevUser;
    private static bool _hasPrevTimes;

    public static double SampleTotalCpuPercent()
    {
        if (!GetSystemTimes(out var idle, out var kernel, out var user)) return 0;
        ulong i = idle.ToUInt64();
        ulong k = kernel.ToUInt64();
        ulong u = user.ToUInt64();

        if (!_hasPrevTimes)
        {
            _prevIdle = i; _prevKernel = k; _prevUser = u;
            _hasPrevTimes = true;
            return 0;
        }

        ulong di = i - _prevIdle;
        ulong dk = k - _prevKernel;
        ulong du = u - _prevUser;
        _prevIdle = i; _prevKernel = k; _prevUser = u;

        ulong total = dk + du;
        if (total == 0) return 0;
        double busy = total > di ? (total - di) : 0;
        return Math.Clamp(Math.Round((busy / total) * 100.0, 1), 0, 100);
    }

    public static (double TotalGB, double UsedGB, double AvailGB, int Pct) GetMemoryStatus()
    {
        var mem = new MEMORYSTATUSEX { dwLength = (uint)Marshal.SizeOf<MEMORYSTATUSEX>() };
        if (!GlobalMemoryStatusEx(ref mem)) return (0, 0, 0, 0);
        double total = mem.ullTotalPhys / 1073741824.0;
        double avail = mem.ullAvailPhys / 1073741824.0;
        double used = Math.Max(0, total - avail);
        return (Math.Round(total, 1), Math.Round(used, 1), Math.Round(avail, 1), (int)mem.dwMemoryLoad);
    }

    public static BatteryMetrics? GetBatteryStatus()
    {
        if (!GetSystemPowerStatus(out var st)) return null;
        if (st.BatteryFlag == 128 || st.BatteryFlag == 255) return null; // No system battery
        int pct = st.BatteryLifePercent <= 100 ? st.BatteryLifePercent : 100;
        bool plugged = st.ACLineStatus == 1;
        bool charging = (st.BatteryFlag & 8) != 0;
        int? remMin = st.BatteryLifeTime > 0 ? st.BatteryLifeTime / 60 : null;
        return new BatteryMetrics
        {
            Present = true,
            Percent = pct,
            PluggedIn = plugged,
            Charging = charging,
            RemainingMinutes = remMin
        };
    }

    public static bool TryGetProcessIo(Process p, out ulong readBytes, out ulong writeBytes, out ulong otherBytes)
    {
        readBytes = 0; writeBytes = 0; otherBytes = 0;
        try
        {
            if (GetProcessIoCounters(p.Handle, out var c))
            {
                readBytes = c.ReadTransferCount;
                writeBytes = c.WriteTransferCount;
                otherBytes = c.OtherTransferCount;
                return true;
            }
        }
        catch { }
        return false;
    }

    private static string TcpStateName(uint s) => s switch
    {
        1 => "CLOSED",
        2 => "LISTEN",
        3 => "SYN_SENT",
        4 => "SYN_RCVD",
        5 => "ESTABLISHED",
        6 => "FIN_WAIT1",
        7 => "FIN_WAIT2",
        8 => "CLOSE_WAIT",
        9 => "CLOSING",
        10 => "LAST_ACK",
        11 => "TIME_WAIT",
        12 => "DELETE_TCB",
        _ => "UNKNOWN"
    };

    public static List<RawSocket> GetAllSockets()
    {
        var list = new List<RawSocket>(160);
        ReadTcpV4(list);
        ReadTcpV6(list);
        ReadUdpV4(list);
        return list;
    }

    private static void ReadTcpV4(List<RawSocket> list)
    {
        int size = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref size, false, 2, 5, 0);
        if (size <= 0) return;
        IntPtr buff = Marshal.AllocHGlobal(size);
        try
        {
            if (GetExtendedTcpTable(buff, ref size, false, 2, 5, 0) == 0)
            {
                int count = Marshal.ReadInt32(buff);
                IntPtr ptr = IntPtr.Add(buff, 4);
                int rowSize = Marshal.SizeOf<MIB_TCPROW_OWNER_PID>();
                for (int i = 0; i < count; i++)
                {
                    var row = Marshal.PtrToStructure<MIB_TCPROW_OWNER_PID>(ptr);
                    ptr = IntPtr.Add(ptr, rowSize);
                    if (row.state == 1 || row.state == 12) continue;
                    list.Add(new RawSocket(
                        (int)row.owningPid, "TCP", TcpStateName(row.state),
                        new IPAddress(row.localAddr).ToString(), (row.lp1 << 8) + row.lp2,
                        new IPAddress(row.remoteAddr).ToString(), (row.rp1 << 8) + row.rp2
                    ));
                }
            }
        }
        catch { }
        finally { Marshal.FreeHGlobal(buff); }
    }

    private static void ReadTcpV6(List<RawSocket> list)
    {
        int size = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref size, false, 23, 5, 0);
        if (size <= 0) return;
        IntPtr buff = Marshal.AllocHGlobal(size);
        try
        {
            if (GetExtendedTcpTable(buff, ref size, false, 23, 5, 0) == 0)
            {
                int count = Marshal.ReadInt32(buff);
                IntPtr ptr = IntPtr.Add(buff, 4);
                int rowSize = Marshal.SizeOf<MIB_TCP6ROW_OWNER_PID>();
                for (int i = 0; i < count; i++)
                {
                    var row = Marshal.PtrToStructure<MIB_TCP6ROW_OWNER_PID>(ptr);
                    ptr = IntPtr.Add(ptr, rowSize);
                    if (row.state == 1 || row.state == 12) continue;
                    list.Add(new RawSocket(
                        (int)row.owningPid, "TCP6", TcpStateName(row.state),
                        new IPAddress(row.localAddr).ToString(), (row.lp1 << 8) + row.lp2,
                        new IPAddress(row.remoteAddr).ToString(), (row.rp1 << 8) + row.rp2
                    ));
                }
            }
        }
        catch { }
        finally { Marshal.FreeHGlobal(buff); }
    }

    private static void ReadUdpV4(List<RawSocket> list)
    {
        int size = 0;
        GetExtendedUdpTable(IntPtr.Zero, ref size, false, 2, 1, 0);
        if (size <= 0) return;
        IntPtr buff = Marshal.AllocHGlobal(size);
        try
        {
            if (GetExtendedUdpTable(buff, ref size, false, 2, 1, 0) == 0)
            {
                int count = Marshal.ReadInt32(buff);
                IntPtr ptr = IntPtr.Add(buff, 4);
                int rowSize = Marshal.SizeOf<MIB_UDPROW_OWNER_PID>();
                for (int i = 0; i < count; i++)
                {
                    var row = Marshal.PtrToStructure<MIB_UDPROW_OWNER_PID>(ptr);
                    ptr = IntPtr.Add(ptr, rowSize);
                    list.Add(new RawSocket(
                        (int)row.owningPid, "UDP", "ACTIVE",
                        new IPAddress(row.localAddr).ToString(), (row.lp1 << 8) + row.lp2,
                        "*", 0
                    ));
                }
            }
        }
        catch { }
        finally { Marshal.FreeHGlobal(buff); }
    }
}
