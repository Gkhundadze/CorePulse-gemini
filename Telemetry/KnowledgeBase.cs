using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace CorePulse.Telemetry;

public sealed record CategoryMeta(string Id, string Color, string Icon, string Ka, string En);
public sealed record ProcessMeta(string Key, string Title, string Category, CategoryMeta Cat, bool Safe, bool Recognized, string Ka, string En);
public sealed record PortMeta(string Proto, bool Encrypted, string Ka, string En);

public static class KnowledgeBase
{
    public static readonly Dictionary<string, CategoryMeta> Categories = new()
    {
        ["browser"] = new("browser", "#38bdf8", "globe", "ბრაუზერი და ვები", "Web Browser"),
        ["communication"] = new("communication", "#a855f7", "chat", "კომუნიკაცია და ზარები", "Communication"),
        ["gaming"] = new("gaming", "#f43f5e", "gamepad", "თამაშები და 3D", "Gaming & 3D"),
        ["dev"] = new("dev", "#10b981", "code", "დეველოპმენტი და AI", "Development & AI"),
        ["media"] = new("media", "#f59e0b", "play", "მედია და სტრიმინგი", "Media & Streaming"),
        ["security"] = new("security", "#14b8a6", "shield", "უსაფრთხოება და VPN", "Security & VPN"),
        ["system"] = new("system", "#60a5fa", "windows", "Windows სისტემა", "Windows System"),
        ["cloud"] = new("cloud", "#22d3ee", "cloud", "ღრუბელი და განახლება", "Cloud & Updates"),
        ["app"] = new("app", "#818cf8", "cube", "აპლიკაცია", "Desktop App")
    };

