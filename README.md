# CorePulse

**CorePulse** is a native Windows desktop real-time system, hardware, and network traffic visualizer built with **C# .NET 8 (WPF + WebView2)** and **Three.js (WebGL2 + UnrealBloom)** — designed as an interactive telemetry command center for primary or secondary monitors.

---

## Features

- **Unified 3D Telemetry World & Interactive Views**
  - **Unified View (`PC ↔ Apps ↔ Earth`)** — Photorealistic 3D workstation on the left, live active applications bridging the center, and a 2K NASA 3D Earth on the right with live traffic arcs landing on real destination countries.
  - **3D PC Rig** — PBR brushed-aluminum and tempered-glass tower (`RoomEnvironment` reflections) with spinning RTX GPU fans reacting to live GPU utilization & temperature, AIO liquid cooling loop, 4 RAM DIMMs illuminating proportionally to memory load, pulsing NVMe SSD indicator, and a curved ultrawide monitor displaying live oscilloscope telemetry.
  - **3D GeoIP Earth Globe** — Offline 2K NASA Blue Marble day/night shader with golden city lights, specular oceans, drifting 3D cloud layer, Rayleigh atmospheric glow, and animated great-circle packet arcs.
  - **Deep Analytics Overlay** — Live per-core CPU heatmap, session GB bandwidth leaderboard per app, protocol breakdown donut (`HTTPS`, `UDP`, `DNS`, `HTTP`), live Ping/Jitter graph, and hardware thermal/power matrix.
- **3 Switchable Visual & Animation Themes**
  - **Studio Realism** — Photorealistic PBR rig, NASA day/night Earth, VisionOS-style glass medallions, and velvety laminar plasma comets along GLSL flowing-pulse conduits.
  - **Bio-Neural** — Bioluminescent Aurora Earth, rotating 3D DNA/synapse helices, breathing glass orbs with orbiting satellites, and double-helix spiral particle streams.
  - **Cyber Holo** — Laser-scanned holographic globe with 3D vertical traffic towers, counter-rotating gyroscope gimbal rings, rotating hex-prisms, and high-speed digital packet shards.
- **Deep Native Windows Telemetry**
  - **Windows Kernel ETW (`TraceEvent`)** — Exact per-process network bytes/sec when elevated (`⚡ Exact ETW`).
  - **Hardware Sensors (`LibreHardwareMonitor` + `nvidia-smi`)** — CPU/GPU/SSD temperatures, clock speeds (GHz/MHz), package/GPU power (W), VRAM usage, and laptop battery/AC status.
  - **Network Intelligence** — Live Ping, Jitter & Packet Loss (`1.1.1.1` / `8.8.8.8`), GeoIP country flags & cities (cached locally), security health score, and plain-language process/port descriptions (Georgian & English UI toggle).
  - **Native Desktop Controls** — System Tray integration, 1-click monitor switcher with automatic position persistence, Start with Windows toggle, file location inspector, and process termination.

---

## Ready-to-Run Portable Build

