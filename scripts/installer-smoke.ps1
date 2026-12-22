[CmdletBinding()]
param([Parameter(Mandatory=$true)][ValidateSet('Install','Uninstall')][string]$Stage)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid package version for evidence path.' }
$installDir = [IO.Path]::GetFullPath((Join-Path $root 'artifacts\local\installer-Milo'))
if (-not $installDir.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Installer test path escaped the repository.' }
$programLink = Join-Path ([Environment]::GetFolderPath('Programs')) 'Milo.lnk'
$desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Milo.lnk'
$userData = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Milo'
$sentinel = Join-Path $userData "milo-$version-uninstall-preservation-sentinel.txt"
$linked = Join-Path $root 'artifacts\local\linked-source-sentinel.txt'
$reportPath = Join-Path $root "evidence\v$version\installer-smoke.json"
function Milo-UninstallEntries {
    Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' |
        Get-ItemProperty | Where-Object { $_.DisplayName -eq 'Milo' }
}
function Own-Entry($entry) {
    if ($null -eq $entry) { return $false }
    $expected = '"' + (Join-Path $installDir 'Uninstall Milo.exe') + '" /currentuser'
    return ([string]$entry.UninstallString).Trim() -eq $expected
}
if ($Stage -eq 'Install') {
    if ((Milo-UninstallEntries) -or (Test-Path -LiteralPath $programLink) -or (Test-Path -LiteralPath $desktopLink) -or (Test-Path -LiteralPath $installDir)) { throw 'An existing Milo installation, shortcut, or test target exists. Refusing to overwrite it.' }
    if (Test-Path -LiteralPath $sentinel) { throw 'An earlier preservation sentinel exists; inspect it before retrying.' }
    New-Item -ItemType Directory -Path (Split-Path -Parent $reportPath) -Force | Out-Null
    New-Item -ItemType Directory -Path (Split-Path -Parent $installDir),$userData -Force | Out-Null
    Set-Content -LiteralPath $sentinel -Value 'Milo uninstall must preserve user data.'
    Set-Content -LiteralPath $linked -Value 'Linked source files must remain untouched.'
    $installer = Join-Path $root "release\Milo-Setup-$version-x64.exe"
    $process = Start-Process -FilePath $installer -ArgumentList @('/S','/currentuser',"/D=$installDir") -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Installer failed: $($process.ExitCode)" }
    if (-not (Test-Path -LiteralPath (Join-Path $installDir 'Milo.exe'))) { throw 'Installed executable is missing.' }
    $entries = @(Milo-UninstallEntries)
    if ($entries.Count -ne 1 -or -not (Own-Entry $entries[0])) { throw 'Expected per-user uninstall registration was not found.' }
    if (-not (Test-Path -LiteralPath $programLink)) { throw 'Start Menu shortcut was not created.' }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($programLink)
    if ($shortcut.TargetPath -ne (Join-Path $installDir 'Milo.exe')) { throw 'Start Menu shortcut points at an unexpected executable.' }
    @{ installerExitCode=$process.ExitCode; installed=$true; perUserRegistration=$true; startMenuTargetVerified=$true; optionalDesktopDefaultAbsent=(-not (Test-Path -LiteralPath $desktopLink)); installDirectory=$installDir } | ConvertTo-Json | Set-Content -LiteralPath $reportPath
    Write-Output "Installed test application: $installDir\Milo.exe"
} else {
    $entries = @(Milo-UninstallEntries)
    if ($entries.Count -ne 1 -or -not (Own-Entry $entries[0])) { throw 'Refusing to uninstall an application outside this exact test target.' }
    $uninstaller = Join-Path $installDir 'Uninstall Milo.exe'
    if (-not (Test-Path -LiteralPath $uninstaller)) { throw 'Test uninstaller is missing.' }
    $process = Start-Process -FilePath $uninstaller -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Uninstaller failed: $($process.ExitCode)" }
    for ($attempt=0; $attempt -lt 40 -and (Test-Path -LiteralPath (Join-Path $installDir 'Milo.exe')); $attempt++) { Start-Sleep -Milliseconds 250 }
    if ((Test-Path -LiteralPath (Join-Path $installDir 'Milo.exe')) -or (Milo-UninstallEntries) -or (Test-Path -LiteralPath $programLink)) { throw 'Uninstall left application files or registration behind.' }
    if ((Get-Content -LiteralPath $sentinel -Raw).Trim() -ne 'Milo uninstall must preserve user data.') { throw 'User data was not preserved.' }
    if ((Get-Content -LiteralPath $linked -Raw).Trim() -ne 'Linked source files must remain untouched.') { throw 'Linked source sentinel changed.' }
    $report = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json
    $report | Add-Member -NotePropertyName uninstallerExitCode -NotePropertyValue $process.ExitCode
    $report | Add-Member -NotePropertyName uninstalled -NotePropertyValue $true
    $report | Add-Member -NotePropertyName userDataPreserved -NotePropertyValue $true
    $report | Add-Member -NotePropertyName sourceSentinelPreserved -NotePropertyValue $true
    $report | ConvertTo-Json | Set-Content -LiteralPath $reportPath
    # Remove only this test's own sentinel, never the data directory or database.
    Remove-Item -LiteralPath $sentinel
    Write-Output 'Uninstall verified. User data and source sentinel were preserved.'
}
