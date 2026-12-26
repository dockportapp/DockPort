<# :
@echo off
rem DockPort - remove a leitura automatica da balanca deste computador.
set "DP_ARQ=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText($env:DP_ARQ))"
pause
exit /b
#>
$destino = Join-Path $env:LOCALAPPDATA 'DockPort\balanca'
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) 'DockPort Balanca.lnk') -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='node.exe'" |
  Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.Contains($destino) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
Remove-Item -LiteralPath $destino -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Leitura da balanca removida deste computador.'