### Option A — Standalone Portable (Recommended, no `.NET` required)
Download from **[GitHub Releases (`v3.0.0`)](https://github.com/Gkhundadze/CorePulse-gemini/releases/tag/v3.0.0)**:
- **`CorePulse-v3.0.0-Standalone-Portable-win-x64.zip`**

1. Extract the archive anywhere on your PC.
2. Double-click **`CorePulse.exe`**. Works out of the box on any Windows 10/11 64-bit machine.

### Option B — Lightweight Portable (Included in Repository)
- [`releases/CorePulse-v3.0.0-Portable-win-x64.zip`](releases/CorePulse-v3.0.0-Portable-win-x64.zip)

1. Extract and run **`CorePulse.exe`** *(requires [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/en-us/download/dotnet/8.0))*.

---

## Development Setup

### Prerequisites
- **Windows 10 / 11 (x64)**
- **.NET 8 SDK**:
  ```powershell
  winget install --id Microsoft.DotNet.SDK.8 --exact
  ```
- **Microsoft Edge WebView2 Runtime** *(pre-installed on Windows 10/11)*

### Clone & Run in Dev Mode
```powershell
git clone https://github.com/Gkhundadze/CorePulse-gemini.git
cd CorePulse-gemini

# Restore NuGet dependencies
dotnet restore

# Run in development mode (restores last used monitor)
dotnet run

# Or force launch on primary monitor
dotnet run -- --monitor=primary
```

> **Tip:** WebView2 DevTools are enabled — press **`F12`** inside the running app to inspect logs, shaders, or DOM styles.

### Build & Publish Portable Releases
```powershell
# Standard Release build
dotnet build -c Release

# Lightweight portable publish (requires .NET 8 Desktop Runtime on target PC)
dotnet publish -c Release -r win-x64 --self-contained false -o dist/CorePulse-Portable

# Self-contained standalone portable publish (zero prerequisites on target Windows PC)
dotnet publish -c Release -r win-x64 --self-contained true -o dist/CorePulse-Standalone
```

---

## Shortcuts & Controls

| Shortcut / Control | Action |
| :--- | :--- |
| **`H`** | Toggle Zen Mode (hide side HUD panels for a clean 3D display) |
| **`F11`** | Toggle Fullscreen |
| **`Esc`** | Close Inspector or Analytics overlay |
| **`🖥️ 1/2`** | Switch active monitor (persisted automatically across restarts) |
| **`⚡ Exact ETW`** | Relaunch elevated to unlock kernel per-app ETW bytes & full CPU thermals |
| **`🌌 / 🧬 / ⚡`** | Switch between Studio Realism, Bio-Neural, and Cyber Holo themes |
| **`LIVE / DEMO`** | Toggle between live Windows telemetry and built-in multi-country simulation |

---

## Project Structure

```text
CorePulse-gemini/
├── CorePulse.csproj              # .NET 8 WPF + WebView2 + LibreHardwareMonitor + TraceEvent
├── App.xaml / App.xaml.cs        # Application bootstrap & crash logging
├── MainWindow.xaml(.cs)          # Frameless native host, System Tray, monitor persistence, IPC bridge
├── Telemetry/
│   ├── TelemetryEngine.cs        # 1Hz telemetry orchestrator & session aggregator
│   ├── EtwNetworkCollector.cs    # Windows Kernel ETW per-PID byte/packet accounting
│   ├── HardwareSensorService.cs  # LibreHardwareMonitor + nvidia-smi sensor collector
│   ├── PingMonitorService.cs     # Async Ping, Jitter & packet loss monitor
│   ├── GeoIpService.cs           # IPv4/IPv6 classification + cached GeoIP enrichment
│   ├── NativeWin32.cs            # P/Invoke iphlpapi sockets, process IO, RAM & battery
│   ├── KnowledgeBase.cs          # 150+ process & port descriptions (EN / KA)
│   └── DemoSimulator.cs          # Realistic multi-region simulation engine
├── wwwroot/
│   ├── index.html & css/         # Obsidian glass HUD & 3-theme CSS variables
│   ├── textures/                 # Offline 2K NASA Earth textures (day, night, normal, specular, clouds)
│   ├── vendor/three/             # Bundled offline Three.js, UnrealBloomPass & RoomEnvironment
│   └── js/
│       ├── scene-3d.js           # Unified 3D scene, GLSL flowing conduits & particle engine
│       ├── pc-builder.js         # PBR 3D workstation rig & theme geometry layers
│       ├── earth-builder.js      # 2K NASA Earth shader, clouds & 3D great-circle arcs
│       ├── themes.js             # Studio / Bio-Neural / Cyber Holo theme definitions
│       ├── icons-sprites.js      # Procedural illustrated sprites & live 3D monitor canvas
│       ├── charts.js             # Sparklines & protocol breakdown donut
│       ├── i18n.js               # English & Georgian UI localization
│       └── app.js                # WebView2 IPC client, inspector & analytics controller
├── releases/
│   └── CorePulse-v3.0.0-Portable-win-x64.zip
└── Start-CorePulse.bat
```