    private static readonly Dictionary<string, (string Title, string Cat, bool Safe, string Ka, string En)> ProcessDb = new(StringComparer.OrdinalIgnoreCase)
    {
        ["chrome"] = ("Google Chrome", "browser", true, "ვებ-ბრაუზერი — ტვირთავს საიტებს, YouTube ვიდეოებს და ონლაინ სერვისებს.", "Web browser — loads websites, streaming video, and cloud apps."),
        ["msedge"] = ("Microsoft Edge", "browser", true, "Microsoft-ის ვებ-ბრაუზერი და ჩაშენებული ვებ-აპლიკაციები.", "Microsoft web browser and embedded web apps."),
        ["msedgewebview2"] = ("WebView2 Engine", "browser", true, "Windows-ის გრაფიკული ვებ-ძრავა (ამუშავებს CorePulse-ს და სხვა აპებს).", "Windows WebView2 GPU UI runtime powering modern apps."),
        ["firefox"] = ("Mozilla Firefox", "browser", true, "ვებ-ბრაუზერი — ინტერნეტ გვერდები და სტრიმინგი.", "Web browser for internet pages and streams."),
        ["brave"] = ("Brave Browser", "browser", true, "კონფიდენციალური ბრაუზერი რეკლამების და ტრეკერების ბლოკერით.", "Privacy-first browser with built-in ad & tracker shield."),
        ["opera"] = ("Opera Browser", "browser", true, "ვებ-ბრაუზერი ინტერნეტში სამუშაოდ.", "Web browser for internet surfing."),
        ["discord"] = ("Discord", "communication", true, "ხმოვანი ზარები, ჩატი და ეკრანის გაზიარება (TCP ჩატი + სწრაფი UDP ხმა).", "Voice calls, chat, and screen sharing (TCP chat + low-latency UDP voice)."),
        ["telegram"] = ("Telegram", "communication", true, "დაშიფრული მესენჯერი — შეტყობინებები, არხები და ფაილები.", "Encrypted cloud messenger for messages and media."),
        ["zoom"] = ("Zoom", "communication", true, "ვიდეოკონფერენციებისა და ხმოვანი ზარების პლატფორმა.", "Video meetings and real-time voice/video calls."),
        ["teams"] = ("Microsoft Teams", "communication", true, "სამუშაო შეხვედრები, ჩატი და ფაილების გაზიარება.", "Workplace video meetings and team messaging."),
        ["ms-teams"] = ("Microsoft Teams", "communication", true, "სამუშაო შეხვედრები და კომუნიკაცია.", "Workplace video meetings and messaging."),
        ["slack"] = ("Slack", "communication", true, "გუნდური ჩატი და სამუშაო არხები.", "Team messaging and workspace notifications."),
        ["whatsapp"] = ("WhatsApp", "communication", true, "დაშიფრული მესენჯერი და ზარები.", "End-to-end encrypted messaging and calls."),
        ["steam"] = ("Steam", "gaming", true, "თამაშების პლატფორმა — თამაშების ჩამოტვირთვა, განახლება და ონლაინ მატჩები.", "Gaming storefront — downloads, updates, and multiplayer."),
        ["steamwebhelper"] = ("Steam Overlay", "gaming", true, "Steam-ის მაღაზიისა და თამაშში ჩაშენებული ინტერფეისის ძრავა.", "Steam store and in-game overlay UI helper."),
        ["epicgameslauncher"] = ("Epic Games", "gaming", true, "Epic Games პლატფორმა — თამაშების ჩამოტვირთვა და გაშვება.", "Epic Games Store launcher and updater."),
        ["riotclientservices"] = ("Riot Client", "gaming", true, "Riot Games სერვისი (Valorant / LoL) — ავტორიზაცია და განახლებები.", "Riot Games login, patching, and matchmaking bridge."),
        ["eadesktop"] = ("EA App", "gaming", true, "Electronic Arts თამაშების ლაუნჩერი (Need for Speed და სხვ.).", "EA gaming platform launcher and cloud saves."),
        ["nvcontainer"] = ("NVIDIA Driver", "gaming", true, "NVIDIA RTX ვიდეო ბარათის დრაივერის და ShadowPlay-ს ფონური სერვისი.", "NVIDIA GPU driver telemetry and overlay service."),
        ["nvidia share"] = ("NVIDIA Overlay", "gaming", true, "NVIDIA ეკრანის ჩაწერისა და FPS სტატისტიკის სერვისი.", "NVIDIA GeForce Experience instant replay and FPS overlay."),
        ["code"] = ("VS Code", "dev", true, "პროგრამირების რედაქტორი — კოდი, გაფართოებები და სინქრონიზაცია.", "Code editor — development workspace and extensions."),
        ["antigravity"] = ("Antigravity IDE", "dev", true, "AI დეველოპმენტის გარემო და ინტელექტუალური კოდის ასისტენტი.", "AI development IDE and intelligent agent workspace."),
        ["agy"] = ("Antigravity Agent", "dev", true, "AI აგენტის სერვისი — კომუნიკაცია ღრუბლოვან AI მოდელებთან.", "Antigravity AI agent connecting securely to cloud models."),
        ["claude"] = ("Claude Desktop", "dev", true, "Anthropic Claude AI აპლიკაცია — საუბარი და ასისტენტი.", "Claude AI desktop assistant."),
        ["node"] = ("Node.js", "dev", true, "JavaScript ძრავა — ამუშავებს ლოკალურ ვებ-სერვერებს და ხელსაწყოებს.", "JavaScript runtime running local dev servers or tools."),
        ["python"] = ("Python", "dev", true, "Python სკრიპტების, AI მოდელების ან სერვერების ძრავა.", "Python runtime executing scripts or services."),
        ["git"] = ("Git", "dev", true, "კოდის ვერსიების კონტროლი და GitHub-თან გაცვლა.", "Version control syncing source code with GitHub."),
        ["docker"] = ("Docker", "dev", true, "ლოკალური კონტეინერებისა და სერვისების პლატფორმა.", "Container engine for local apps and databases."),
        ["postman"] = ("Postman", "dev", true, "API მოთხოვნების ტესტირების ინსტრუმენტი.", "HTTP/REST API testing client."),
        ["mongod"] = ("MongoDB", "dev", true, "MongoDB მონაცემთა ბაზის სერვერი.", "Local MongoDB database server."),
        ["corepulse"] = ("CorePulse", "dev", true, "თავად CorePulse — რეალურ დროში აგროვებს და ხატავს შენს ტელემეტრიას.", "CorePulse itself — collecting live sensors and rendering 3D visuals."),
        ["spotify"] = ("Spotify", "media", true, "მუსიკის სტრიმინგი — აუდიო ნაკადის უწყვეტი მიღება.", "Music streaming client receiving live audio packets."),
        ["obs64"] = ("OBS Studio", "media", true, "ეკრანის ჩაწერა და ლაივ-სტრიმინგი (მაღალი GPU და გამავალი ტრაფიკი).", "Live streaming and screen recording (GPU encoding + upload)."),
        ["vlc"] = ("VLC Media", "media", true, "ვიდეო და აუდიო ფაილების დამკვრელი.", "Universal audio and video player."),
        ["audiodg"] = ("Windows Audio", "media", true, "Windows-ის ხმის დამუშავების და დინამიკების/ყურსასმენის ძრავა.", "Windows audio engine handling sound output and effects."),
        ["rvpnservice"] = ("Radmin VPN", "security", true, "Radmin VPN — დაშიფრული ვირტუალური ლოკალური ქსელის გვირაბი.", "Radmin VPN — encrypted virtual LAN tunnel."),
        ["radminvpn"] = ("Radmin VPN", "security", true, "Radmin VPN კლიენტი — უსაფრთხო კავშირი ვირტუალურ ქსელთან.", "Radmin VPN desktop interface."),
        ["msmpeng"] = ("Windows Defender", "security", true, "Windows-ის ჩაშენებული ანტივირუსი — იცავს კომპიუტერს ვირუსებისგან.", "Built-in Windows Defender real-time antivirus shield."),
        ["wireguard"] = ("WireGuard VPN", "security", true, "ულტრა-სწრაფი დაშიფრული VPN გვირაბი.", "High-speed encrypted WireGuard VPN tunnel."),
        ["onedrive"] = ("OneDrive Cloud", "cloud", true, "ფაილების ავტომატური ღრუბლოვანი სინქრონიზაცია Microsoft-თან.", "Microsoft OneDrive cloud backup and file sync."),
        ["backgrounddownload"] = ("Background Update", "cloud", true, "ფონური განახლებების ჩამოტვირთვა (Visual Studio / Windows / აპები).", "Background updater downloading software patches."),
        ["svchost"] = ("Windows Services", "system", true, "Windows-ის ძირითადი ფონური სერვისები (DNS, Wi-Fi, დრო, განახლებები).", "Core Windows service host (DNS, networking, updates, audio)."),
        ["system"] = ("Windows Kernel", "system", true, "ოპერაციული სისტემის ბირთვი — მართავს ჰარდვეარს, მეხსიერებას და ქსელს.", "Windows OS kernel managing drivers, disk, and system sockets."),
        ["explorer"] = ("Windows Desktop", "system", true, "სამუშაო მაგიდა, ტასკბარი და ფაილების მენეჯერი.", "Windows Explorer desktop shell and taskbar."),
        ["dwm"] = ("Desktop Graphics", "system", true, "ეკრანზე ფანჯრებისა და გლუვი ანიმაციების GPU დამხატავი.", "Desktop Window Manager compositing windows on GPU."),
        ["searchhost"] = ("Windows Search", "system", true, "ფაილებისა და აპების სწრაფი ძებნის ინდექსაცია.", "Windows Search quick indexing service."),
        ["powershell"] = ("PowerShell", "dev", true, "Windows ბრძანებების და ავტომატიზაციის ტერმინალი.", "Windows PowerShell automation shell."),
        ["windowsterminal"] = ("Terminal", "dev", true, "თანამედროვე ტერმინალის ფანჯარა.", "Windows Terminal command-line workspace.")
    };

