# doom-discord

[English](README.md) · **Português**

<p align="center"><img src="docs/demo.gif" alt="Freedoom E1M1 jogado pelos botões do bot" width="640"></p>

Bot de Discord que roda **o motor original do Doom**, compilado nativamente
em C, e transmite o jogo como GIF animado com controles por botões.

Não há emulador, navegador, WebAssembly nem reimplementação. O código é o
Doom lançado pela id Software (via [doomgeneric](https://github.com/ozkl/doomgeneric),
baseado no Chocolate Doom), com um backend próprio de ~400 linhas em
[`engine/doomgeneric_discord.c`](engine/doomgeneric_discord.c) que troca
janela/teclado/relógio por um protocolo de pipes.

O bot fala **português e inglês**: cada pessoa recebe respostas, botões e
nomes de comandos no idioma do próprio Discord.

## Como funciona

```
Discord ──botão──▶ bot (Node.js) ──"STEP 14 2 173"──▶ doom-engine (C nativo)
        ◀──GIF───  gifenc       ◀──frames 8-bit + paleta──┘
```

- **Um processo nativo por jogador.** Cada partida é um `doom-engine`
  isolado, com config e saves próprios em `data/players/<id-do-usuário>/<iwad>/`.
- **Relógio virtual.** O jogo só anda quando alguém aperta um botão: "Frente"
  segura a seta por 14 tics (0,4 s de jogo). Parado, o processo não gasta CPU.
  O motor roda essas 0,4 s em ~20 ms.
- **Cores exatas.** O Doom desenha em 256 cores com a paleta PLAYPAL, que é
  exatamente o que um GIF suporta. Os frames saem do motor indexados e viram
  GIF sem quantização, incluindo os flashes de dano e de coleta de itens.
- **Tudo do jogo original funciona**: menus, salvar/carregar, cheats,
  automapa, intermissões, finais, Quit Game.

## Requisitos

- Linux ou macOS com `cc`/`make` (gcc ou clang)
- Node.js 20.12+
- Uma aplicação de bot no [Discord Developer Portal](https://discord.com/developers/applications)

## Instalação

```bash
git clone --recursive https://github.com/spaxh/doom-discord-bot.git
```

```bash
cd doom-discord-bot
```

```bash
npm ci && npm run build:engine && ./scripts/fetch-freedoom.sh
```

```bash
cp .env.example .env
```

Preencha `DISCORD_TOKEN` e `DISCORD_CLIENT_ID` no `.env`. Para testar num
servidor específico com registro instantâneo dos comandos, preencha também
`DISCORD_GUILD_ID`.

```bash
npm run deploy-commands
```

```bash
npm start
```

Para convidar o bot, use no Developer Portal **OAuth2 → URL Generator** com os
escopos `bot` e `applications.commands`. Ele só precisa das permissões
*Send Messages*, *Embed Links* e *Attach Files*. Nenhum intent privilegiado é
necessário.

### Como serviço (Linux)

O [`deploy/doom-discord.service`](deploy/doom-discord.service) é um serviço de
usuário do systemd que liga o bot junto com o computador e o reinicia se cair.
O passo a passo está nos comentários no topo do arquivo.

### Com Docker

```bash
docker build -t doom-discord . && docker run -d --restart unless-stopped --env-file .env -v doom-data:/app/data doom-discord
```

O build compila o motor e baixa o Freedoom. Rode `npm run deploy-commands`
uma vez a partir da sua máquina (ou dentro do container).

## IWADs

Por padrão o bot usa o **Freedoom** (Phase 1 e 2), livre e redistribuível
(licença BSD). Para jogar o Doom original, coloque seus arquivos em `wads/`.
Os reconhecidos são `doom1.wad` (shareware), `doom.wad`, `doom2.wad`, `tnt.wad`
e `plutonia.wad`. Depois rode `npm run deploy-commands` de novo para eles
aparecerem na opção `jogo`. Nunca publique IWADs comerciais.

## Comandos

Quem usa o Discord em português vê os nomes em português. Os nomes em inglês
valem para os demais idiomas.

| Comando | Em inglês | O que faz |
|---|---|---|
| `/doom jogar` | `/doom play` | Abre a tela título. Navegue com 🆗 Enter, 📋 Menu e as setas. |
| `/doom jogar dificuldade:3 fase:E1M1` | `/doom play skill:3 map:E1M1` | Começa direto na fase (`MAP01` para Doom II). |
| `/doom jogar publico:true` | `/doom play public:true` | Qualquer pessoa do canal pode controlar ("Discord plays Doom"). |
| `/doom digitar texto:idkfa` | `/doom type text:idkfa` | Digita texto no jogo: cheats, nome do save. |
| `/doom sair` | `/doom quit` | Encerra sua partida. |
| `/doom ajuda` | `/doom help` | Mostra a ajuda. |

Botões: girar, frente/trás, passos laterais, atirar, usar (portas/elevadores),
correr, avançar atirando, Enter, Menu (Esc), Sim (Y), automapa e esperar. Há
também um seletor de arma (1–7) e um seletor de **ritmo** (½×, 1×, 2× ou 4×),
que define quanto tempo de jogo cada clique representa.

Partidas paradas por `IDLE_MINUTES` (padrão 10) são encerradas. Os saves feitos
pelo menu continuam guardados.

## Configuração

Veja [`.env.example`](.env.example). Os principais ajustes:

- `GIF_SCALE`: 1 = 320×200 (GIFs de ~150 KiB), 2 = 640×400 (~300–600 KiB, padrão)
- `FRAME_INTERVAL_TICS`: 1 frame a cada N tics. 2 dá ~17 fps, 1 dá 35 fps.
- `MAX_SESSIONS`: partidas simultâneas. Cada uma usa de ~10 a 30 MiB de RAM.

## Desenvolvimento

```bash
npm test
```

Roda os testes unitários e um teste de fluxo do bot com interações simuladas
contra o motor real (pulado se o motor não estiver compilado ou faltar IWAD).

```bash
npm run lint
```

```bash
npm run smoke
```

Joga uma sequência de ações sem Discord e salva os GIFs em `out/`.

```bash
npm run demo
```

Grava o GIF de demonstração do README em `docs/demo.gif`.

Veja o [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês) para enviar mudanças,
inclusive como adicionar um idioma. Problemas de segurança: veja o
[SECURITY.md](SECURITY.md).

O protocolo entre o bot e o motor está descrito no [README em inglês](README.md#engine-protocol)
e no cabeçalho de [`engine/doomgeneric_discord.c`](engine/doomgeneric_discord.c).

## Licença

GPL-2.0-or-later, a mesma do código-fonte do Doom e do doomgeneric (veja
[`LICENSE`](LICENSE)). A origem de cada parte está em
[`CREDITOS.md`](CREDITOS.md). O Freedoom tem licença própria (BSD), em
`wads/FREEDOOM-COPYING.txt`. DOOM é marca registrada da id Software. Este
projeto não tem afiliação com a id Software.
