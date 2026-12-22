# Backup and reset configuration script for Windows 11.

enum Filter {
    Whitelist
    Blacklist
    Regex
    Smart
}

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$BackupRoot = 'C:\backup'
$ZipPath = 'C:\backup.zip'
$MetaRoot = Join-Path $BackupRoot '.meta'
$CustomRulesPath = 'C:\custom\.backup-rules.json'

$SmartJunkDirs = @('node_modules', '.vs', '__pycache__', '.pytest_cache', '.mypy_cache', '.gradle', '.cache', 'CMakeFiles')
$SmartKeepIgnored = @('.env', '.env.*', '*.local.json', '*.local.toml', 'CMakeUserPresets.json', '*.user')

$BackupItems = [ordered]@{
    custom         = @{
        Name   = "C:\custom (smart, see 'Choose C:\custom folders')"
        Source = "C:\custom"
        Filter = @{ Type = [Filter]::Smart; Paths = @() }
    }
    IDA            = @{
        Name     = "IDA Pro (plugins, themes, cfg, license, registry)"
        Source   = "$env:APPDATA\Hex-Rays\IDA Pro"
        Filter   = @{
            Type  = [Filter]::Whitelist
            Paths = @("cfg", "plugins", "themes", "idapro.hexlic", "ida-config.json", "idapythonrc.py", "idauser.cfg")
        }
        Registry = @('HKCU\Software\Hex-Rays')
    }
    BinaryNinja    = @{
        Name   = "Binary Ninja Settings"
        Source = "$env:APPDATA\Binary Ninja"
        Filter = @{
            Type  = [Filter]::Whitelist
            Paths = @("settings.json", "keybindings.json", "startup.py", "snippets", "plugins", "themes", "signatures", "license.dat")
        }
    }
    Ghidra         = @{
        Name   = "Ghidra User Settings"
        Source = "$env:APPDATA\ghidra"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @() }
    }
    ShareX         = @{
        Name   = "ShareX Settings"
        Source = "$env:USERPROFILE\Documents\ShareX"
        Filter = @{
            Type  = [Filter]::Whitelist
            Paths = @("ApplicationConfig.json", "HotkeysConfig.json")
        }
    }
    FlowLauncher   = @{
        Name   = "FlowLauncher Settings"
        Source = "$env:APPDATA\FlowLauncher"
        Filter = @{
            Type  = [Filter]::Whitelist
            Paths = @("Settings", "Plugins", "Environments")
        }
    }
    PowerToys      = @{
        Name   = "PowerToys Settings"
        Source = "$env:LOCALAPPDATA\Microsoft\PowerToys"
        Filter = @{
            Type  = [Filter]::Blacklist
            Paths = @("RunnerLogs", "etw", "UpdateState.json", "settings.json.cli-lock")
        }
    }
    Terminal       = @{
        Name   = "Windows Terminal Settings"
        Source = "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("settings.json") }
    }
    PowerShell     = @{
        Name   = "PowerShell Profile (Custom Link)"
        Source = "$env:USERPROFILE\Documents\Powershell"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("Microsoft.PowerShell_profile.ps1") }
    }
    GitSsh         = @{
        Name   = "Git config + SSH keys"
        Source = "$env:USERPROFILE"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @(".gitconfig", ".ssh") }
    }
    AiCli          = @{
        Name   = "Claude / Codex CLI config (no sessions)"
        Source = "$env:USERPROFILE"
        Filter = @{
            Type  = [Filter]::Whitelist
            Paths = @(".claude\settings.json", ".claude\CLAUDE.md", ".claude\skills", ".claude\agents", ".claude\commands",
                ".codex\config.toml", ".codex\AGENTS.md", ".codex\prompts")
        }
    }
    Vencord        = @{
        Name   = "Vencord Settings + Themes"
        Source = "$env:APPDATA\Vencord"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("settings", "themes") }
    }
    OBS            = @{
        Name   = "OBS Studio Settings"
        Source = "$env:APPDATA\obs-studio"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("basic", "global.ini", "service.json") }
    }
    Mpv            = @{
        Name   = "MPV Profile"
        Source = "$env:APPDATA\mpv"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @() }
    }
    Foobar2000     = @{
        Name   = "foobar2000 Config + Playlists"
        Source = "$env:APPDATA\foobar2000-v2"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @() }
    }
    OpenRGB        = @{
        Name   = "OpenRGB Profiles"
        Source = "$env:APPDATA\OpenRGB"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @("logs") }
    }
    GHub           = @{
        Name   = "Logitech G HUB Settings (close G HUB first)"
        Source = "$env:LOCALAPPDATA\LGHUB"
        Filter = @{ Type = [Filter]::Regex; Paths = @('^settings\.db') }
    }
    qBittorrent    = @{
        Name   = "qBittorrent Settings"
        Source = "$env:APPDATA\qBittorrent"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @() }
    }
    WinRar         = @{
        Name   = "Winrar Activation"
        Source = "C:\Program Files\WinRAR"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("rarreg.key") }
    }
    Windhawk       = @{
        Name     = "Windhawk Mods and Sources (admin for registry)"
        Source   = "$env:ProgramData\Windhawk"
        Filter   = @{
            Type  = [Filter]::Whitelist
            Paths = @("Engine", "ModsSource", "EditorWorkspace", "EditorWorkspaces", "userprofile.json")
        }
        Registry = @('HKLM\SOFTWARE\Windhawk')
    }
    SteamUserdata  = @{
        Name   = "Steam userdata (per-game cloud/local configs)"
        Source = "${env:ProgramFiles(x86)}\Steam\userdata"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @() }
    }
    CS2            = @{
        Name   = "CS:2 Config"
        Source = "${env:ProgramFiles(x86)}\Steam\steamapps\common\Counter-Strike Global Offensive\game\csgo\cfg"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("usercfg", "ae.cfg", "autoexec.cfg", "ez.cfg") }
    }
    Portal2        = @{
        Name   = "Portal 2 Config + Sar"
        Source = "${env:ProgramFiles(x86)}\Steam\steamapps\common\Portal 2\portal2"
        Filter = @{ Type = [Filter]::Whitelist; Paths = @("cfg", "sar.dll") }
    }
    Openplanet     = @{
        Name   = "Trackmania Openplanet Profile"
        Source = "$env:USERPROFILE\OpenplanetNext"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @("Openplanet.log", "Openplanet-Old.log") }
    }
    TrackmaniaDocs = @{
        Name   = "Trackmania Documents (items, blocks, replays)"
        Source = "$env:USERPROFILE\Documents\Trackmania"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @("Cache") }
    }
    PrismLauncher  = @{
        Name   = "PrismLauncher Instances (saves, mods ~8GB)"
        Source = "$env:APPDATA\PrismLauncher"
        Filter = @{
            Type  = [Filter]::Whitelist
            Paths = @("instances", "icons", "skins", "prismlauncher.cfg", "accounts.json")
        }
    }
    Desktop        = @{
        Name   = "Desktop"
        Source = "$env:USERPROFILE\Desktop"
        Filter = @{ Type = [Filter]::Blacklist; Paths = @("desktop.ini") }
    }
}

