# 0002. Latest news is the only price driver; news scored after ≥ 30 min

- Status: Accepted
- Date: 2026-10-28

## Context

Prices moved by news paths (1–2.5 min) and, between news, by profit growth, mean reversion to fair value and noise.
A trade was judged right after it happened from the news' hidden `effect`, which also leaked that effect to the player
in the trade response. The owner wants: the latest news is the only thing moving a price, players are rewarded for
reacting in the direction the price really goes, and news are judged after at least 30 minutes.

## Decision

- **Price**: after a news the price follows the news path to its target; afterwards it stays at the target with
  non-cumulative noise (`PricePathStore` anchors). No drift, no reversion between news. Company type, valuation and
  profits still shape each news (direction probability in `negativeChance`, magnitude via `eventSensitivity` /
  `globalSensitivity`).
- **No overlapping news**: a company that is still digesting a news gets no new one. Market-wide news only fire when at
  least half the companies are idle and only move the idle ones. Manual `/api/dev/events` may override.
- **Timing**: path duration = time to scoring, `max(NEWS_RESOLVE_AFTER_MS, EVENT_DURATION_*)`, defaults 30–45 min;
  news every 4–10 min.
- **Scoring** (`NewsResolutionService`, every tick): actual price change from news to now (average over touched
  companies for market news) → `outcome` POSITIVE / NEGATIVE / NEUTRAL (`NEWS_NEUTRAL_THRESHOLD_PCT`), stored on the
  event with `actualChangePct` and `resolvedAtIso`. Until then the API hides the effect.
- **Rewards**: the first trade within `REACTION_WINDOW_MS` (10 min) after a news is a reaction (`verdict: PENDING`).
  On scoring: buy before a rise / sell before a drop = GOOD → `GOOD_REACTION_XP`. No push notifications (dropped by
  the owner); the player sees the result in the news list.

## Consequences

- The trade response no longer reveals whether a news is good.
- News are less frequent than before; tune with `EVENT_MIN_MS` / `EVENT_MAX_MS`.
- Unscored news of a previous season are left unscored (the market resets at the boundary).