    private static readonly Dictionary<int, PortMeta> PortDb = new()
    {
        [443] = new("HTTPS", true, "დაშიფრული ვებ-კავშირი (HTTPS/TLS) — უსაფრთხოა", "Encrypted HTTPS/TLS web connection — secure"),
        [80] = new("HTTP", false, "დაუშიფრავი ვებ-კავშირი (HTTP) — მონაცემები ღიაა", "Unencrypted HTTP web traffic — plain text"),
        [53] = new("DNS", false, "საიტის მისამართის მოძებნა (DNS)", "Domain name lookup (DNS)"),
        [853] = new("DoT", true, "დაშიფრული DNS მოთხოვნა", "Encrypted DNS over TLS"),
        [22] = new("SSH", true, "დაშიფრული სერვერული კავშირი (SSH)", "Encrypted SSH remote shell"),
        [3389] = new("RDP", true, "დისტანციური სამუშაო მაგიდა (RDP)", "Remote Desktop Protocol"),
        [445] = new("SMB", false, "ლოკალური ფაილების გაზიარება (Windows SMB)", "Local network file sharing (SMB)"),
        [3478] = new("Voice/STUN", true, "ხმოვანი/ვიდეო ზარის არხი (WebRTC)", "Voice/video call traversal (STUN/WebRTC)"),
        [1935] = new("RTMP", false, "ლაივ-ვიდეოს ტრანსლაცია (RTMP)", "Live video streaming broadcast"),
        [5228] = new("Push", true, "Google შეტყობინებების არხი", "Google real-time push channel"),
        [5432] = new("Postgres", false, "PostgreSQL მონაცემთა ბაზა", "PostgreSQL database server"),
        [27017] = new("MongoDB", false, "MongoDB მონაცემთა ბაზა", "MongoDB database server"),
        [3000] = new("Dev HTTP", false, "ლოკალური დეველოპმენტ სერვერი", "Local web dev server"),
        [5173] = new("Vite Dev", false, "ლოკალური Vite სერვერი", "Local Vite dev server"),
        [8080] = new("HTTP Alt", false, "ალტერნატიული ვებ ან პროქსი პორტი", "Alternate web/proxy port")
    };