$Packages = [ordered]@{
    main          = @("Discord.Discord", "RARLab.WinRAR", "7zip.7zip", "ShareX.ShareX", "Brave.Brave", "Valve.Steam", "Bitwarden.Bitwarden", "SublimeHQ.SublimeText.4", "Flow-Launcher.Flow-Launcher", "AutoHotkey.AutoHotkey", "Gyan.FFmpeg", "Spotify.Spotify", "PeterPawlowski.foobar2000", "qBittorrent.qBittorrent", "LocalSend.LocalSend", "Tailscale.Tailscale", "Voidstar.FilePilot", "AntibodySoftware.WizTree")
    code          = @("Microsoft.VisualStudio.Community", "Git.Git", "GitHub.cli", "ajeetdsouza.zoxide", "ZedIndustries.Zed", "Microsoft.VisualStudioCode", "Microsoft.WindowsTerminal", "DEVCOM.Lua", "Python.Python.3.13", "astral-sh.uv", "OpenJS.NodeJS", "Oven-sh.Bun", "DenoLand.Deno", "Rustlang.Rustup", "Kitware.CMake", "Ninja-build.Ninja", "LLVM.LLVM", "yt-dlp.yt-dlp", "Microsoft.PowerShell")
    reversing     = @("Vector35.BinaryNinja", "Microsoft.WinDbg", "WinsiderSS.SystemInformer", "WiresharkFoundation.Wireshark", "EclipseAdoptium.Temurin.21.JDK")
    customization = @("winaero.tweaker", "Vendicated.Vencord", "JanDeDobbeleer.OhMyPosh", "Microsoft.PowerToys", "MacType.MacType", "LianLi.LConnect3", "OpenRGB.OpenRGB", "Logitech.GHUB")
    games         = @("PrismLauncher.PrismLauncher", "TeamSpeakSystems.TeamSpeakClient")
    streaming     = @("PrivateInternetAccess.PrivateInternetAccess", "Stremio.Stremio")
    faceit        = @("FACEITLTD.FACEITClient", "FACEITLTD.FACEITAC")
}

function Read-KeyCode {
    return $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown").VirtualKeyCode
}

function Show-YesNoPrompt {
    param (
        [bool]$Default = $true
    )

    while ($true) {
        $Key = Read-KeyCode
        switch ($Key) {
            89 { return $true }
            78 { return $false }
            13 { return $Default }
            27 { return $false }
        }
    }
}

function Show-MultiSelectMenu {
    param (
        [Parameter(Mandatory)][string[]]$Items,
        [string[]]$Labels,
        [string]$Prompt = "Select options:",
        [bool]$DefaultSelected = $false
    )

    if (-not $Labels) { $Labels = $Items }
    $Selected = @($DefaultSelected) * $Items.Count
    $CurrentIndex = 0
    $done = $false

    while (-not $done) {
        Clear-Host
        Write-Host "$Prompt" -ForegroundColor Cyan
        Write-Host "Space toggle, A all/none, Enter confirm, Esc cancel" -ForegroundColor DarkGray
        for ($i = 0; $i -lt $Items.Count; $i++) {
            $mark = if ($Selected[$i]) { "X" } else { " " }
            if ($CurrentIndex -eq $i) {
                Write-Host "> [$mark] $($Labels[$i])" -ForegroundColor Yellow
            } else {
                Write-Host "  [$mark] $($Labels[$i])"
            }
        }

        $Key = Read-KeyCode
        switch ($Key) {
            27 { return @() }
            38 { $CurrentIndex = ($CurrentIndex - 1 + $Items.Count) % $Items.Count }
            40 { $CurrentIndex = ($CurrentIndex + 1) % $Items.Count }
            32 { $Selected[$CurrentIndex] = -not $Selected[$CurrentIndex] }
            65 {
                $all = -not ($Selected -notcontains $true)
                for ($i = 0; $i -lt $Selected.Count; $i++) { $Selected[$i] = -not $all }
            }
            13 { $done = $true }
        }
    }

    $result = @()
    for ($i = 0; $i -lt $Items.Count; $i++) { if ($Selected[$i]) { $result += $Items[$i] } }
    return $result
}

