$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 20 or newer is required. Install Node.js, then try again.' }
$nodeVersion = [version]((node --version).TrimStart('v').Split('-')[0])
if ($nodeVersion.Major -lt 20) { throw 'Node.js 20 or newer is required.' }
$authFile = Join-Path $PSScriptRoot 'data\admin-auth.json'
$hasAdminEnv = -not [string]::IsNullOrWhiteSpace($env:ADMIN_USERNAME) -or -not [string]::IsNullOrWhiteSpace($env:ADMIN_PASSWORD)
if ($hasAdminEnv) {
  if ([string]::IsNullOrWhiteSpace($env:ADMIN_USERNAME) -or [string]::IsNullOrWhiteSpace($env:ADMIN_PASSWORD)) { throw 'Set both ADMIN_USERNAME and ADMIN_PASSWORD to change the saved administrator login.' }
  Write-Host 'Using administrator credentials supplied in this PowerShell session.'
} elseif (Test-Path -LiteralPath $authFile) {
  $savedAuth = Get-Content -LiteralPath $authFile -Raw | ConvertFrom-Json
  if ([string]::IsNullOrWhiteSpace($savedAuth.username)) { throw 'The saved administrator setup is invalid. Restore data\admin-auth.json or configure credentials again.' }
  Write-Host ('Using saved administrator username: ' + $savedAuth.username)
} else {
  $env:ADMIN_USERNAME = Read-Host 'Choose an administrator username (saved after this first setup)'
  if ([string]::IsNullOrWhiteSpace($env:ADMIN_USERNAME)) { throw 'Admin username cannot be empty.' }
  $secure = Read-Host 'Choose an admin password (14–128 characters; input is hidden)' -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $env:ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
  $bytes = [Text.Encoding]::UTF8.GetByteCount($env:ADMIN_PASSWORD)
  if ($bytes -lt 14 -or $bytes -gt 128) { throw 'Password must be 14–128 UTF-8 bytes.' }
}
$selectedPort = 0
for ($candidate = 8080; $candidate -le 8090; $candidate++) {
  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $candidate)
  try { $listener.Start(); $listener.Stop(); $selectedPort = $candidate; break } catch { $listener.Stop() }
}
if ($selectedPort -eq 0) { throw 'Ports 8080 through 8090 are busy. Close the old server and retry.' }
$env:PORT = [string]$selectedPort
$lanAccess = $env:LAN_ACCESS -eq '1'
$env:HOST = if ($lanAccess) { '0.0.0.0' } else { '127.0.0.1' }
Write-Host ('Public visitor page: http://127.0.0.1:' + $env:PORT + '/')
Write-Host ('Admin page: http://127.0.0.1:' + $env:PORT + '/admin.html')
if ($lanAccess) {
  $lanAddress = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.AddressState -eq 'Preferred' } | Select-Object -First 1 -ExpandProperty IPAddress
  if ($lanAddress) {
    Write-Host ('Trusted-LAN visitor page: http://' + $lanAddress + ':' + $env:PORT + '/')
    Write-Host ('Trusted-LAN staff sign in: http://' + $lanAddress + ':' + $env:PORT + '/staff-login.html')
    Write-Warning 'LAN mode uses HTTP. Use only on a trusted private network; login traffic is not encrypted.'
  } else { Write-Warning 'LAN mode enabled, but no private IPv4 address was found. Use the host computer IP with the printed port.' }
}
node server.js
exit $LASTEXITCODE
