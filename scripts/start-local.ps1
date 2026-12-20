# Starts everything needed to try YIDO on this computer, each in its own window:
#   Website  http://localhost:3000     API  http://localhost:5000     Inbox  http://localhost:8025
# Close the three windows to stop. Needs the .NET 10 SDK, Node.js and SQL Server LocalDB.
$root = Split-Path $PSScriptRoot -Parent
$web = Join-Path $root 'src\InvitationPlatform.Web'

foreach ($port in 3000, 5000, 1025, 8025) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Write-Host "Port $port is already in use. Is YIDO already running?" -ForegroundColor Yellow
        exit 1
    }
}

if (-not (Test-Path (Join-Path $web 'node_modules'))) { npm --prefix $web ci }

function Start-Window([string]$Title, [string]$Command) {
    Start-Process powershell -WorkingDirectory $root -ArgumentList '-NoExit', '-NoProfile', '-Command', "`$Host.UI.RawUI.WindowTitle = '$Title'; $Command"
}

Start-Window 'YIDO inbox' 'node scripts/mail-catcher.mjs'
# Emails are not confirmed automatically here, so sign-up works as it does for real customers.
Start-Window 'YIDO API' 'dotnet run --project src/InvitationPlatform.Api --urls http://localhost:5000 -- --Security:AutoConfirmEmail=false'
Start-Window 'YIDO website' 'npm --prefix src/InvitationPlatform.Web run dev'

Write-Host 'Starting. The first start takes about a minute.'
Write-Host '  Website  http://localhost:3000'
Write-Host '  Inbox    http://localhost:8025  (every email the app sends)'
