# Lens code signing: Tauri's bundle.windows.signCommand runs this once per file it signs (the app
# exe, the NSIS uninstaller and installer, the MSI). It signs with Azure Artifact Signing, logged in
# through GitHub's OIDC token: no password or client secret is stored anywhere.
#
# The release workflow sets up everything this reads (docs/RELEASING.md "Code signing"):
#   AZURE_CLIENT_ID, AZURE_TENANT_ID   the lens-github-signing app registration
#   LENS_SIGNTOOL                      signtool.exe from the Windows SDK
#   LENS_SIGN_DLIB                     Azure.CodeSigning.Dlib.dll (NuGet Microsoft.ArtifactSigning.Client)
#   LENS_SIGN_METADATA                 metadata.json: endpoint, account, certificate profile
# The updater's minisign signatures (TAURI_SIGNING_PRIVATE_KEY) are separate and unchanged.
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = 'Stop'

foreach ($v in 'AZURE_CLIENT_ID', 'AZURE_TENANT_ID', 'LENS_SIGNTOOL', 'LENS_SIGN_DLIB', 'LENS_SIGN_METADATA',
               'ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN') {
  if (-not [Environment]::GetEnvironmentVariable($v)) { throw "Code signing: $v is not set." }
}

# A fresh GitHub OIDC token for every file: tokens are short-lived and a build runs for minutes.
# Azure's workload identity login reads it from AZURE_FEDERATED_TOKEN_FILE.
$uri = "$($env:ACTIONS_ID_TOKEN_REQUEST_URL)&audience=api://AzureADTokenExchange"
$jwt = (Invoke-RestMethod -Uri $uri -Headers @{ Authorization = "Bearer $($env:ACTIONS_ID_TOKEN_REQUEST_TOKEN)" }).value
if (-not $jwt) { throw 'Code signing: GitHub returned no OIDC token (does the job have id-token: write?).' }
$tokenFile = Join-Path $env:RUNNER_TEMP 'lens-signing-oidc.jwt'
[IO.File]::WriteAllText($tokenFile, $jwt)
$env:AZURE_FEDERATED_TOKEN_FILE = $tokenFile

for ($try = 1; $try -le 3; $try++) {
  & $env:LENS_SIGNTOOL sign /v /fd SHA256 /tr http://timestamp.acs.microsoft.com /td SHA256 `
    /d 'Lens' /dlib $env:LENS_SIGN_DLIB /dmdf $env:LENS_SIGN_METADATA $File
  if ($LASTEXITCODE -eq 0) { break }
  if ($try -eq 3) { throw "Code signing failed for $File (signtool exit $LASTEXITCODE)." }
  Write-Host "::warning::signtool failed for $File (try $try of 3); retrying."
  Start-Sleep -Seconds (5 * $try)
}

$sig = Get-AuthenticodeSignature -FilePath $File
if ($sig.Status -ne 'Valid') { throw "Code signing: $File is $($sig.Status) after signing." }
Write-Host "Signed $(Split-Path $File -Leaf) as $($sig.SignerCertificate.Subject)"