    public static ProcessMeta DescribeProcess(string? rawName)
    {
        string key = (rawName ?? "unknown").Trim().ToLowerInvariant();
        if (key.EndsWith(".exe")) key = key[..^4];

        if (ProcessDb.TryGetValue(key, out var hit))
        {
            var cat = Categories[hit.Cat];
            return new ProcessMeta(key, hit.Title, hit.Cat, cat, hit.Safe, true, hit.Ka, hit.En);
        }

        string category = "app";
        bool recognized = false;
        if (Regex.IsMatch(key, "game|unity|unreal|valorant|cs2|dota|gta|nfs|stronghold|generals|ea|riot|epic|steam|nvidia|amd"))
        { category = "gaming"; recognized = true; }
        else if (Regex.IsMatch(key, "vpn|defender|guard|shield|antivirus|firewall|wireguard|openvpn"))
        { category = "security"; recognized = true; }
        else if (Regex.IsMatch(key, "chrome|edge|firefox|browser|opera|vivaldi|webview"))
        { category = "browser"; recognized = true; }
        else if (Regex.IsMatch(key, "discord|teams|zoom|skype|viber|whatsapp|telegram|slack"))
        { category = "communication"; recognized = true; }
        else if (Regex.IsMatch(key, "node|python|java|dotnet|code|studio|git|docker|sql|mongo|vite|cargo|rustc|msbuild|vbcscompiler"))
        { category = "dev"; recognized = true; }
        else if (Regex.IsMatch(key, "spotify|vlc|obs|music|audio|media|ffmpeg"))
        { category = "media"; recognized = true; }
        else if (Regex.IsMatch(key, "update|onedrive|dropbox|drive|sync|cloud"))
        { category = "cloud"; recognized = true; }
        else if (Regex.IsMatch(key, "win|svc|host|sys|runtime|broker|task|font|spool|lsass|csrss|services|wmi|shell|startmenu|widgets|ctfmon|conhost|dllhost|sihost|textinput|smartscreen|securityhealth"))
        { category = "system"; recognized = true; }

        string pretty = string.IsNullOrWhiteSpace(rawName)
            ? "Unknown"
            : Regex.Replace(rawName.Replace(".exe", "", StringComparison.OrdinalIgnoreCase), "[_-]+", " ");
        if (pretty.Length > 0) pretty = char.ToUpper(pretty[0]) + pretty[1..];

        var cMeta = Categories[category];
        string ka = category switch
        {
            "gaming" => "თამაში ან 3D გრაფიკული პროცესი — აქტიურად იყენებს ვიდეო ბარათს ან ქსელს.",
            "security" => "უსაფრთხოების ან VPN სერვისი — იცავს კავშირს.",
            "browser" => "ბრაუზერის კომპონენტი — მუშაობს ინტერნეტ გვერდებთან.",
            "communication" => "საკომუნიკაციო აპლიკაცია — ჩატი ან ზარები.",
            "dev" => "დეველოპმენტის ინსტრუმენტი, კომპილატორი ან ლოკალური სერვერი.",
            "media" => "აუდიო/ვიდეო დამკვრელი ან სტრიმინგის პროცესი.",
            "cloud" => "ღრუბლოვანი სინქრონიზაცია ან აპლიკაციის განახლება.",
            "system" => "Windows-ის შიდა სისტემური ფონური სერვისი.",
            _ => "მომხმარებლის ან ფონური აპლიკაცია — დააჭირე ფაილის ადგილმდებარეობის შესამოწმებლად."
        };
        string en = category switch
        {
            "gaming" => "Game or 3D graphics engine utilizing GPU or multiplayer servers.",
            "security" => "Security or encrypted VPN service.",
            "browser" => "Web browser component handling online pages and media.",
            "communication" => "Chat, voice, or video calling application.",
            "dev" => "Developer tool, compiler, or local server runtime.",
            "media" => "Audio/video playback or streaming process.",
            "cloud" => "Cloud storage sync or background software updater.",
            "system" => "Internal Windows background OS service.",
            _ => "Desktop or background process — click to inspect its executable path."
        };

        return new ProcessMeta(key, pretty, category, cMeta, category is "system" or "security", recognized, ka, en);
    }

    public static PortMeta DescribePort(int port, string proto)
    {
        if (PortDb.TryGetValue(port, out var hit)) return hit;
        if (port is >= 27000 and <= 27050)
            return new("Game", false, "ონლაინ თამაშის სერვერის პორტი (Steam/Source)", "Online game server port (Steam/Source)");
        if (port is >= 50000 and <= 65535 && proto.StartsWith("UDP", StringComparison.OrdinalIgnoreCase))
            return new("Voice/UDP", true, "სწრაფი ხმოვანი, ვიდეო ან თამაშის UDP არხი", "Low-latency voice, video, or game UDP channel");
        if (port is >= 8000 and <= 9999 or 8443)
            return new(port == 8443 ? "HTTPS" : "App", port == 8443, $"აპლიკაციის პორტი ({port})", $"Application service port ({port})");
        return new(proto, port is 443 or 8443 or 993 or 465, $"ქსელური პორტი {port} ({proto})", $"Network port {port} ({proto})");
    }
}
