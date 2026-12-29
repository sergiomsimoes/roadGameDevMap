# Faz a agenda abrir sozinha, sem janela, quando você entra no Windows.
$ErrorActionPreference = 'Stop'
$tarefa = 'RoadGameDevMap'
$servidor = Join-Path $PSScriptRoot 'server.js'

# Encerra a agenda que esta tarefa abriu antes, se houver. Outros programas em Node não são tocados.
if (Get-ScheduledTask -TaskName $tarefa -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $tarefa }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($servidor) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

# Espera a execução anterior terminar. Se ainda constar como ativa, o Windows ignora o novo início.
for ($i = 0; $i -lt 20; $i++) {
  $velha = Get-ScheduledTask -TaskName $tarefa -ErrorAction SilentlyContinue
  if (-not $velha -or $velha.State -ne 'Running') { break }
  Start-Sleep -Milliseconds 500
}
Start-Sleep -Seconds 1

if (Get-NetTCPConnection -LocalPort 3037 -State Listen -ErrorAction SilentlyContinue) {
  Write-Output 'A agenda já está aberta em outra janela ou terminal. Feche (Ctrl+C no terminal) e rode este comando de novo.'
  exit 1
}

$oculto = Join-Path $PSScriptRoot 'rodar-oculto.vbs'
$wscript = Join-Path $env:WINDIR 'System32\wscript.exe'
$node = (Get-Command node.exe -ErrorAction Stop).Source
$usuario = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$acao = New-ScheduledTaskAction -Execute $wscript -Argument ('//B "{0}" "{1}"' -f $oculto, $node) -WorkingDirectory $PSScriptRoot
$gatilho = New-ScheduledTaskTrigger -AtLogOn -User $usuario
$conta = New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Limited
# Sem isto, o Windows encerra a tarefa depois de 3 dias e não a inicia com o notebook na bateria.
$ajustes = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $tarefa -Action $acao -Trigger $gatilho -Principal $conta -Settings $ajustes -Description 'Agenda de estudos Java em http://localhost:3037' -Force | Out-Null
Start-ScheduledTask -TaskName $tarefa

# O primeiro início pode demorar, por causa do antivírus. Espera até 30 segundos.
Write-Output 'Iniciando a agenda...'
for ($i = 0; $i -lt 30; $i++) {
  if (Get-NetTCPConnection -LocalPort 3037 -State Listen -ErrorAction SilentlyContinue) {
    Write-Output 'Pronto. A agenda está no ar em http://localhost:3037 e vai abrir sozinha com o Windows.'
    exit 0
  }
  Start-Sleep -Seconds 1
}

$info = Get-ScheduledTaskInfo -TaskName $tarefa
$log = Join-Path $PSScriptRoot 'agenda.log'
Write-Output 'A agenda não iniciou. Estas linhas mostram o motivo:'
Write-Output ('Tarefa: {0}, código 0x{1:X}' -f (Get-ScheduledTask -TaskName $tarefa).State, $info.LastTaskResult)
Write-Output "Node: $node"
if (Test-Path $log) { Get-Content $log -Tail 20 -Encoding UTF8 } else { Write-Output 'O arquivo agenda.log não foi criado: o Node nem chegou a ser chamado.' }
exit 1
