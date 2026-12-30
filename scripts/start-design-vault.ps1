$ErrorActionPreference = 'Stop'
try {
    $response = Invoke-WebRequest 'http://127.0.0.1:4173/' -UseBasicParsing -TimeoutSec 3
    if ($response.StatusCode -eq 200) { exit 0 }
} catch {}
if (Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue) { exit 1 }
Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList 'server.js' -WorkingDirectory 'C:\Projects\UI Scout' -WindowStyle Hidden
