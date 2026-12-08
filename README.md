[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-4

A board of 198 pre-token protocols from the DefiLlama index snapshot of 2026-11-14, ranked by implied value: fitted launch value × fitted token odds. Every protocol in the index that records no token and is not a wrapped, staked, bridged or exchange product is scored — the 40-protocol watchlist is the floor of the board, not its ceiling (138 rows sit below the $50M TVL floor, and 20 more clear the floor yet sit inside a parent's product line, so the house list leaves them off; the board ranks those too).

The model has two fitted halves, both computed from the snapshot at run time, and the dashboard's cover is built to show their evidence first. The value half is a Huber-robust log-log size curve on the 94 priced peers that resemble the board — bridge, exchange, wrapped and liquid-staking regimes excluded, because their prices are set by parent markets: log10(mcap) = 3.37 + 0.504 × log10(TVL), a ×0.25 multiple at $100M TVL, with a shrunk category multiple (×0.75–×1.23), chain count and a size bend admitted term by term; growth, age and a placebo were tried and rejected. The odds half is a ridge logistic regression on the 518 dated peers that could rank or already record a token (base rate 63%), with family features built from names — the snapshot carries no parent field: tokenless age, category token share, an off-list (parent product) step-down, brand size, a tokened sibling under the same brand, and an age bend survived both folds (AUC 0.836 / 0.864, Brier 0.161 / 0.144); size, growth, chain share, own-chain, chain count and the placebo did not. Terms in both models survive only if they win on both of two independent folds, and both models also face leave-one-out and an expanding-window walk-forward, all printed on the dashboard next to the board. Each row carries its leave-one-out value band (P25–P75 and P10–P90), the rank range that band implies, and a farm verdict net of gas and T-bill carry under stated assumptions, plus a 7-step farm plan with the same figures in board.json. All 758 protocols are accounted for exactly once: 198 ranked, 416 record a token, 144 set aside by rule.

Entry for the [Token Radar bounty on make.fun](https://make.fun/bounty/token-radar-01).

## Run

```
node main.ts   # Node 22, writes board.json, dossier.json and the dashboard into out/
```

## Layout

- `main.ts` — the dossier program
- `lib/model.ts` — the radar-4 model (value fit, odds fit, farm verdicts and plans)
- `dashboard/` — the static dashboard the judge reads (index.html, app.js, app.css)
- `screenshots/` — board, detail and filtered views rendered from this dashboard
- `vendor/makefun-board.ts` — the kit's board writer, copied unchanged

MIT licensed — see LICENSE.