function Show-MultiSelectHierarchicalMenu {
    param (
        [System.Collections.IDictionary]$Items,
        [string]$Prompt = "Select items to install"
    )

    $groupKeys = @($Items.Keys)
    $groupStates = @{}
    $itemStates = @{}
    $expanded = @{}

    foreach ($group in $groupKeys) {
        $groupStates[$group] = $false
        $expanded[$group] = $false
        foreach ($pkg in $Items[$group]) {
            $itemStates["$group|$pkg"] = $false
        }
    }

    $selectedIndex = 0

    function Render {
        Clear-Host
        Write-Host "$Prompt" -ForegroundColor Cyan
        $flatView = @()
        foreach ($group in $groupKeys) {
            $gState = if ($groupStates[$group]) { "X" } else { " " }
            $prefix = if ($expanded[$group]) { "v" } else { ">" }
            $flatView += [pscustomobject]@{ Type = "group"; Group = $group; Text = "[$gState] $group $prefix" }
            if ($expanded[$group]) {
                foreach ($pkg in $Items[$group]) {
                    $pState = if ($itemStates["$group|$pkg"]) { "X" } else { " " }
                    $flatView += [pscustomobject]@{ Type = "item"; Group = $group; Id = $pkg; Text = "  [$pState] $pkg" }
                }
            }
        }

        for ($i = 0; $i -lt $flatView.Count; $i++) {
            if ($i -eq $selectedIndex) {
                Write-Host "> $($flatView[$i].Text)" -ForegroundColor Yellow
            } else {
                Write-Host "  $($flatView[$i].Text)"
            }
        }
        return $flatView
    }

    $done = $false
    while (-not $done) {
        $flatView = Render
        $line = $flatView[$selectedIndex]
        $key = Read-KeyCode

        switch ($key) {
            38 { $selectedIndex = ($selectedIndex - 1 + $flatView.Count) % $flatView.Count }
            40 { $selectedIndex = ($selectedIndex + 1) % $flatView.Count }
            37 {
                $expanded[$line.Group] = $false
                if ($line.Type -eq "item") {
                    for ($i = 0; $i -lt $flatView.Count; $i++) {
                        if ($flatView[$i].Type -eq "group" -and $flatView[$i].Group -eq $line.Group) { $selectedIndex = $i; break }
                    }
                }
            }
            39 { if ($line.Type -eq "group") { $expanded[$line.Group] = $true } }
            32 {
                if ($line.Type -eq "group") {
                    $groupStates[$line.Group] = -not $groupStates[$line.Group]
                    foreach ($pkg in $Items[$line.Group]) {
                        $itemStates["$($line.Group)|$pkg"] = $groupStates[$line.Group]
                    }
                } else {
                    $k = "$($line.Group)|$($line.Id)"
                    $itemStates[$k] = -not $itemStates[$k]
                    $allSelected = $true
                    foreach ($pkg in $Items[$line.Group]) {
                        if (-not $itemStates["$($line.Group)|$pkg"]) { $allSelected = $false; break }
                    }
                    $groupStates[$line.Group] = $allSelected
                }
            }
            13 { $done = $true }
            27 { return @{} }
        }
    }

    $result = @{}
    foreach ($group in $groupKeys) {
        $selectedPkgs = @()
        foreach ($pkg in $Items[$group]) {
            if ($itemStates["$group|$pkg"]) { $selectedPkgs += $pkg }
        }
        if ($selectedPkgs.Count -gt 0) { $result[$group] = $selectedPkgs }
    }
    return $result
}

function Show-SingleSelectMenu {
    param (
        [Parameter(Mandatory)] $Items,
        [string] $Prompt = "Select an option:"
    )

    $CurrentIndex = 0
    $done = $false

    while (-not $done) {
        Clear-Host
        Write-Host "$Prompt" -ForegroundColor Cyan

        for ($i = 0; $i -lt $Items.Count; $i++) {
            $optionNumber = $i + 1
            if ($i -eq $CurrentIndex) {
                Write-Host "> [$optionNumber] $($Items[$i])" -ForegroundColor Yellow
            } elseif ($optionNumber -gt 9) {
                Write-Host "  [X] $($Items[$i])" -ForegroundColor DarkGray
            } else {
                Write-Host "  [$optionNumber] $($Items[$i])"
            }
        }

        $Key = Read-KeyCode
        if ($Key -ge 49 -and $Key -le 57) {
            $inputIndex = [int]$Key - 49
            if ($inputIndex -lt $Items.Count) {
                $CurrentIndex = $inputIndex
                $done = $true
            }
        }

        switch ($Key) {
            13 { $done = $true }
            38 { $CurrentIndex = ($CurrentIndex - 1 + $Items.Count) % $Items.Count }
            40 { $CurrentIndex = ($CurrentIndex + 1) % $Items.Count }
        }
    }

    return $Items[$CurrentIndex]
}

