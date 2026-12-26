# CorePulse — 3D Real-Time Windows System & Traffic Visualizer

**CorePulse** არის Native Windows დესკტოპ აპლიკაცია (**C# .NET 8 + WPF + WebView2 + Three.js WebGL2 + UnrealBloom**), შექმნილი რეალურ დროში კომპიუტერისა და ქსელური ტრაფიკის ვიზუალური მონიტორინგისთვის — როგორც მეორე, ისე მთავარ მონიტორზე.

---

## მთავარი შესაძლებლობები / Features

- **3 ინტუიტიური 3D ხედი + დეტალური ანალიტიკა:**
  - **`🔗 ერთიანი ხედი (Unified Bridge)`** — მარცხნივ შენი რეალისტური 3D კომპიუტერი, ცენტრში აქტიური აპლიკაციები, მარჯვნივ კი 2K NASA 3D დედამიწა ცოცხალი ქვეყნის რკალებით.
  - **`🖥️ კომპიუტერი (3D PC Rig)`** — გამჭვირვალე შუშის 3D კომპიუტერი PBR ანარეკლებით, მბრუნავი RTX GPU ქულერებით, AIO წყლის გაგრილებით, 4 მნათობი RAM სტიკით, მოხრილი live ეკრანით და მცურავი აპლიკაციებით.
  - **`🌍 დედამიწა (2K NASA GeoIP Globe)`** — რეალური NASA დღე/ღამის ტექსტურა ქალაქების ნათებით, 3D ღრუბლებით, 🇬🇪 თბილისის ბაზით და 3D პაკეტების რკალებით ყველა დაკავშირებულ ქვეყანასთან.
  - **`📊 ანალიტიკა`** — CPU-ს თითოეული ბირთვის ცოცხალი გრაფიკი, სესიის GB რეიტინგი აპების მიხედვით, პროტოკოლების დიაგრამა (`HTTPS`, `UDP`, `DNS`, `HTTP`), Ping/Jitter ისტორია და ჰარდვეარ სენსორები.
- **3 განსხვავებული ვიზუალური თემა (განსხვავებული ფიგურებით და ანიმაციებით):**
  - **`🌌 სტუდია`** — რეალისტური NASA დედამიწა, სტუდიური PBR კომპიუტერი, შუშის მედალიონები და პლაზმური კომეტები.
  - **`🧬 ნეირონი`** — Aurora დედამიწა, მბრუნავი 3D DNA/სინაფსის სპირალები, ორგანული შუშის სფეროები და Double-Helix სპირალური ნაწილაკები.
  - **`⚡ ჰოლოგრამა`** — ლაზერული ჰოლოგრამა-დედამიწა 3D ტრაფიკის კოშკებით, გიროსკოპული რგოლები, ექვსკუთხა პრიზმები და ციფრული პაკეტები.
- **ღრმა Native Windows ტელემეტრია:**
  - **Windows Kernel ETW (`TraceEvent`)** — 100% ზუსტი per-app სიჩქარე (`⚡ ზუსტი ETW` Admin რეჟიმში).
  - **LibreHardwareMonitor + NVIDIA GPU** — CPU/GPU/SSD ტემპერატურა, სიხშირე (`GHz`), ვატები (`W`), VRAM, ლეპტოპის ბატარეა/კვება.
  - **Live Ping & Jitter**, **GeoIP დროშები/ქალაქები**, **უსაფრთხოების ინდექსი**, ფაილის საქაღალდის გახსნა, პროცესის გათიშვა, System Tray, ავტო-ჩართვა და მონიტორის დამახსოვრება.
  - **ქართული (`ქარ`) & ინგლისური (`ENG`)** ინტერფეისი + **`LIVE` / `DEMO`** რეჟიმები.

---

## 1. მზა პორტატული ვერსიის გაშვება (Ready-to-Run Portable Build)

### ვარიანტი A — სრული Standalone Portable (რეკომენდებული, `.NET`-ის დაყენების გარეშე!)
გადმოწერე **GitHub Releases → `v3.0.0`** გვერდიდან:
- **`CorePulse-v3.0.0-Standalone-Portable-win-x64.zip`**

1. ამოაარქივე ნებისმიერ საქაღალდეში.
2. ორჯერ დააკლიკე **`CorePulse.exe`**-ზე — დამატებითი ინსტალაცია არ სჭირდება (მუშაობს ნებისმიერ Windows 10/11 64-bit კომპიუტერზე).

### ვარიანტი B — მსუბუქი Portable პირდაპირ რეპოზიტორიაში
რეპოზიტორიის `releases/` საქაღალდეში მოთავსებულია მზა პორტატული არქივი:
- [`releases/CorePulse-v3.0.0-Portable-win-x64.zip`](releases/CorePulse-v3.0.0-Portable-win-x64.zip)

1. ამოაარქივე და გაუშვი **`CorePulse.exe`**. *(საჭიროებს [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/en-us/download/dotnet/8.0)-ს, თუ `.NET 8 SDK` არ გიყენია.)*

---

## 2. დეველოპმენტ რეჟიმში გაშვება და აწყობა (Development Mode)

### მოთხოვნები (Prerequisites)
- **Windows 10 / 11 (64-bit)**
- **.NET 8 SDK** — დასაყენებლად გაუშვი PowerShell-ში:
  ```powershell
  winget install --id Microsoft.DotNet.SDK.8 --exact
  ```
- **Microsoft Edge WebView2 Runtime** *(Windows 10/11-ში უკვე ჩაშენებულია)*

### რეპოზიტორიის გადმოწერა და გაშვება
```powershell
git clone https://github.com/Gkhundadze/CorePulse-gemini.git
cd CorePulse-gemini

# პაკეტების აღდგენა
dotnet restore

# გაშვება დეველოპმენტ რეჟიმში (მეორე ან ბოლოს დამახსოვრებულ მონიტორზე)
dotnet run

# ან პირდაპირ მთავარ მონიტორზე გასაშვებად:
dotnet run -- --monitor=primary
```

> **რჩევა დეველოპერებისთვის:** `WebView2`-ში DevTools ჩართულია — აპლიკაციაში **`F12`** კლავიშით შეგიძლია გახსნა Console/Inspector, ხოლო `wwwroot/`-ში CSS/JS ცვლილებების შემდეგ `dotnet run` ავტომატურად აახლებს ფაილებს.

### Release და Portable ბილდის აწყობა
```powershell
# სტანდარტული Release ბილდი
dotnet build -c Release

# მსუბუქი Portable ბილდი (.NET 8 Runtime-ით სისტემაზე)
dotnet publish -c Release -r win-x64 --self-contained false -o dist/CorePulse-Portable

# სრული Standalone Portable ბილდი (მუშაობს .NET-ის გარეშეც)
dotnet publish -c Release -r win-x64 --self-contained true -o dist/CorePulse-Standalone
```

---

## ცხელი კლავიშები და კონტროლი

| კლავიში / ღილაკი | მოქმედება |
| :--- | :--- |
| **`H`** | Zen Mode (გვერდითი პანელების დამალვა სუფთა 3D ეკრანისთვის) |
| **`F11`** | სრულეკრანიანი რეჟიმი |
| **`Esc`** | ინსპექტორის ან ანალიტიკის ფანჯრის დახურვა |
| **`🖥️ 1/2`** | მონიტორებს შორის 1-კლიკიანი გადართვა (ავტომატურად იმახსოვრებს) |
| **`⚡ ზუსტი ETW`** | გადატვირთვა Admin უფლებით ზუსტი Kernel ETW და სრული CPU ტემპერატურებისთვის |
| **`🌌 / 🧬 / ⚡`** | 3 განსხვავებული 3D თემის და ნაწილაკების ანიმაციის გადართვა |
| **`LIVE / DEMO`** | რეალურ Windows მონაცემებსა და სადემონსტრაციო რეჟიმს შორის გადართვა |

---

## პროექტის სტრუქტურა

```text
CorePulse-gemini/
├── CorePulse.csproj              # .NET 8 WPF + WebView2 + LibreHardwareMonitor + TraceEvent
├── App.xaml / App.xaml.cs        # აპლიკაციის გაშვება და error.log ჰენდლერი
├── MainWindow.xaml(.cs)          # Native ფანჯარა, System Tray, მონიტორის დამახსოვრება, IPC
├── Telemetry/
│   ├── TelemetryEngine.cs        # მთავარი 1Hz ტელემეტრიის ორკესტრატორი
│   ├── EtwNetworkCollector.cs    # Windows Kernel ETW (ზუსტი per-PID ბაიტები)
│   ├── HardwareSensorService.cs  # CPU/GPU/SSD ტემპერატურა, GHz, Watts, nvidia-smi
│   ├── PingMonitorService.cs     # Live Ping, Jitter და Packet Loss
│   ├── GeoIpService.cs           # IPv4/IPv6 + ქვეყნები, დროშები, კოორდინატები (ქეშირებით)
│   ├── NativeWin32.cs            # iphlpapi TCP/UDP სოკეტები, Process IO, RAM, Battery
│   ├── KnowledgeBase.cs          # 150+ აპისა და პორტის ქართული/ინგლისური ახსნა
│   └── DemoSimulator.cs          # სადემონსტრაციო სიმულაციის ძრავა
├── wwwroot/
│   ├── index.html & css/         # Obsidian Glass HUD + 3 თემის პალიტრა
│   ├── textures/                 # ოფლაინ 2K NASA დედამიწის ტექსტურები (Day/Night/Spec/Clouds)
│   ├── vendor/three/             # ოფლაინ Three.js + UnrealBloom + RoomEnvironment
│   └── js/
│       ├── scene-3d.js           # Unified 3D სცენა, GLSL მილები და 14-სეგმენტიანი ნაწილაკები
│       ├── pc-builder.js         # PBR 3D კომპიუტერი + თემის 3D ფენები
│       ├── earth-builder.js      # 2K NASA 3D დედამიწა, ღრუბლები და 3D რკალები
│       ├── themes.js             # 3 თემის კონფიგურაცია (Studio / Neural / Holo)
│       ├── icons-sprites.js      # მაღალი ხარისხის ფიგურები და 3D მონიტორის live ეკრანი
│       ├── charts.js             # Sparklines & Protocol Donut
│       ├── i18n.js               # ქართული & ინგლისური თარგმანები
│       └── app.js                # WebView2 IPC ბრიჯი, ინსპექტორი და ანალიტიკა
├── releases/
│   └── CorePulse-v3.0.0-Portable-win-x64.zip  # მზა პორტატული ვერსია
└── Start-CorePulse.bat           # სწრაფი გამშვები სკრიპტი
```
