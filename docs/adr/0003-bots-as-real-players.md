# 0003. Bots as real players flagged in the database

- Status: Accepted
- Date: 2026-10-28

## Context

The leaderboard showed seven hard-coded fake entries with a sinusoidal return. The owner wants a believable userbase
with no change visible in the app, and wants to know in the database which players are bots.

## Decision

- `BotService` keeps `BOTS_COUNT` (default 30, max 60) rows in `player` with `isBot = true` and device ids `bot:<n>`.
- Nicknames come from `BotRoster`: invented player-style nicks plus every third bot with the app's default
  `"<Fish> #1234"` nick. Each bot has a deterministic skill, activity and risk.
- Every `BOT_TICK_MS` active bots trade through `TradingService` like humans: mostly reacting to fresh news (a bot
  guesses the news direction with probability = skill), sometimes taking profit or buying at random.
- The API never exposes the flag (`isBot` in the leaderboard is always `false`); `/api/status` counts bots separately.
- The old fake leaderboard (`leaderboard/bots.ts`, `LEADERBOARD_BOTS`) is removed.

## Consequences

- Bots earn XP, streaks and leaderboard places by the same rules as people.
- Query real players with `WHERE "isBot" = false`.
