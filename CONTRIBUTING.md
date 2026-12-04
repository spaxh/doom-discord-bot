# Contributing

Thanks for wanting to help! Issues and pull requests are welcome, in English
or Portuguese.

## Getting started

```bash
git clone --recursive https://github.com/spaxh/doom-discord-bot.git
```

```bash
cd doom-discord-bot && npm ci && npm run build:engine && ./scripts/fetch-freedoom.sh
```

You don't need a Discord bot to work on most of the code: the tests and the
smoke test drive the real engine without Discord.

## Before opening a pull request

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run smoke
```

The smoke test saves GIFs to `out/`. If your change affects what is drawn,
look at them, and attach one to the pull request if it helps.

CI runs the same steps on Node.js 20 and 22, plus a Docker build.

## Guidelines

- **Don't modify `vendor/doomgeneric`.** The engine stays untouched; anything
  the bot needs goes in `engine/doomgeneric_discord.c` or in the Node.js code.
- **Keep the engine protocol in sync.** If you change it, update the header of
  `engine/doomgeneric_discord.c`, `src/engine.js` and the "Engine protocol"
  section of the README.
- **Code, comments and logs in English.** Text shown to Discord users goes in
  `src/i18n.js`, never inline in the code.
- **Never commit** `.env`, tokens, commercial IWADs (`doom.wad`, `doom2.wad`…)
  or anything under `data/`.
- Small, focused pull requests are easier to review.
- Security problems: see [SECURITY.md](SECURITY.md), don't open a public issue.

## Adding a language

1. Add a block for the language to `STRINGS` in `src/i18n.js`, with the same
   keys as `en`. Use the Discord locale code as its name (for example `es-ES`).
2. Map the Discord locales to it in `langOf()`.
3. If you want localized command names, add them in `src/commands.js`.
4. Run `npm test`: it fails if any key is missing in any language.
5. Add a README in that language if you like (`README.<locale>.md`) and link
   it at the top of the other READMEs.

## License

By contributing, you agree that your contributions are licensed under the
GPL-2.0-or-later, the same license as the project.
