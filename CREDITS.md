# Credits, origin and history

**English** · [Português](CREDITOS.md)

This document records where each part of the project came from, the licenses
involved and how the system was built.

## Summary

**doom-discord** is a Discord bot that runs the original Doom engine,
compiled to native C, and streams the game as GIFs with button controls. Not
a single line of the Doom engine was changed. The project adds its own
backend for the engine and a Node.js bot that talks to it.

## Where each part comes from

### Game engine (third-party code, unmodified)

| Part | Origin | Authors | License |
|---|---|---|---|
| Doom source code | Released by id Software in 1997, relicensed under the GPL in 1999 | id Software (1993–1996) | GPL-2.0 |
| Chocolate Doom | https://github.com/chocolate-doom/chocolate-doom | Simon Howard and contributors (2005–2014) | GPL-2.0-or-later |
| **doomgeneric** | https://github.com/ozkl/doomgeneric (commit `e257a09527062bfb986b6e5e0780839b6cbd5b71`, from 2026-10-11) | ozkl and contributors | GPL-2.0 |

doomgeneric is a Doom port, derived from Chocolate Doom, made to ease porting
to new platforms. It only asks you to implement a handful of functions
(`DG_Init`, `DG_DrawFrame`, `DG_SleepMs`, `DG_GetTicksMs`, `DG_GetKey` and
`DG_SetWindowTitle`).

In this project it is a **git submodule** at `vendor/doomgeneric`, pinned to
the commit above. None of its files were changed. The `LICENSE` file at the
root of this project is a copy of the GPL-2.0 shipped with doomgeneric.

### Game data (IWADs)

| Part | Origin | License |
|---|---|---|
| **Freedoom: Phase 1 and Phase 2** (`freedoom1.wad`, `freedoom2.wad`) | https://github.com/freedoom/freedoom, release `v0.13.0` (file `freedoom-0.13.0.zip`) | BSD (3-clause), in `wads/FREEDOOM-COPYING.txt` |

Freedoom is a free game data set compatible with the Doom engine. The `.wad`
files are **not in the repository** (they are in `.gitignore`):
`scripts/fetch-freedoom.sh` downloads the official release. Anyone who owns
the commercial Doom IWADs can put them in `wads/`, but they must **never** be
published.

### Node.js libraries (installed by npm)

| Package | Version | Repository | License | Use |
|---|---|---|---|---|
| discord.js | 14.28.1 | https://github.com/discordjs/discord.js | Apache-2.0 | Discord client |
| gifenc | 1.0.3 | https://github.com/mattdesl/gifenc | MIT | GIF encoding |
| undici | 6.29.1 | https://github.com/nodejs/undici | MIT | HTTP proxy for command registration |

Development only: ESLint (MIT) and globals (MIT).

### Original code of this project

Everything below was written for this project:

| File | What it does |
|---|---|
| `engine/doomgeneric_discord.c` | Windowless doomgeneric backend. Takes commands on stdin and returns binary frames on stdout. Uses a virtual clock. |
| `engine/Makefile` | Builds doomgeneric together with the backend into `engine/build/doom-engine`. |
| `src/engine.js` | Starts the native process and reads the binary protocol. |
| `src/gif.js` | Turns 8-bit frames (with Doom's palette) into GIFs, without quantization. |
| `src/sessions.js` | One game (one process) per player, with a game limit and idle timeout. |
| `src/controls.js` | Doom keys, Discord buttons and selectors. |
| `src/commands.js` | The `/doom` definition and map name parsing (`E1M1`, `MAP01`). |
| `src/handlers.js` | Handling of commands, buttons and menus. |
| `src/i18n.js` | Bot strings in English and Portuguese, picked by each user's Discord language. |
| `src/config.js`, `src/index.js`, `src/deploy-commands.js` | Configuration, startup and command registration. |
| `scripts/fetch-freedoom.sh` | Downloads Freedoom. |
| `scripts/smoke-test.js`, `test/*.test.js` | Tests. |
| `scripts/make-demo.js` | Records the README demo GIF (`docs/demo.gif`). |
| `deploy/doom-discord.service` | systemd user service. |
| `Dockerfile`, `README.md`, `README.pt-BR.md`, `.env.example` | Packaging and documentation. |
| `.github/workflows/ci.yml`, `eslint.config.js` | CI (lint, engine build, tests, smoke test and Docker build) and lint config. |

This code is also under **GPL-2.0-or-later**, since it is combined with the
Doom engine.

## How it was built

The project was developed on December 2, 2026, from the idea (originally
in Portuguese): *"since Doom runs on anything, let's build a Discord system to
put in a bot, running natively, no hacks"*.

1. **Choosing the engine.** Between emulating, reimplementing and running the
   original code, the original code won. doomgeneric was chosen because it
   allows that without touching the engine: you only implement the backend.
2. **Native backend.** The backend was written in C with three key decisions:
   - **Virtual clock.** The game only advances when someone presses a button.
     Every clock read advances 1 virtual ms. This avoids hanging in Doom's own
     wait loops (like the screen "melt" effect) without changing the engine.
   - **256-color mode (`CMAP256`)** at 320×200. Frames come out with Doom's
     original palette, which fits a GIF exactly.
   - **Separate channels.** stdout is reserved for the protocol, and all the
     text Doom prints goes to stderr.
3. **Engine validation.** It was tested directly through the protocol: title
   screen, menu, level start, walking, shooting, the `iddqd` cheat and the
   automap. The frames were checked visually.
4. **Bot.** The bot was built with discord.js and gifenc. Each click holds a
   key for a few tics (35 tics = 1 second), and the engine processes that in
   about 10 to 60 ms. The result comes back as a GIF in the same message.
5. **Fix found by the tests.** The last frame did not always show the final
   game state. The backend now always appends the final frame.
6. **Tests.** 12 tests: unit tests (protocol, GIF, maps, controls) and bot
   flow tests with simulated interactions against the real engine, covering
   permissions, ended games and quitting through Doom's own "Quit Game".
7. **Attempt to run in the cloud.** The development environment was a cloud
   container whose proxy does not allow WebSocket, and the bot depends on
   Discord's WebSocket gateway. The `/doom` command could be registered
   through the REST API (hence the undici proxy support), but the bot has to
   run on its own machine or a VPS.
8. **Open-source preparation.** Also on December 2, 2026, the project was
   prepared for release: code and comments in
   English, a bilingual bot (English and Portuguese, by each user's Discord
   language, with localized commands), Discord client error handling, ESLint,
   GitHub Actions CI, and README and credits in both languages. The tests grew
   to 14, with translation and locale checks.
