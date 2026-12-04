# doom-discord

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![License: GPL v2+](https://img.shields.io/badge/license-GPL--2.0--or--later-blue.svg)](LICENSE)

**English** · [Português](README.pt-BR.md)

<p align="center"><img src="docs/demo.gif" alt="Freedoom E1M1 played through the bot's buttons" width="640"></p>

A Discord bot that runs **the original Doom engine**, compiled natively in C,
and streams the game as animated GIFs with button controls.

There is no emulator, browser, WebAssembly or reimplementation. The code is
the Doom released by id Software (via [doomgeneric](https://github.com/ozkl/doomgeneric),
based on Chocolate Doom), plus a ~400-line backend in
[`engine/doomgeneric_discord.c`](engine/doomgeneric_discord.c) that swaps the
window, keyboard and clock for a pipe protocol.

The bot speaks **English and Brazilian Portuguese**: each user gets replies,
buttons and command names in the language of their Discord client.

## How it works

```
Discord ──button──▶ bot (Node.js) ──"STEP 14 2 173"──▶ doom-engine (native C)
        ◀──GIF────  gifenc        ◀──8-bit frames + palette──┘
```

- **One native process per player.** Each game is an isolated `doom-engine`
  with its own config and saves in `data/players/<user-id>/<iwad>/`.
- **Virtual clock.** The game only moves when someone presses a button:
  "Forward" holds the arrow key for 14 tics (0.4 s of game time). While idle,
  the process uses no CPU. The engine runs those 0.4 s in about 20 ms.
- **Exact colors.** Doom draws in 256 colors with the PLAYPAL palette, which
  is exactly what a GIF supports. Frames leave the engine indexed and become
  GIFs without quantization, damage and pickup flashes included.
- **Everything from the original game works**: menus, save/load, cheats,
  automap, intermissions, endings, Quit Game.

## Requirements

- Linux or macOS with `cc`/`make` (gcc or clang)
- Node.js 20.12+
- A bot application in the [Discord Developer Portal](https://discord.com/developers/applications)

## Setup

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

Fill in `DISCORD_TOKEN` and `DISCORD_CLIENT_ID` in `.env`. To test in one
server with instant command registration, also fill in `DISCORD_GUILD_ID`.

```bash
npm run deploy-commands
```

```bash
npm start
```

To invite the bot, use **OAuth2 → URL Generator** in the Developer Portal with
the `bot` and `applications.commands` scopes. It only needs the *Send
Messages*, *Embed Links* and *Attach Files* permissions. No privileged
intents are required.

### As a service (Linux)

[`deploy/doom-discord.service`](deploy/doom-discord.service) is a systemd user
service that starts the bot at boot and restarts it if it crashes. The steps
are in the comments at the top of the file.

### With Docker

```bash
docker build -t doom-discord . && docker run -d --restart unless-stopped --env-file .env -v doom-data:/app/data doom-discord
```

The build compiles the engine and downloads Freedoom. Run
`npm run deploy-commands` once from your machine (or inside the container).

## IWADs

By default the bot uses **Freedoom** (Phase 1 and 2), free and redistributable
(BSD license). To play the original Doom, put your own files in `wads/`. The
recognized ones are `doom1.wad` (shareware), `doom.wad`, `doom2.wad`,
`tnt.wad` and `plutonia.wad`. Then run `npm run deploy-commands` again so they
show up in the `game` option. Never commit commercial IWADs.

## Commands

| Command | pt-BR name | What it does |
|---|---|---|
| `/doom play` | `/doom jogar` | Opens the title screen. Navigate with 🆗 Enter, 📋 Menu and the arrows. |
| `/doom play skill:3 map:E1M1` | `/doom jogar dificuldade:3 fase:E1M1` | Starts right away on that map (`MAP01` for Doom II). |
| `/doom play public:true` | `/doom jogar publico:true` | Anyone in the channel can control it ("Discord plays Doom"). |
| `/doom type text:idkfa` | `/doom digitar texto:idkfa` | Types text into the game: cheats, save names. |
| `/doom quit` | `/doom sair` | Ends your game. |
| `/doom help` | `/doom ajuda` | Shows the help. |

Buttons: turn, forward/back, strafe, fire, use (doors/lifts), run, charge
(forward + fire), Enter, Menu (Esc), Yes (Y), automap and wait. There is also
a weapon selector (1–7) and a **pace** selector (½×, 1×, 2× or 4×), which sets
how much game time each click covers.

Games left idle for `IDLE_MINUTES` (default 10) are ended. Saves made from the
menu are kept.

## Configuration

See [`.env.example`](.env.example). The main settings:

- `GIF_SCALE`: 1 = 320×200 (~150 KiB GIFs), 2 = 640×400 (~300–600 KiB, default)
- `FRAME_INTERVAL_TICS`: 1 frame every N tics. 2 gives ~17 fps, 1 gives 35 fps.
- `MAX_SESSIONS`: simultaneous games. Each one uses about 10 to 30 MiB of RAM.

## Development

```bash
npm test
```

Runs the unit tests and a bot flow test with simulated interactions against
the real engine (skipped if the engine is not built or there is no IWAD).

```bash
npm run lint
```

```bash
npm run smoke
```

Plays a sequence of actions without Discord and saves the GIFs to `out/`.

```bash
npm run demo
```

Records the README demo GIF into `docs/demo.gif`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to send changes, including how
to add a language. Security problems: see [SECURITY.md](SECURITY.md).

### Engine protocol

`doom-engine -iwad <file> [Doom arguments]` reads text commands from stdin and
answers in binary on stdout. Doom's log messages go to stderr.

- `STEP <tics> <interval> <keys|->`: holds the keys (codes from
  `doomkeys.h`, comma-separated) for `<tics>` and captures a frame every
  `<interval>` tics.
- `TYPE <tics> <text>`: types the text and runs `<tics>`.
- `QUIT`: exits the process.

The response is `"DGFR" u32:frames u16:width u16:height`. Then, for each
frame, `u16:duration_ms`, the palette (768 RGB bytes) and the pixels
(width×height indices). Integers are little-endian. On startup, the engine
sends one response with the initial screen.

## License

GPL-2.0-or-later, the same as the Doom source code and doomgeneric (see
[`LICENSE`](LICENSE)). Where every part comes from is listed in
[`CREDITS.md`](CREDITS.md). Freedoom has its own license (BSD), in
`wads/FREEDOOM-COPYING.txt`. DOOM is a registered trademark of id Software.
This project is not affiliated with id Software.
