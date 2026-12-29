# Libera a agenda para o celular no Wi-Fi de casa e reinicia a agenda. Pede permissão de administrador uma vez, para o firewall.
# Para desfazer a parte do firewall: .\celular.ps1 -Desfazer
param([switch]$Desfazer, [switch]$Firewall)
$ErrorActionPreference = 'Stop'
$regra = 'roadGameDevMap no celular'

if ($Firewall) {
  # Esta parte roda na janela de administrador e só mexe na regra desta agenda.
  Get-NetFirewallRule -DisplayName $regra -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  if (-not $Desfazer) {
    # Só a porta 3038, só em rede marcada como particular e só para aparelhos da mesma rede.
    New-NetFirewallRule -DisplayName $regra -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3038 -Profile Private -RemoteAddress LocalSubnet | Out-Null
  }
  exit 0
}

$argumentos = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Firewall' -f $PSCommandPath
if ($Desfazer) { $argumentos += ' -Desfazer' }
Write-Output 'O Windows vai pedir permissão para mudar o firewall. Clique em Sim.'
try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList $argumentos -Wait -PassThru }
catch { Write-Output 'A permissão não foi dada, então nada mudou.'; exit 1 }
if ($p.ExitCode -ne 0) { Write-Output 'Não consegui mudar o firewall. Nada mais foi alterado.'; exit 1 }
if ($Desfazer) { Write-Output 'Regra do firewall removida. O celular não entra mais.'; exit 0 }

& (Join-Path $PSScriptRoot 'ativar-inicio.ps1')
if ($LASTEXITCODE -ne 0) { exit 1 }

# A regra só vale em rede particular. Aqui só avisa, não muda a sua rede.
$redes = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue)
if ($redes.Count -and -not ($redes | Where-Object { $_.NetworkCategory -ne 'Public' })) {
  Write-Output ''
  Write-Output ('ATENÇÃO: a rede "{0}" está como Pública, e assim o celular não entra.' -f $redes[0].Name)
  Write-Output 'Se for o Wi-Fi da sua casa, abra Configurações > Rede e Internet > Propriedades e marque "Rede privada".'
}
# Uma regra antiga que bloqueia o Node vence a nossa.
$node = (Get-Command node.exe).Source
$bloqueio = @(Get-NetFirewallApplicationFilter -Program $node -ErrorAction SilentlyContinue | Get-NetFirewallRule -ErrorAction SilentlyContinue |
  Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' -and $_.Enabled -eq 'True' })
if ($bloqueio.Count) {
  Write-Output ''
  Write-Output 'ATENÇÃO: existe uma regra antiga do firewall que bloqueia o Node. Ela impede o celular de entrar. Confira em Firewall do Windows > Regras de Entrada antes de mudar qualquer coisa.'
}
Start-Process 'http://localhost:3037/#celular'
