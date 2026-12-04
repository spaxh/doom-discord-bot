# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report them privately through GitHub:
**Security → Report a vulnerability** on this repository
([direct link](https://github.com/spaxh/doom-discord-bot/security/advisories/new)).
Reports in English or Portuguese are welcome.

You should get a first answer within a few days. Once a fix is out, the
advisory is published with credit to you, if you want it.

## Supported versions

Only the latest release and the `main` branch get security fixes.

## Scope

Things that are in scope include, for example:

- Breaking the engine protocol from Discord input (e.g. through `/doom type`)
- Controlling or reading another player's game or saves
- Crashing the bot or exhausting the host's resources from Discord

Bugs in the Doom engine itself (`vendor/doomgeneric`) belong upstream, unless
the bot makes them reachable from Discord.

## If your bot token leaks

Reset it immediately in the Discord Developer Portal (**Bot → Reset Token**),
put the new one in `.env` and restart the bot. Never commit `.env`.
