# Makes the key that signs Milo's phone app, once. phone/README.md says what to do with it.
param(
  [string]$Folder = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Milo phone key'),
  # For trying it out: leaves the clipboard alone.
  [switch]$NoCopy
)
$ErrorActionPreference = 'Stop'
$file = Join-Path $Folder 'key.txt'
if (Test-Path $file) {
  if (-not $NoCopy) { Get-Content $file -Raw | Set-Clipboard }
  Write-Host "You already have a key, and it stays as it is: $file"
  exit
}
$bytes = New-Object byte[] 24
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$rsa = New-Object Security.Cryptography.RSACng 3072
$request = New-Object Security.Cryptography.X509Certificates.CertificateRequest 'CN=Milo', $rsa, ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
$certificate = $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1), [DateTimeOffset]::UtcNow.AddYears(30))
$certificate.FriendlyName = 'milo'
$pfx = $certificate.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $password)
New-Item -ItemType Directory -Force $Folder | Out-Null
$text = "$password.$([Convert]::ToBase64String($pfx))"
[IO.File]::WriteAllText($file, $text)
if (-not $NoCopy) { Set-Clipboard $text }
Write-Host "Your key is saved: $file"
Write-Host 'Paste it on GitHub as the secret MILO_PHONE_KEY. Keep the file private, and keep a copy in a safe place.'
