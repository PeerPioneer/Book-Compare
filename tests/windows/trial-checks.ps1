# "Book Compare Trial" beside the normal Book Compare (the newest one from the Releases page), on a real Windows machine (.github/workflows/trial.yml).
param([Parameter(Mandatory = $true)][string]$Trial)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$places = "$env:LOCALAPPDATA\Programs", $env:ProgramFiles
function Find-Exe($name) { foreach ($p in $places) { $f = Join-Path $p "$name\$name.exe"; if (Test-Path $f) { return $f } }; return $null }
function Links($name) { @(@("$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory')) | Where-Object { Test-Path "$_\$name.lnk" }).Count }
function Smoke($exe, $what) {
  $out = Join-Path $env:TEMP ("smoke-" + [guid]::NewGuid() + ".json"); $p = Start-Process $exe -ArgumentList '--smoke-test', $out -PassThru -Wait
  $j = Get-Content $out -Raw; if ($p.ExitCode -ne 0) { throw "$what does not start: $j" }; return $j | ConvertFrom-Json
}
function Opens-With { $id = $null; foreach ($h in 'HKCU:', 'HKLM:') { $k = "$h\Software\Classes\.bookcompare"; if (-not $id -and (Test-Path $k)) { $id = (Get-ItemProperty $k).'(default)' } }
  foreach ($h in 'HKCU:', 'HKLM:') { $k = "$h\Software\Classes\$id\shell\open\command"; if (Test-Path $k) { return (Get-ItemProperty $k).'(default)' } }; return '' }
function Running($name) { @(Get-Process -Name $name -ErrorAction SilentlyContinue).Count }
function Port($name) { $m = [regex]::Matches((Get-Content "$env:APPDATA\$name\book-compare.log" -Raw), 'on port (\d+)'); return [int]$m[$m.Count - 1].Groups[1].Value }
function Need($ok, $what) { if (-not $ok) { throw "FAILED: $what" }; Write-Host "  ok   $what" }

# (the address of the newest release, not GitHub's API: that one has an hourly limit shared by everyone on the same machine)
$tag = (Invoke-WebRequest 'https://github.com/PeerPioneer/Book-Compare/releases/latest' -UseBasicParsing).BaseResponse.ResponseUri.AbsolutePath.Split('/')[-1].TrimStart('v')
$setup = "$env:TEMP\normal.exe"; Invoke-WebRequest "https://github.com/PeerPioneer/Book-Compare/releases/download/v$tag/Book-Compare-Setup-$tag.exe" -OutFile $setup
Start-Process $setup -ArgumentList '/S' -Wait; $n = Find-Exe 'Book Compare'; Need $n "the normal program $tag is installed: $n"
$before = Opens-With; Need ($before -like '*Book Compare.exe*') "project files open with it: $before"

Start-Process $Trial -ArgumentList '/S' -Wait; $t = Find-Exe 'Book Compare Trial'; Need $t "the trial is installed beside it: $t"
Need (Test-Path $n) 'the normal program is still there'
Need ((Links 'Book Compare') -eq 2 -and (Links 'Book Compare Trial') -eq 2) 'both have their own Start-menu and Desktop icons'
Need ((Opens-With) -eq $before) 'project files still open with the normal program'
Need (-not (Test-Path (Join-Path (Split-Path $t) 'resources\app-update.yml'))) 'the trial has no update address'
Need (Test-Path (Join-Path (Split-Path $t) 'resources\app\js\findings.js')) 'the trial has the findings'
$a = Smoke $n 'the normal program'; $b = Smoke $t 'the trial'; Need ($a.version -eq $tag) "both start (normal $($a.version), port $($a.port); trial port $($b.port))"

# a newer trial installed over an older one: still one program, still one entry in the list of programs
Start-Process $Trial -ArgumentList '/S' -Wait
$list = @(Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object { $_.DisplayName -like 'Book Compare*' } | ForEach-Object DisplayName)
Need ((Test-Path $t) -and $list.Count -eq 2) "a second trial replaces the first: $($list -join ' | ')"

# the trial first, then the normal one: each gets its own address and its own settings folder
Start-Process $t; Start-Sleep 12; Start-Process $n; Start-Sleep 12
Need ((Running 'Book Compare') -gt 0 -and (Running 'Book Compare Trial') -gt 0) 'both run at the same time'
Need ((Port 'Book Compare') -eq 8790 -and (Port 'Book Compare Trial') -eq 8780) 'each at its own address (8790 and 8780)'
Write-Host ('  note: windows: ' + ((Get-Process | Where-Object { $_.MainWindowTitle -like 'Book Compare*' } | ForEach-Object MainWindowTitle) -join ' | '))
# the normal program installed again (as an update does) while the trial runs
Get-Process -Name 'Book Compare' | Stop-Process -Force; Start-Sleep 2
Start-Process $setup -ArgumentList '/S' -Wait; Write-Host "  note: after installing the normal program again, processes of the trial still running: $(Running 'Book Compare Trial')"
Need ((Test-Path $t) -and (Test-Path $n)) 'an update of the normal program leaves the trial installed'
Get-Process -Name 'Book Compare*' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2

$un = Get-ChildItem (Split-Path $t) -Filter 'Uninstall*.exe' | Select-Object -First 1
Start-Process $un.FullName -ArgumentList '/S' -Wait; for ($i = 0; $i -lt 60 -and (Test-Path $t); $i++) { Start-Sleep -Milliseconds 500 }; Start-Sleep 2
Need (-not (Test-Path $t) -and (Links 'Book Compare Trial') -eq 0) 'the trial can be removed'
Need ((Test-Path $n) -and (Links 'Book Compare') -eq 2 -and (Opens-With) -eq $before) 'the normal program, its icons and its project files are untouched'
[void](Smoke $n 'the normal program after removing the trial'); Write-Host 'TRIAL CHECKS PASSED'
