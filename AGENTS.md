# makrel-be

Backend of **Makrel giełdowy** (stock-market game, Ionic app in `../makrel`). Express 5 + TypeORM (Postgres) +
inversify + zod, run with tsx. Code comments and UI/API messages are in Polish (follow that); docs are in English.

## Commands

- `npm start` – dev server (tsx watch), needs Postgres (`docker-compose.yml`) and `.env` (see `.env.example`).
- `npm run typecheck` · `npm test` (jest, `*.spec.ts` next to the code) · `npm run test:file -- <path>`.
- Never run `deploy` / `commit-and-deploy` – the owner deploys.

## How the game works

- **Seasons** (`season/`): 2 weeks, next one starts immediately ([ADR 0001](docs/adr/0001-two-week-seasons-without-break.md)).
- **Market** (`market/market-engine.ts`): only the latest news moves a price; a company digesting a news gets no
  new one; news are scored ≥ 30 min later by `NewsResolutionService`, which also grants reaction XP
  ([ADR 0002](docs/adr/0002-latest-news-drives-price-scored-after-30-min.md)).
- **Bots** (`bots/`): real `player` rows with `isBot = true`, trading via `TradingService`; invisible to the app
  ([ADR 0003](docs/adr/0003-bots-as-real-players.md)).
- No push notifications (dropped on purpose).

## Gotchas

- No migrations: schema comes from `DB_SYNC=true`. New entity columns need it on the target database.
- `/api/status` is the admin view (bots counted separately); `/api/dev/events` fires news manually outside production.
- Decisions live in [docs/adr](docs/adr/README.md).
