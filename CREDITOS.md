# Créditos, origem e histórico

[English](CREDITS.md) · **Português**

Este documento registra de onde veio cada parte do projeto, as licenças
envolvidas e como o sistema foi construído.

## Resumo

O **doom-discord** é um bot de Discord que roda o motor original do Doom,
compilado em C nativo, e transmite o jogo como GIF com controles por botões.
O motor do Doom não foi alterado em nenhuma linha. O projeto acrescenta um
backend próprio para o motor e um bot em Node.js que conversa com ele.

## De onde veio cada parte

### Motor do jogo (código de terceiros, sem modificações)

| Parte | Origem | Autores | Licença |
|---|---|---|---|
| Código-fonte do Doom | Lançado pela id Software em 1997 e relicenciado como GPL em 1999 | id Software (1993–1996) | GPL-2.0 |
| Chocolate Doom | https://github.com/chocolate-doom/chocolate-doom | Simon Howard e colaboradores (2005–2014) | GPL-2.0-or-later |
| **doomgeneric** | https://github.com/ozkl/doomgeneric (commit `e257a09527062bfb986b6e5e0780839b6cbd5b71`, de 2026-10-11) | ozkl e colaboradores | GPL-2.0 |

O doomgeneric é um port do Doom, derivado do Chocolate Doom, feito para
facilitar o porte para novas plataformas. Ele exige que você implemente
apenas um punhado de funções (`DG_Init`, `DG_DrawFrame`, `DG_SleepMs`,
`DG_GetTicksMs`, `DG_GetKey` e `DG_SetWindowTitle`).

No projeto, ele entra como **submódulo git** em `vendor/doomgeneric`, fixado
no commit acima. Nenhum arquivo dele foi alterado. O arquivo `LICENSE` na
raiz deste projeto é uma cópia da GPL-2.0 que vem com o doomgeneric.

### Dados do jogo (IWADs)

| Parte | Origem | Licença |
|---|---|---|
| **Freedoom: Phase 1 e Phase 2** (`freedoom1.wad`, `freedoom2.wad`) | https://github.com/freedoom/freedoom, release `v0.13.0` (arquivo `freedoom-0.13.0.zip`) | BSD (3 cláusulas), em `wads/FREEDOOM-COPYING.txt` |

O Freedoom é um conjunto de dados de jogo livre, compatível com o motor do
Doom. Os `.wad` **não vão para o repositório** (estão no `.gitignore`): o
script `scripts/fetch-freedoom.sh` baixa a release oficial. Quem tiver os
IWADs comerciais do Doom pode colocá-los em `wads/`, mas eles **nunca**
devem ser publicados.

### Bibliotecas Node.js (instaladas pelo npm)

| Pacote | Versão | Repositório | Licença | Uso |
|---|---|---|---|---|
| discord.js | 14.28.1 | https://github.com/discordjs/discord.js | Apache-2.0 | Cliente do Discord |
| gifenc | 1.0.3 | https://github.com/mattdesl/gifenc | MIT | Codificação dos GIFs |
| undici | 6.29.1 | https://github.com/nodejs/undici | MIT | Proxy HTTP no registro de comandos |

### Código original deste projeto

Tudo abaixo foi escrito para este projeto:

| Arquivo | O que faz |
|---|---|
| `engine/doomgeneric_discord.c` | Backend do doomgeneric sem janela. Recebe comandos pelo stdin e devolve frames em binário pelo stdout. Usa um relógio virtual. |
| `engine/Makefile` | Compila o doomgeneric junto com o backend em `engine/build/doom-engine`. |
| `src/engine.js` | Inicia o processo nativo e lê o protocolo binário. |
| `src/gif.js` | Converte os frames de 8 bits (com a paleta do Doom) em GIF, sem quantização. |
| `src/sessions.js` | Uma partida (um processo) por jogador, com limite de partidas e encerramento por inatividade. |
| `src/controls.js` | Teclas do Doom, botões e seletores do Discord. |
| `src/commands.js` | Definição do `/doom` e leitura do nome da fase (`E1M1`, `MAP01`). |
| `src/handlers.js` | Tratamento de comandos, botões e menus. |
| `src/i18n.js` | Textos do bot em inglês e português, escolhidos pelo idioma do Discord de cada usuário. |
| `src/config.js`, `src/index.js`, `src/deploy-commands.js` | Configuração, inicialização e registro dos comandos. |
| `scripts/fetch-freedoom.sh` | Baixa o Freedoom. |
| `scripts/smoke-test.js`, `test/*.test.js` | Testes. |
| `scripts/make-demo.js` | Grava o GIF de demonstração do README (`docs/demo.gif`). |
| `deploy/doom-discord.service` | Serviço de usuário do systemd. |
| `Dockerfile`, `README.md`, `README.pt-BR.md`, `.env.example` | Empacotamento e documentação. |
| `.github/workflows/ci.yml`, `eslint.config.js` | CI (lint, build do motor, testes, smoke test e build do Docker) e configuração do lint. |

Esse código também fica sob **GPL-2.0-or-later**, por ser combinado com o
motor do Doom.

## Como foi construído

O projeto foi desenvolvido em 2 de dezembro de 2026, a partir da ideia:
*"já que Doom roda em qualquer coisa, vamos criar um sistema de Discord para
pôr num bot, rodando nativo, sem gambiarra"*.

1. **Escolha do motor.** Entre emular, reimplementar e rodar o código
   original, ficou o código original. O doomgeneric foi escolhido porque
   permite isso sem tocar no motor: basta implementar o backend.
2. **Backend nativo.** O backend foi escrito em C com três decisões
   principais:
   - **Relógio virtual.** O jogo só avança quando alguém aperta um botão.
     Cada leitura do relógio avança 1 ms virtual. Isso evita travar nos
     laços de espera do próprio Doom (como o efeito de "derreter" a tela)
     sem precisar alterar o motor.
   - **Modo de 256 cores (`CMAP256`)** em 320×200. Os frames saem com a
     paleta original do Doom, que cabe exatamente num GIF.
   - **Canais separados.** O stdout fica reservado para o protocolo, e todo
     o texto que o Doom imprime vai para o stderr.
3. **Validação do motor.** Ele foi testado direto pelo protocolo: tela
   título, menu, início de fase, andar, atirar, cheat `iddqd` e automapa.
   Os frames foram conferidos visualmente.
4. **Bot.** O bot foi feito em discord.js e gifenc. Cada clique segura uma
   tecla por alguns tics (35 tics = 1 segundo), e o motor processa isso em
   cerca de 10 a 60 ms. O resultado volta como GIF na mesma mensagem.
5. **Correção encontrada nos testes.** O último frame nem sempre mostrava o
   estado final do jogo. O backend passou a sempre anexar o frame final.
6. **Testes.** São 12 testes: unitários (protocolo, GIF, fases, controles) e
   de fluxo do bot com interações simuladas contra o motor real. Entre eles:
   permissões, partidas encerradas e sair pelo "Quit Game" do próprio Doom.
7. **Tentativa de rodar na nuvem.** O ambiente de desenvolvimento era um
   container na nuvem cujo proxy não permite WebSocket, e o bot depende do
   gateway WebSocket do Discord. Deu para registrar o comando `/doom` pela
   API REST (daí o suporte a proxy com undici), mas o bot precisa rodar
   numa máquina própria ou numa VPS.
8. **Preparação para open source.** Ainda em 2 de dezembro de 2026, o
   projeto foi preparado para publicação:
   código e comentários em inglês, bot bilíngue (inglês e português, pelo
   idioma do Discord de cada usuário, com os comandos localizados), tratamento
   de erros do cliente do Discord, ESLint, CI no GitHub Actions e README e
   créditos nos dois idiomas. Os testes passaram a 14, com verificação de
   traduções e de idioma.
