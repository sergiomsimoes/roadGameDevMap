# Desfaz o ativar-inicio.ps1. Seus registros em dados.json ficam onde estão.
$ErrorActionPreference = 'Stop'
$tarefa = 'RoadGameDevMap'
$servidor = Join-Path $PSScriptRoot 'server.js'

# Encerra a agenda que esta tarefa abriu antes, se houver. Outros programas em Node não são tocados.
if (Get-ScheduledTask -TaskName $tarefa -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $tarefa }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($servidor) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if (Get-ScheduledTask -TaskName $tarefa -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $tarefa -Confirm:$false }
Write-Output 'Desfeito. Para usar a agenda, abra o iniciar.bat.'
