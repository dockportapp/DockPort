<# :
@echo off
rem DockPort - instala a leitura automatica da balanca neste computador. Basta abrir este arquivo uma vez.
set "DP_ARQ=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText($env:DP_ARQ))"
echo.
pause
exit /b
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$site = 'https://dockportapp.github.io/DockPort'
$versao = 'v22.12.0'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $aqui = Split-Path -Parent $env:DP_ARQ
  $destino = Join-Path $env:LOCALAPPDATA 'DockPort\balanca'
  New-Item -ItemType Directory -Force -Path $destino | Out-Null
  Write-Host 'Instalando a leitura da balanca do DockPort...'

  # encerra uma instalacao anterior (para poder substituir os arquivos)
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='node.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine.Contains($destino) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1

  # 1) programa de ligacao: da pasta do DockPort, se houver; senao, baixa do site
  $ponte = Join-Path $destino 'ponte-balanca.js'
  $local = @('ponte-balanca.js', 'tools\ponte-balanca.js') | ForEach-Object { Join-Path $aqui $_ } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if ($local) { Copy-Item -LiteralPath $local -Destination $ponte -Force }
  else { Invoke-WebRequest -UseBasicParsing "$site/tools/ponte-balanca.js" -OutFile $ponte }

  # 2) Node: usa o que ja existir; senao, baixa do site oficial e confere o arquivo
  $node = Join-Path $destino 'node.exe'
  if (-not (Test-Path -LiteralPath $node)) {
    $achado = @('node.exe', 'node\node.exe', '..\node\node.exe') | ForEach-Object { Join-Path $aqui $_ } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $achado) { $c = Get-Command node.exe -ErrorAction SilentlyContinue; if ($c) { $achado = $c.Source } }
    if ($achado) { Copy-Item -LiteralPath $achado -Destination $node -Force }
    else {
      Write-Host 'Baixando um componente (uma unica vez, pode demorar alguns minutos)...'
      $tmp = "$node.baixando"
      Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$versao/win-x64/node.exe" -OutFile $tmp
      $lista = (Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$versao/SHASUMS256.txt").Content
      $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $tmp).Hash.ToLower()
      if ($lista -notmatch "$hash\s+win-x64/node\.exe") { Remove-Item -LiteralPath $tmp; throw 'o arquivo baixado veio corrompido. Tente de novo.' }
      Move-Item -LiteralPath $tmp -Destination $node -Force
    }
  }

  # 3) vigia: mantem a ponte ligada (se cair, liga de novo)
  $vigia = Join-Path $destino 'vigia.ps1'
  @'
while ($true) {
  & "$PSScriptRoot\node.exe" "$PSScriptRoot\ponte-balanca.js" *> "$PSScriptRoot\ponte.log"
  if ($LASTEXITCODE -eq 2) { break }
  Start-Sleep -Seconds 5
}
'@ | Set-Content -LiteralPath $vigia -Encoding ASCII

  # 4) atalho na Inicializacao do Windows: liga sozinho, sem janela
  $atalho = Join-Path ([Environment]::GetFolderPath('Startup')) 'DockPort Balanca.lnk'
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($atalho)
  $s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$vigia`""
  $s.WindowStyle = 7
  $s.Save()

  # 5) liga agora e confere
  Start-Process -FilePath $atalho
  $ok = $false
  foreach ($i in 1..15) {
    Start-Sleep -Seconds 1
    try { if ((Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:9100/' -TimeoutSec 2).Content -match 'DockPort') { $ok = $true; break } } catch {}
  }
  if (-not $ok) { throw "a ponte nao respondeu. Veja o arquivo $destino\ponte.log" }
  Write-Host ''
  Write-Host 'PRONTO! A balanca passa a ligar sozinha sempre que este computador for ligado.' -ForegroundColor Green
  Write-Host 'Pode fechar esta janela e voltar ao DockPort.'
} catch {
  Write-Host ''
  Write-Host ('NAO FOI POSSIVEL INSTALAR: ' + $_.Exception.Message) -ForegroundColor Red
}
