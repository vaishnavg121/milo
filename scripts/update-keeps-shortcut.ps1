# Installs an older Milo, updates it the way Milo updates itself, and looks at the Start menu entry. Only for a rented
# computer: it installs, ends and removes Milo, which must never happen on somebody's own.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Old, [Parameter(Mandatory=$true)][string]$New)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'This runs only on a computer of GitHub Actions.' }
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'Milo.lnk'
function Installed { (Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object { $_.DisplayName -eq 'Milo' }) }
function Run([string]$file, [string[]]$with) {
    $p = Start-Process -FilePath $file -ArgumentList $with -PassThru
    if (-not $p.WaitForExit(300000)) { throw "$file did not end." }
    if ($p.ExitCode -ne 0) { throw "$file ended with $($p.ExitCode)." }
    Start-Sleep -Seconds 6
    Get-Process Milo -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Seconds 2
    Write-Output ("{0} {1}: version {2}, Start menu entry {3}" -f (Split-Path -Leaf $file), ($with -join ' '), (Installed).DisplayVersion, (Test-Path -LiteralPath $link))
}
$update = @('/S', '--updated', '--force-run')
Run $Old @('/S')
if (-not (Test-Path -LiteralPath $link)) { throw 'The first installation made no Start menu entry.' }
Run $New $update
if (-not (Test-Path -LiteralPath $link)) { throw 'The update took the Start menu entry away.' }
$target = (New-Object -ComObject WScript.Shell).CreateShortcut($link).TargetPath
if (-not (Test-Path -LiteralPath $target)) { throw "The Start menu entry leads to $target, which is not there." }
if (-not (Get-StartApps | Where-Object Name -eq 'Milo')) { throw 'Windows does not list Milo in the Start menu.' }
Run $New $update
if (-not (Test-Path -LiteralPath $link)) { throw 'A second update took the Start menu entry away.' }
# Whoever took it out does not get it back.
Remove-Item -LiteralPath $link
Run $New $update
if (Test-Path -LiteralPath $link) { throw 'The update brought an entry back that the user had removed.' }
Write-Output 'Updates keep the Start menu entry as it was.'
