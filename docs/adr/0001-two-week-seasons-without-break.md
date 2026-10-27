# 0001. Two-week seasons without a break

- Status: Accepted
- Date: 2026-10-28

## Context

The game ran in one-week "cycles" followed by a 24 h break with the exchange closed. The owner wants the game to be
playable at any moment and the cycle to be longer.

## Decision

- A game round is called a **season** (in the app and in code comments; API field names like `season` stay).
- Defaults: `SEASON_LENGTH_HOURS=336` (2 weeks), `SEASON_BREAK_HOURS=0`, `DIVIDEND_PAYOUTS=14` (daily).
- With no break the next season opens the moment the previous one ends; the `BREAK` status stays in code and is only
  reachable when a break is configured.

## Consequences

- Market and accounts reset at the season boundary, so a player sees the new season immediately.
- Season numbers are derived from `SEASON_START` and the period length; changing the length after launch renumbers
  seasons, so do it only before launch or together with a new `SEASON_START`.
- Before `SEASON_START` the exchange is still closed (`UPCOMING`).
