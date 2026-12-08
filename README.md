[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-5

A board of 198 pre-token protocols from the DefiLlama index snapshot of 2026-11-14, ranked by implied value: fitted launch value × fitted token odds. Every protocol in the index that records no token and is not a wrapped, staked, bridged or exchange product is scored — the 40-protocol watchlist is the floor of the board, not its ceiling (138 rows sit below the $50M TVL floor, and 20 more clear the floor yet sit inside a parent's product line, so the house list leaves them off; the board ranks those too).

The model has two fitted halves, both computed from the snapshot at run time, and the dashboard's cover is built to show their evidence first. The value half is a Huber-robust log-log size curve on the 94 priced peers that resemble the board — bridge, exchange, wrapped and liquid-staking regimes excluded, because their prices are set by parent markets: log10(mcap) = 3.37 + 0.504 (± 0.15 bootstrap s.e.) × log10(TVL), a ×0.25 (± 0.10) multiple at $100M TVL, with a shrunk category multiple (×0.75–×1.23), chain count and a size bend admitted term by term; growth, age, a ridge penalty (λ=64 flattens the slope to 0.12 — its walk-forward gain is bought with worse fold RMSE and ranking) and a placebo were tried and not kept. The odds half reads the launch-age record of the 518 dated peers that could rank or already record a token: the share recording one rises with tokenless age (under 6 months 38%, 1–1.5 years 48%, 2–3 years 74%, 3–5 years 88%), and that empirical curve — shrunk, pooled non-decreasing — is the baseline, repriced by multipliers for size (+0.45), seven-day growth (−1.03), category token share (+1.10), an off-list parent step-down (−2.26), brand size (+0.18) and a tokened sibling under the same brand (+2.13), each admitted only if it wins on both folds (AUC 0.852 / 0.872, Brier 0.153 / 0.140, 77% / 80% of peers called right, walk-forward AUC 0.793). A Kaplan–Meier forward hazard over the same record was fitted as an alternative baseline and lost on Brier at equal AUC. Family features are built from names — the snapshot carries no parent field — and protocols with no recorded listing day take the undated peers' own baseline (88% record a token). Terms in both models survive only if they win on both of two independent folds, and both models also face leave-one-out and an expanding-window walk-forward (value miss ×2.86 against ×2.88 flat; band coverage 51% / 72% walk-forward against the stated 50% / 80%, measured with each window's bands rebuilt from its own leave-one-out residuals), all printed on the dashboard next to the board. Each row carries its leave-one-out value band (P25–P75 and P10–P90), the rank range that band implies, and a farm verdict net of gas and T-bill carry on a deposit sized at 0.02% of the protocol's TVL (min $250, capped), plus a 7-step farm plan with the same figures in board.json. All 758 protocols are accounted for exactly once: 198 ranked, 416 record a token, 144 set aside by rule.

Entry for the [Token Radar bounty on make.fun](https://make.fun/bounty/token-radar-01).

## Run

```
node main.ts   # Node 22, writes board.json, dossier.json and the dashboard into out/
```

## Layout

- `main.ts` — the dossier program
- `lib/model.ts` — the radar-5 model (value fit, launch-age odds, farm verdicts and plans)
- `dashboard/` — the static dashboard the judge reads (index.html, app.js, app.css)
- `screenshots/` — board, detail and filtered views rendered from this dashboard
- `vendor/makefun-board.ts` — the kit's board writer, copied unchanged

MIT licensed — see LICENSE.
