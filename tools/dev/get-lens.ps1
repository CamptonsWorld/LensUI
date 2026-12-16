# Downloads and starts the latest stable Lens installer from GitHub Releases. Used by
# Launch-Lens-UI.bat on a PC without developer tools, so a downloaded source folder still gets
# a working Lens with nothing else installed (docs/SAFETY_STANDARDS.md, rule S1).
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
  $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/CamptonsWorld/LensUI/releases/latest' -Headers @{ 'User-Agent' = 'Lens-launcher' }
  $asset = $rel.assets | Where-Object { $_.name -match '_x64-setup\.exe$' } | Select-Object -First 1
  if (-not $asset) { throw 'No installer in the latest release.' }
  $out = Join-Path $env:TEMP $asset.name
  Write-Host "[Lens] Downloading $($asset.name) ($([math]::Round($asset.size / 1MB)) MB)..."
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $out -UseBasicParsing
  # Check it against the release's SHA256SUMS.txt when the release has one.
  $sums = $rel.assets | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1
  if ($sums) {
    $text = (Invoke-WebRequest -Uri $sums.browser_download_url -UseBasicParsing).Content
    if ($text -is [byte[]]) { $text = [Text.Encoding]::UTF8.GetString($text) }
    $want = ($text -split "`n" | ForEach-Object { $f = $_.Trim() -split '\s+'; if ($f.Count -ge 2 -and $f[1] -eq $asset.name) { $f[0] } } | Select-Object -First 1)
    $got = (Get-FileHash -Algorithm SHA256 -LiteralPath $out).Hash
    if ($want -and ($want.ToUpper() -ne $got.ToUpper())) { Remove-Item -LiteralPath $out -Force; throw 'The download did not match its checksum.' }
  }
  Write-Host '[Lens] Starting the installer. Windows may say the publisher is unknown: choose More info, then Run anyway.'
  Start-Process -FilePath $out
  exit 0
} catch {
  Write-Host "[Lens] Couldn't download Lens: $($_.Exception.Message)"
  exit 1
}
