[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-2

A board of 198 pre-token protocols from the DefiLlama index snapshot of 2026-11-14, ranked by implied launch value. Every protocol in the index that records no token and is not a wrapped, staked, bridged or exchange product is scored — the 40-protocol watchlist is the floor of the board, not its ceiling (138 rows sit below the $50M TVL floor).

Each row carries a fitted implied value from the radar-2 model — an OLS log-log regression fitted on 119 tokened peers, log10(mcap) = 3.3823 + 0.4721 × log10(TVL), with richer variants dropped after held-out validation — plus an empirical launch-odds estimate, an expected value (implied × odds), and a 7-step farm plan. The dashboard recomputes every row from the fitted coefficients and lands on the same numbers board.json carries.

Entry for the [Token Radar bounty on make.fun](https://make.fun/bounty/token-radar-01).

## Run

```
node main.ts   # Node 22, writes board.json, dossier.json and the dashboard into out/
```

## Layout

- `main.ts` — the dossier program
- `lib/model.ts` — the radar-2 model (fit, odds, farm plans)
- `dashboard/` — the static dashboard the judge reads (index.html, app.js, app.css)
- `screenshots/` — board, detail and filtered views rendered from this dashboard
- `vendor/makefun-board.ts` — the kit's board writer, copied unchanged

MIT licensed — see LICENSE.
