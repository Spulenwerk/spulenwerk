# Contributing

Thanks for helping. Bug reports, printer reports and translations are as welcome as code. You can write in English or German.

## Reporting

- **Your printer is not a P2S?** Use the printer report, even if everything works. That is how we find out what is supported.
- **Something is broken?** Use the bug report. Never post your access code, serial number or password. Check logs and screenshots for them before you attach them.
- **Vulnerabilities** do not belong in an issue, see [SECURITY.md](SECURITY.md).

## Setting up

You need Node.js 22 and pnpm 10.

```sh
pnpm install
pnpm dev        # http://localhost:5180, data in ./data
pnpm check      # types
pnpm test
```

You do not need a printer for most changes. The tests cover the messages the printer sends.

## How the code works

| Path | What is there |
| --- | --- |
| `src/routes` | Pages and form actions |
| `src/lib/server/drucker.ts` | MQTT connection to the printer. It only listens and sends `pushall` to ask for the status. |
| `src/lib/server/bambu.ts` | Turns printer messages into data, without network or database |
| `src/lib/server/werkstatt.ts` | Slots, prints and what is deducted |
| `src/lib/server/db.ts` | SQLite and its migrations. Never change an old migration, add a new one. |
| `src/lib/en.ts` | English texts |
| `pakete/`, `scripts/paket.mjs` | Windows and Linux packages |

Names and comments in the code are German for historical reasons. New code should fit in, but English comments are fine if that is easier for you.

## Texts

Every visible text goes through `t('…')` with the German text inside, and its English version goes into `src/lib/en.ts`. If you only speak one of the two, write what you can and say so in the pull request.

## Pull requests

- One topic per pull request, with a sentence on why.
- `pnpm check` and `pnpm test` pass. New behavior has a test.
- Spulenwerk must never send control commands to a printer.
- Your contribution is licensed under the AGPL-3.0-or-later like the rest.

Be kind and stick to the subject. Insults and harassment get you blocked.