function Format-Size {
    param([double]$Bytes)
    if ($Bytes -ge 1GB) { return "{0:N1} GB" -f ($Bytes / 1GB) }
    if ($Bytes -ge 1MB) { return "{0:N0} MB" -f ($Bytes / 1MB) }
    if ($Bytes -ge 1KB) { return "{0:N0} KB" -f ($Bytes / 1KB) }
    return "$Bytes B"
}

function Get-DirSize {
    param([string]$Path)
    $out = & robocopy.exe $Path.TrimEnd('\') 'C:\__robocopy_size_probe__' /L /E /XJ /NFL /NDL /NJH /BYTES /R:0 /W:0 /NP 2>$null
    foreach ($line in $out) {
        if ($line -match '^\s*Bytes\s*:\s*(\d+)') { return [int64]$Matches[1] }
    }
    return [int64]0
}

function Test-IsAdmin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    return (New-Object Security.Principal.WindowsPrincipal $id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Copy-OneFile {
    param([string]$From, [string]$To)

    $dir = [System.IO.Path]::GetDirectoryName($To)
    if (-not [System.IO.Directory]::Exists($dir)) { [void][System.IO.Directory]::CreateDirectory($dir) }
    try {
        [System.IO.File]::Copy($From, $To, $true)
        return
    } catch {}
    try {
        $in = [System.IO.File]::Open($From, 'Open', 'Read', 'ReadWrite, Delete')
        try {
            $out = [System.IO.File]::Create($To)
            try { $in.CopyTo($out) } finally { $out.Dispose() }
        } finally { $in.Dispose() }
    } catch {
        Write-Warning "Skipped locked file: $From"
    }
}

function Copy-Dir {
    param(
        [string]$From,
        [string]$To,
        [string[]]$ExcludeDirs = @(),
        [string[]]$ExcludeFiles = @()
    )

    $rc = @($From.TrimEnd('\'), $To.TrimEnd('\'), '/E', '/XJ', '/R:1', '/W:1', '/MT:16', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    if ($ExcludeDirs.Count) { $rc += '/XD'; $rc += $ExcludeDirs }
    if ($ExcludeFiles.Count) { $rc += '/XF'; $rc += $ExcludeFiles }
    & robocopy.exe @rc | Out-Null
    if ($LASTEXITCODE -ge 8) { Write-Warning "Some files could not be copied from $From (robocopy exit $LASTEXITCODE). Close the app and retry." }
}

function Copy-Path {
    param([string]$From, [string]$To)
    if ([System.IO.Directory]::Exists($From)) { Copy-Dir $From $To }
    elseif ([System.IO.File]::Exists($From)) { Copy-OneFile $From $To }
}

function Get-CustomRules {
    $rules = [pscustomobject]@{ exclude = @(); include = @() }
    if (Test-Path -LiteralPath $CustomRulesPath) {
        try {
            $loaded = Get-Content -LiteralPath $CustomRulesPath -Raw | ConvertFrom-Json
            if ($loaded.exclude) { $rules.exclude = @($loaded.exclude) }
            if ($loaded.include) { $rules.include = @($loaded.include) }
        } catch {
            Write-Warning "Could not read $CustomRulesPath : $_"
        }
    }
    return $rules
}

function Save-CustomRules {
    param($Rules)
    $json = [pscustomobject]@{ exclude = @($Rules.exclude | Sort-Object); include = @($Rules.include | Sort-Object) } | ConvertTo-Json
    [System.IO.File]::WriteAllText($CustomRulesPath, $json)
}

function Invoke-Git {
    param([string]$Repo)
    & git -c safe.directory=* -c core.quotepath=off -C $Repo @args 2>$null
}

function Test-KeepIgnored {
    param([string]$RelPath)
    $leaf = Split-Path $RelPath -Leaf
    foreach ($pattern in $SmartKeepIgnored) {
        if ($leaf -like $pattern) { return $true }
    }
    return $false
}

function Find-SmartRepos {
    param($State, [string]$Dir)

    $rel = Get-SmartRel $State $Dir
    if ($rel -and $State.Exclude.Contains($rel)) { [void]$State.SkipDirs.Add($Dir); return }
    if (Test-Path -LiteralPath (Join-Path $Dir '.git')) {
        [void]$State.RepoDirs.Add($Dir)
        [void]$State.SkipDirs.Add($Dir)
        return
    }

    try {
        $children = ([System.IO.DirectoryInfo]$Dir).GetDirectories()
    } catch {
        return
    }
    foreach ($child in $children) {
        if ($child.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { continue }
        if ($SmartJunkDirs -contains $child.Name -or $child.Name -like 'cmake-build-*') { continue }
        Find-SmartRepos $State $child.FullName
    }
}

function Get-SmartRel {
    param($State, [string]$Path)
    if ($Path.Length -le $State.Source.Length) { return '' }
    return $Path.Substring($State.Source.Length + 1)
}

function Backup-Repo {
    param($State, [string]$Repo)

    $rel = Get-SmartRel $State $Repo
    $target = if ($rel) { Join-Path $State.Dest $rel } else { $State.Dest }

    $head = Invoke-Git $Repo rev-parse HEAD | Select-Object -First 1
    if (-not $head) {
        Write-Warning "  git failed in $rel, copying everything except junk folders"
        Copy-Dir $Repo $target -ExcludeDirs $SmartJunkDirs
        return
    }

    $url = Invoke-Git $Repo remote get-url origin | Select-Object -First 1
    $branch = Invoke-Git $Repo rev-parse --abbrev-ref HEAD | Select-Object -First 1
    $dirty = (Invoke-Git $Repo status --porcelain).Count
    $unpushed = -1
    if ($url) {
        $count = Invoke-Git $Repo rev-list --count --branches --not --remotes | Select-Object -First 1
        if ($count -match '^\d+$') { $unpushed = [int]$count }
        if (Invoke-Git $Repo rev-parse --verify --quiet refs/stash) { $unpushed++ }
    }

    $ignored = Invoke-Git $Repo ls-files -o -i --exclude-standard --directory
    $keep = @($ignored | Where-Object { $_ -and -not $_.EndsWith('/') -and (Test-KeepIgnored $_) })

    $mode = 'clone'
    if (-not ($url -and $dirty -eq 0 -and $unpushed -eq 0)) {
        $mode = 'files'
        foreach ($f in (Invoke-Git $Repo ls-files -co --exclude-standard)) {
            if (-not $f) { continue }
            $f = $f.TrimEnd('/')
            $src = Join-Path $Repo ($f -replace '/', '\')
            if ([System.IO.File]::Exists($src)) {
                Copy-OneFile $src (Join-Path $target ($f -replace '/', '\'))
            } elseif ([System.IO.Directory]::Exists($src)) {
                if (Test-Path -LiteralPath (Join-Path $src '.git')) { Backup-Repo $State $src }
                else { Copy-Dir $src (Join-Path $target ($f -replace '/', '\')) -ExcludeDirs $SmartJunkDirs }
            }
        }
        $gitDir = Join-Path $Repo '.git'
        if ((-not $url -or $unpushed -ne 0) -and [System.IO.Directory]::Exists($gitDir)) {
            Copy-Dir $gitDir (Join-Path $target '.git')
            $mode = 'files+git'
        }
    }

    foreach ($k in $keep) {
        Copy-OneFile (Join-Path $Repo ($k -replace '/', '\')) (Join-Path $target ($k -replace '/', '\'))
    }

    foreach ($inc in $State.Include) {
        if ($rel -and $inc.StartsWith("$rel\", [System.StringComparison]::OrdinalIgnoreCase)) {
            Copy-Path (Join-Path $State.Source $inc) (Join-Path $State.Dest $inc)
        }
    }

    $skipped = @($ignored | Where-Object { $_ -and $_.EndsWith('/') } | Select-Object -First 4)
    $note = switch ($mode) {
        'clone' { "clean + pushed, will re-clone" }
        'files' { if ($dirty) { "$dirty changed, copying working tree" } else { "detached or unknown remote state, copying working tree" } }
        'files+git' { if ($url) { "$unpushed unpushed commits, copying working tree + .git" } else { "no remote, copying working tree + .git" } }
    }
    Write-Host ("  {0,-45} {1}" -f $rel, $note) -ForegroundColor DarkGray
    if ($skipped.Count) { Write-Host ("  {0,-45} ignored: {1}" -f '', ($skipped -join ' ')) -ForegroundColor DarkGray }

    [void]$State.Repos.Add([pscustomobject]@{ path = $rel; url = $url; branch = $branch; commit = $head; mode = $mode })
}

function Backup-Smart {
    param([string]$Source, [string]$Dest, [string]$MetaDir)

    $rules = Get-CustomRules
    $State = @{
        Source   = $Source.TrimEnd('\')
        Dest     = $Dest
        Exclude  = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
        Include  = @($rules.include)
        RepoDirs = New-Object System.Collections.ArrayList
        SkipDirs = New-Object System.Collections.ArrayList
        Repos    = New-Object System.Collections.ArrayList
    }
    foreach ($e in $rules.exclude) { [void]$State.Exclude.Add($e.TrimEnd('\')) }
    if ($rules.exclude.Count) { Write-Host "  excluded by rules: $($rules.exclude -join ', ')" -ForegroundColor DarkGray }

    $hasGit = [bool](Get-Command git -ErrorAction SilentlyContinue)
    if ($hasGit) {
        Find-SmartRepos $State $State.Source
    } else {
        Write-Warning "git not found, repos are copied without .gitignore filtering"
        foreach ($e in $rules.exclude) { [void]$State.SkipDirs.Add((Join-Path $State.Source $e)) }
    }

    Copy-Dir $State.Source $Dest -ExcludeDirs (@($State.SkipDirs) + $SmartJunkDirs + @('cmake-build-*'))
    foreach ($repo in $State.RepoDirs) { Backup-Repo $State $repo }

    New-Item -ItemType Directory -Path $MetaDir -Force | Out-Null
    $State.Repos | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $MetaDir 'repos.json') -Encoding UTF8
}

function Restore-SmartRepos {
    param([string]$Source, [string]$MetaDir)

    $manifest = Join-Path $MetaDir 'repos.json'
    if (-not (Test-Path -LiteralPath $manifest)) { return }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        Write-Warning "git not installed, skipping re-clone of repos. Install Git and restore again."
        return
    }
    $repos = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
    foreach ($repo in $repos) {
        if ($repo.mode -ne 'clone' -or -not $repo.url) { continue }
        $target = Join-Path $Source $repo.path
        if (Test-Path -LiteralPath (Join-Path $target '.git')) { continue }
        Write-Host "  cloning $($repo.path)" -ForegroundColor DarkGray
        $tmp = "$target.__clone"
        & git clone --quiet $repo.url $tmp
        if ($LASTEXITCODE -ne 0) { Write-Warning "  clone failed: $($repo.url)"; continue }
        if ($repo.branch -and $repo.branch -ne 'HEAD') { & git -C $tmp checkout --quiet $repo.branch 2>$null }
        else { & git -C $tmp checkout --quiet $repo.commit 2>$null }
        New-Item -ItemType Directory -Path $target -Force | Out-Null
        Copy-Dir $tmp $target
        & cmd.exe /d /c rd /s /q $tmp
    }
}

function Backup-Registry {
    param([string[]]$Keys, [string]$MetaDir)

    New-Item -ItemType Directory -Path $MetaDir -Force | Out-Null
    $i = 0
    foreach ($key in $Keys) {
        $psKey = 'Registry::' + ($key -replace '^HKCU', 'HKEY_CURRENT_USER' -replace '^HKLM', 'HKEY_LOCAL_MACHINE')
        if (-not (Test-Path $psKey)) { continue }
        $file = Join-Path $MetaDir ("registry{0}.reg" -f $i++)
        & reg.exe export $key $file /y | Out-Null
        if ($LASTEXITCODE -ne 0) { Write-Warning "Could not export $key. Re-run as Administrator for HKLM keys." }
    }
}

function Restore-Registry {
    param([string]$MetaDir)
    foreach ($file in (Get-ChildItem -LiteralPath $MetaDir -Filter 'registry*.reg' -ErrorAction SilentlyContinue)) {
        & reg.exe import $file.FullName 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) { Write-Warning "Could not import $($file.Name). Re-run as Administrator for HKLM keys." }
    }
}

function Backup-Item {
    param([string]$Key, [hashtable]$Item)

    $dest = Join-Path $BackupRoot $Key
    $meta = Join-Path $MetaRoot $Key
    $source = $Item.Source.TrimEnd('\')
    if (-not (Test-Path -LiteralPath $source)) {
        Write-Warning "Source not found for $Key : $source"
        return
    }
    New-Item -ItemType Directory -Path $dest -Force | Out-Null
    $paths = @($Item.Filter.Paths)

    switch ($Item.Filter.Type) {
        'Whitelist' {
            foreach ($p in $paths) { Copy-Path (Join-Path $source $p) (Join-Path $dest $p) }
        }
        'Blacklist' {
            $xd = @(); $xf = @()
            foreach ($p in $paths) {
                $full = Join-Path $source $p
                if ([System.IO.Directory]::Exists($full)) { $xd += $full } else { $xf += $full }
            }
            Copy-Dir $source $dest -ExcludeDirs $xd -ExcludeFiles $xf
        }
        'Regex' {
            foreach ($file in (Get-ChildItem -LiteralPath $source -Recurse -Force -File -ErrorAction SilentlyContinue)) {
                $rel = $file.FullName.Substring($source.Length).TrimStart('\')
                if ($paths | Where-Object { $rel -match $_ }) { Copy-OneFile $file.FullName (Join-Path $dest $rel) }
            }
        }
        'Smart' {
            Backup-Smart $source $dest $meta
        }
    }

    if ($Item.Registry) { Backup-Registry $Item.Registry $meta }
    Write-Host ("Backed up: {0,-16} {1}" -f $Key, (Format-Size (Get-DirSize $dest))) -ForegroundColor Green
}

function Restore-Item {
    param([string]$Key, [hashtable]$Item)

    $backupPath = Join-Path $BackupRoot $Key
    $meta = Join-Path $MetaRoot $Key
    New-Item -ItemType Directory -Path $Item.Source -Force | Out-Null
    if ($Item.Filter.Type -eq 'Smart') { Restore-SmartRepos $Item.Source $meta }
    Copy-Dir $backupPath $Item.Source
    Restore-Registry $meta
    Write-Host "Restored: $Key" -ForegroundColor Green
}

function Clear-BackupFolder {
    if (Test-Path -LiteralPath $BackupRoot) {
        Write-Host "Deleting old $BackupRoot ..." -ForegroundColor DarkGray
        & cmd.exe /d /c rd /s /q $BackupRoot
        if (Test-Path -LiteralPath $BackupRoot) {
            Write-Warning "Could not fully delete $BackupRoot (files in use?)."
            return $false
        }
    }
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
    return $true
}

function Zip-BackupFolder {
    if (-not (Test-Path -LiteralPath $BackupRoot)) {
        Write-Warning "Backup folder not found: $BackupRoot"
        return
    }
    Write-Host "Compress? Y = smaller/slower, n = store only (fast, best for video) (Y/n)" -ForegroundColor Cyan
    $compress = Show-YesNoPrompt
    if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }

    $entries = @(Get-ChildItem -LiteralPath $BackupRoot -Force -Name)
    $opts = if ($compress) { @() } else { @('--options', 'zip:compression=store') }
    Write-Host "Zipping $BackupRoot -> $ZipPath ..." -ForegroundColor DarkGray
    & "$env:SystemRoot\System32\tar.exe" -a -c -f $ZipPath @opts -C $BackupRoot @entries
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Backup zipped to $ZipPath ($(Format-Size (Get-Item -LiteralPath $ZipPath).Length))" -ForegroundColor Green
    } else {
        Write-Warning "tar exited with $LASTEXITCODE"
    }
}

function Unzip-BackupIfNeeded {
    if (-not (Test-Path -LiteralPath $BackupRoot) -and (Test-Path -LiteralPath $ZipPath)) {
        New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
        & "$env:SystemRoot\System32\tar.exe" -x -f $ZipPath -C $BackupRoot
        Write-Host "Unzipped backup from $ZipPath" -ForegroundColor Green
    }
}

function Show-CustomFolderPicker {
    $root = $BackupItems.custom.Source
    $rules = Get-CustomRules
    $excluded = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($e in $rules.exclude) { [void]$excluded.Add($e.TrimEnd('\')) }

    Clear-Host
    Write-Host "Measuring $root (one full pass, can take a minute)..." -ForegroundColor Cyan
    $groups = New-Object System.Collections.ArrayList
    foreach ($top in (Get-ChildItem -LiteralPath $root -Directory -Force | Where-Object { -not ($_.Attributes -band [System.IO.FileAttributes]::ReparsePoint) })) {
        $children = New-Object System.Collections.ArrayList
        $total = [int64]0
        $topIsGit = Test-Path -LiteralPath (Join-Path $top.FullName '.git')
        $topFiles = Get-ChildItem -LiteralPath $top.FullName -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum
        if ($topFiles.Sum) { $total += [int64]$topFiles.Sum }
        if ($topIsGit) { $total = Get-DirSize $top.FullName }
        foreach ($sub in @(if (-not $topIsGit) { Get-ChildItem -LiteralPath $top.FullName -Directory -Force -ErrorAction SilentlyContinue })) {
            if ($sub.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { continue }
            Write-Host "  $($top.Name)\$($sub.Name)" -ForegroundColor DarkGray
            $size = Get-DirSize $sub.FullName
            $total += $size
            $rel = "$($top.Name)\$($sub.Name)"
            [void]$children.Add([pscustomobject]@{
                    Rel = $rel; Name = $sub.Name; Size = $size
                    Git = (Test-Path -LiteralPath (Join-Path $sub.FullName '.git'))
                    On  = -not ($excluded.Contains($rel) -or $excluded.Contains($top.Name))
                })
        }
        [void]$groups.Add([pscustomobject]@{
                Rel = $top.Name; Name = $top.Name; Size = $total; Children = @($children | Sort-Object Size -Descending)
                Open = $false; On = -not $excluded.Contains($top.Name); Git = $topIsGit
            })
    }
    $groups = @($groups | Sort-Object Size -Descending)

    $index = 0
    while ($true) {
        $view = @()
        foreach ($g in $groups) {
            $view += [pscustomobject]@{ Node = $g; Group = $g; Depth = 0 }
            if ($g.Open) { foreach ($c in $g.Children) { $view += [pscustomobject]@{ Node = $c; Group = $g; Depth = 1 } } }
        }
        $selected = [int64]0
        foreach ($g in $groups) {
            if ($g.Children.Count -and -not $g.Git) { foreach ($c in $g.Children) { if ($c.On) { $selected += $c.Size } } }
            elseif ($g.On) { $selected += $g.Size }
        }

        Clear-Host
        Write-Host "Choose what to keep from $root" -ForegroundColor Cyan
        Write-Host "Up/Down move, Right/Left expand, Space toggle, Enter save, Esc cancel" -ForegroundColor DarkGray
        Write-Host "Raw size selected: $(Format-Size $selected). Gitignored build output inside repos is skipped anyway." -ForegroundColor DarkGray
        Write-Host ""
        $height = [Math]::Max(5, $Host.UI.RawUI.WindowSize.Height - 7)
        $start = [Math]::Max(0, [Math]::Min($index - [int]($height / 2), $view.Count - $height))
        for ($i = $start; $i -lt [Math]::Min($view.Count, $start + $height); $i++) {
            $n = $view[$i].Node
            $mark = if ($view[$i].Depth -eq 0 -and $n.Children.Count -and -not $n.Git) {
                $on = @($n.Children | Where-Object { $_.On }).Count
                if ($on -eq $n.Children.Count) { 'X' } elseif ($on -eq 0) { ' ' } else { '~' }
            } elseif ($n.On) { 'X' } else { ' ' }
            $arrow = if ($view[$i].Depth -eq 0 -and $n.Children.Count) { if ($n.Open) { 'v' } else { '>' } } else { ' ' }
            $indent = '    ' * $view[$i].Depth
            $tag = if ($n.Git) { ' (git)' } else { '' }
            $text = "{0}{1} [{2}] {3,-34} {4,10}{5}" -f $indent, $arrow, $mark, $n.Name, (Format-Size $n.Size), $tag
            if ($i -eq $index) { Write-Host "> $text" -ForegroundColor Yellow }
            elseif ($mark -eq ' ') { Write-Host "  $text" -ForegroundColor DarkGray }
            else { Write-Host "  $text" }
        }

        $row = $view[$index]
        $key = Read-KeyCode
        switch ($key) {
            38 { $index = ($index - 1 + $view.Count) % $view.Count }
            40 { $index = ($index + 1) % $view.Count }
            39 { if ($row.Depth -eq 0 -and $row.Node.Children.Count) { $row.Node.Open = $true } }
            37 {
                $row.Group.Open = $false
                for ($i = 0; $i -lt $view.Count; $i++) { if ($view[$i].Node -eq $row.Group) { $index = $i; break } }
            }
            32 {
                if ($row.Depth -eq 0) {
                    $isMixed = $row.Node.Children.Count -and -not $row.Node.Git
                    $newState = if ($isMixed) { -not (@($row.Node.Children | Where-Object { -not $_.On }).Count -eq 0) } else { -not $row.Node.On }
                    $row.Node.On = $newState
                    foreach ($c in $row.Node.Children) { $c.On = $newState }
                } else {
                    $row.Node.On = -not $row.Node.On
                    $row.Group.On = @($row.Group.Children | Where-Object { $_.On }).Count -gt 0
                }
            }
            27 { return }
            13 {
                $newExclude = @()
                foreach ($g in $groups) {
                    $allOff = if ($g.Children.Count -and -not $g.Git) { @($g.Children | Where-Object { $_.On }).Count -eq 0 } else { -not $g.On }
                    if ($allOff) { $newExclude += $g.Rel; continue }
                    if (-not $g.Git) { foreach ($c in $g.Children) { if (-not $c.On) { $newExclude += $c.Rel } } }
                }
                $deep = @($rules.exclude | Where-Object { ($_ -split '\\').Count -gt 2 })
                $rules.exclude = @($newExclude + $deep)
                Save-CustomRules $rules
                Write-Host ""
                Write-Host "Saved to $CustomRulesPath" -ForegroundColor Green
                Write-Host "Edit it by hand for deeper paths. 'include' forces gitignored paths in, e.g. code\\MacUIKit\\binary-research" -ForegroundColor DarkGray
                Pause
                return
            }
        }
    }
}

function Install-Packages {
    param ([string[]]$Ids)

    foreach ($id in $Ids) {
        Write-Host "Installing: $id" -ForegroundColor Cyan
        Start-Process "winget" -ArgumentList @("install", "--id", $id, "--accept-source-agreements", "--accept-package-agreements", "-e") -Wait -NoNewWindow
    }
}

if ($env:BACKUP_NO_MENU) { return }

$continueLoop = $true
while ($continueLoop) {
    $action = Show-SingleSelectMenu -Items @("Backup", "Restore", "Zip Backup Folder", "Choose C:\custom folders", "Install Packages", "Exit") -Prompt "======= Backup Manager ======="

    switch ($action) {
        "Backup" {
            $keys = @($BackupItems.Keys)
            $labels = @($keys | ForEach-Object { "{0,-16} {1}" -f $_, $BackupItems[$_].Name })
            $targets = @(Show-MultiSelectMenu -Items $keys -Labels $labels -Prompt "Select items to backup")
            if ($targets.Count -eq 0) { continue }

            Clear-Host
            Write-Host "$BackupRoot will be deleted and rebuilt with $($targets.Count) item(s). Continue? (Y/n)" -ForegroundColor Cyan
            if (-not (Show-YesNoPrompt)) { continue }
            if (($BackupItems.Keys | Where-Object { $targets -contains $_ -and $BackupItems[$_].Registry -match '^HKLM' }) -and -not (Test-IsAdmin)) {
                Write-Warning "Not running as Administrator: HKLM registry keys (Windhawk) will be skipped."
            }
            if (-not (Clear-BackupFolder)) { Pause; continue }

            foreach ($key in $targets) {
                Write-Host "== $key" -ForegroundColor Cyan
                try {
                    Backup-Item -Key $key -Item $BackupItems[$key]
                } catch {
                    Write-Warning "Failed to backup $key : $_"
                }
            }
            Write-Host ""
            Write-Host "Total: $(Format-Size (Get-DirSize $BackupRoot)). Zip it now? (Y/n)" -ForegroundColor Cyan
            if (Show-YesNoPrompt) { Zip-BackupFolder }
            Pause
        }

        "Restore" {
            Unzip-BackupIfNeeded

            $existingBackups = @(Get-ChildItem -LiteralPath $BackupRoot -Directory -ErrorAction SilentlyContinue |
                Where-Object { $BackupItems.Contains($_.Name) } |
                Select-Object -ExpandProperty Name)

            if ($existingBackups.Count -eq 0) {
                Write-Host "No backups found in $BackupRoot" -ForegroundColor Red
                Pause
                continue
            }

            $keys = Show-MultiSelectMenu -Items $existingBackups -Prompt "Select items to restore"
            foreach ($key in $keys) {
                try {
                    Restore-Item -Key $key -Item $BackupItems[$key]
                } catch {
                    Write-Warning "Failed to restore $key : $_"
                }
            }
            Pause
        }

        "Install Packages" {
            $toInstall = Show-MultiSelectHierarchicalMenu -Items $Packages -Prompt "Select package groups to install"

            if ($toInstall.Count -eq 0) {
                Write-Host "No packages selected." -ForegroundColor Red
                Pause
                continue
            }

            Clear-Host
            Write-Host "Install the following packages? (Y/n)" -ForegroundColor Cyan
            Write-Host ""

            foreach ($group in $Packages.Keys) {
                if (-not $toInstall.ContainsKey($group)) { continue }
                $capitalized = ($group.Substring(0, 1).ToUpper()) + $group.Substring(1)
                Write-Host "${capitalized}:" -ForegroundColor Yellow
                foreach ($pkg in $toInstall[$group]) { Write-Host "$pkg" -ForegroundColor Gray }
                Write-Host ""
            }

            Write-Host "Confirm (Y/n) (Enter/Esc)..."
            if (Show-YesNoPrompt) {
                $flatList = @()
                foreach ($groupList in $toInstall.Values) { $flatList += $groupList }
                Install-Packages -Ids $flatList
            } else {
                Write-Host "Installation cancelled."
            }
            Pause
        }

        "Zip Backup Folder" {
            Zip-BackupFolder
            Pause
        }

        "Choose C:\custom folders" {
            Show-CustomFolderPicker
        }

        "Exit" {
            $continueLoop = $false
        }
    }
}
