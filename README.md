# roadGameDevMap ☕

Uma trilha de estudos de Java e Spring Boot em formato de jogo: roadmap, lições curtas, exercícios de código, pontos e uma chama que cresce a cada dia estudado.

Roda no seu computador, sem conta e sem `npm install`. O progresso fica em um arquivo local.

[![Demonstração do app: conceito do dia, trilha, calendário, roadmap, cartões e exercícios](docs/video.gif)](https://github.com/sergiomsimoes/roadGameDevMap/raw/main/docs/video.mp4)

⬇️ [Baixar o vídeo completo, em Full HD e com som (8 MB)](https://github.com/sergiomsimoes/roadGameDevMap/raw/main/docs/video.mp4)

## O que tem

- **Hoje**: o conceito do dia e o registro de estudo.
- **Calendário**: os conceitos de cada semana. O que não foi estudado passa para o próximo dia.
- **Roadmap**: 8 etapas, do básico de Java até um projeto publicado, uma central de webhooks.
- **Trilha**: 22 lições curtas, com uma explicação e poucas perguntas por vez. Cobre o aquecimento e as semanas 1 e 2.
- **Mão na massa**: 48 exercícios em que você escreve o código. Ele é compilado e executado com o JDK do seu computador.
- **Estudo rápido**: cartões gerados pelo Gemini. É opcional e usa a sua chave.
- **Celular**: a mesma agenda no telefone, pelo Wi-Fi de casa ou pelo Tailscale.

## Rodar

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

    git clone https://github.com/sergiomsimoes/roadGameDevMap.git
    cd roadGameDevMap
    node server.js

Abra http://localhost:3037. No Windows, dois cliques em `iniciar.bat` fazem o mesmo. Para usar outra porta, defina a variável `PORT`.

### Mudar a data de início

O plano começa em 04/01/2027, com um aquecimento opcional a partir de 26/12/2026. Para usar outras datas, edite o `plano.json` **antes** de abrir a agenda pela primeira vez:

- `inicio`: a primeira segunda-feira do plano.
- `data`: o dia de cada tema do aquecimento.

Se a agenda já foi aberta, apague o `dados.json` para recomeçar. Isso apaga o seu progresso.

## Mão na massa

Precisa de um JDK 17 ou mais novo. No Windows: `winget install EclipseAdoptium.Temurin.25.JDK`.

A correção compara só o que apareceu na tela, não a forma do código. O código roda com a sua conta do sistema, sem isolamento, por até 10 segundos, em uma pasta temporária apagada depois. Não cole código em que você não confia.

Nos exercícios avançados, um apoio pequeno imita o caminho de uma requisição no Spring. A sintaxe é a do Spring de verdade, mas nenhum servidor sobe.

## Gemini (opcional)

Crie o arquivo `chave-gemini.txt` nesta pasta, cole a sua chave do [Google AI Studio](https://aistudio.google.com/apikey) e salve. Não precisa reiniciar.

A chave fica só no servidor local e está no `.gitignore`. Sem ela, a aba usa os conceitos da própria agenda. Depois de 5 tentativas erradas em um exercício, você pode pedir uma pista: o seu código é enviado ao Gemini, que responde sem mostrar a solução.

## Abrir com o Windows (opcional)

No PowerShell, dentro desta pasta:

    .\ativar-inicio.ps1

Cria a tarefa `RoadGameDevMap`, que roda sem janela quando você entra no Windows. Para desfazer: `.\desativar-inicio.ps1`.

## Usar no celular (opcional)

No computador, abra **Usar no celular** e escolha onde. O computador precisa estar ligado.

- **Em qualquer lugar**, com o [Tailscale](https://tailscale.com/download) nos dois aparelhos. Usa o `tailscale serve`, que só atende a sua rede privada. Não ligue o Funnel, que torna o endereço público.
- **Só no Wi-Fi de casa**: rode antes `.\celular.ps1`, que libera a porta 3038 no firewall apenas para a rede local. A conexão não é criptografada, então use só em casa. Para remover a regra: `.\celular.ps1 -Desfazer`.

O celular só entra depois de autorizado com o código que aparece no computador. Quem está autorizado também pode rodar código Java nele.

## Pontos

- Conceito leve 10, normal 20, prática 40. Saber explicar vale mais 30.
- Lição da Trilha 15, mais 5 sem erros.
- Exercício iniciante 10, intermediário e do roadmap 20, avançado 30.
- Um dia de estudo perdido congela a chama. Dois seguidos zeram.

## Arquivos

| Arquivo | Para que serve |
| --- | --- |
| `server.js` | Servidor e API local, só com módulos do Node |
| `index.html`, `local-db.js` | A página e a ligação dela com a API |
| `plano.json` | Os conceitos, por etapa e dia |
| `java.js` | Acha o JDK, compila, roda e compara o resultado |
| `gemini.js` | Cartões e pistas |
| `celular.js`, `parear.html` | Acesso pelo celular |
| `trilha-fases.js` | Fonte das lições. `node verifica-trilha.js` testa tudo e grava no `index.html` |
| `mao-exercicios.js`, `apoio-spring/` | Fonte dos exercícios. `node verifica-mao.js` testa tudo e gera o `exercicios.json` |

Ficam só no seu computador, fora do Git: `dados.json` (o progresso), `chave-gemini.txt`, `celular.json` (aparelhos autorizados) e `agenda.log`. Faça cópia do `dados.json`.
