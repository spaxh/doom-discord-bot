# doom-discord

Bot de Discord que roda **o motor original do Doom**, compilado nativamente
em C, e transmite o jogo como GIF animado com controles por botões.

Não há emulador, navegador, WebAssembly nem reimplementação. O código é o
Doom lançado pela id Software (via [doomgeneric](https://github.com/ozkl/doomgeneric),
baseado no Chocolate Doom), com um backend próprio de ~400 linhas em
[`engine/doomgeneric_discord.c`](engine/doomgeneric_discord.c) que troca
janela/teclado/relógio por um protocolo de pipes.

## Como funciona

```
Discord ──botão──▶ bot (Node.js) ──"STEP 14 2 173"──▶ doom-engine (C nativo)
        ◀──GIF───  gifenc       ◀──frames 8-bit + paleta──┘
```

- **Um processo nativo por jogador.** Cada partida é um `doom-engine` isolado,
  com config e saves próprios em `data/players/<id-do-usuário>/<iwad>/`.
- **Relógio virtual.** O jogo só anda quando alguém aperta um botão: "Frente"
  segura a seta por 14 tics (0,4 s de jogo). Parado, o processo não gasta CPU.
  O motor roda essas 0,4 s em ~20 ms.
- **Cores exatas.** O Doom desenha em 256 cores com a paleta PLAYPAL, que é
  exatamente o que um GIF suporta. Os frames saem do motor indexados e viram
  GIF sem quantização, incluindo os flashes de dano e de coleta de itens.
- **Tudo do jogo original funciona**: menus, salvar/carregar, cheats, automapa,
  intermissões, finais, Quit Game.

## Requisitos

- Linux ou macOS com `cc`/`make` (gcc ou clang)
- Node.js 20.12+
- Uma aplicação de bot no [Discord Developer Portal](https://discord.com/developers/applications)

## Instalação

```bash
git clone --recursive <url-do-repo> doom-discord
```

```bash
cd doom-discord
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

### Com Docker

```bash
docker build -t doom-discord . && docker run -d --env-file .env -v doom-data:/app/data doom-discord
```

O build compila o motor e baixa o Freedoom. Rode `npm run deploy-commands`
uma vez a partir da sua máquina (ou dentro do container).

## IWADs

Por padrão o bot usa o **Freedoom** (Phase 1 e 2), livre e redistribuível
(licença BSD). Para jogar o Doom original, coloque seus arquivos em `wads/`.
Os reconhecidos são `doom1.wad` (shareware), `doom.wad`, `doom2.wad`, `tnt.wad`
e `plutonia.wad`. Depois rode `npm run deploy-commands` de novo para eles
aparecerem na opção `jogo`.

## Comandos

| Comando | O que faz |
|---|---|
| `/doom jogar` | Abre a tela título. Navegue com 🆗 Enter, 📋 Menu e as setas. |
| `/doom jogar dificuldade:3 fase:E1M1` | Começa direto na fase (`MAP01` para Doom II). |
| `/doom jogar publico:true` | Qualquer pessoa do canal pode controlar ("Discord plays Doom"). |
| `/doom digitar texto:idkfa` | Digita texto no jogo: cheats, nome do save. |
| `/doom sair` | Encerra sua partida. |
| `/doom ajuda` | Mostra a ajuda. |

Botões: girar, frente/trás, passos laterais, atirar, usar (portas/elevadores),
correr, avançar atirando, Enter, Menu (Esc), Sim (Y), automapa e esperar. Há
também um seletor de arma (1–7) e um seletor de **ritmo** (½×, 1×, 2× ou 4×),
que define quanto tempo de jogo cada clique representa.

Partidas paradas por `IDLE_MINUTES` (padrão 10) são encerradas. Os saves feitos
pelo menu continuam guardados.

## Configuração

Veja [`.env.example`](.env.example). Os principais ajustes:

- `GIF_SCALE`: 1 = 320×200 (GIFs de ~150 KiB), 2 = 640×400 (~300–600 KiB, padrão)
- `FRAME_INTERVAL_TICS`: 1 frame a cada N tics. 2 dá ~17 fps.
- `MAX_SESSIONS`: partidas simultâneas. Cada uma usa de ~10 a 30 MiB de RAM.

## Desenvolvimento

```bash
npm test
```

Roda os testes unitários e um teste de fluxo do bot com interações simuladas
contra o motor real.

```bash
npm run smoke
```

Joga uma sequência de ações sem Discord e salva os GIFs em `out/`.

### Protocolo do motor

`doom-engine -iwad <arquivo> [argumentos do Doom]` lê comandos de texto no
stdin e responde em binário no stdout. As mensagens de log do Doom vão para o
stderr.

- `STEP <tics> <intervalo> <teclas|->`: segura as teclas (códigos de
  `doomkeys.h`, separados por vírgula) por `<tics>` e captura um frame a cada
  `<intervalo>` tics.
- `TYPE <tics> <texto>`: digita o texto e roda `<tics>`.
- `QUIT`: encerra o processo.

A resposta é `"DGFR" u32:frames u16:largura u16:altura`. Depois vem, para cada
frame, `u16:duração_ms`, a paleta (768 bytes RGB) e os pixels (largura×altura
índices). Inteiros são little-endian. Ao iniciar, o motor envia uma resposta com a tela
inicial.

## Licença

GPL-2.0-or-later (origem de cada parte em [`CREDITOS.md`](CREDITOS.md)), a mesma do código-fonte do Doom e do doomgeneric (veja
[`LICENSE`](LICENSE)). O Freedoom tem licença própria (BSD), em
`wads/FREEDOOM-COPYING.txt` depois de baixado. DOOM é marca registrada da
id Software. Este projeto não tem afiliação com a id Software.
