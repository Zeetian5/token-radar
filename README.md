[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Zeetian5/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — radar-7

A board of 198 pre-token protocols from the DefiLlama index snapshot of 2026-11-14, ranked by implied value: fitted launch value × fitted token odds. Every protocol in the index that records no token and is not a wrapped, staked, bridged or exchange product is scored — the 40-protocol watchlist is the floor of the board, not its ceiling (138 rows sit below the $50M TVL floor, and 20 more clear the floor yet sit inside a parent's product line, so the house list leaves them off; the board ranks those too).

Radar-7 is the entry rebuilt to the owner's own recipe, and the dashboard's cover is built to show the evidence first. The value half is a least-squares log-log size curve on the 94 priced peers that resemble the board — bridge, exchange, wrapped and liquid-staking regimes excluded, because their prices are set by parent markets: log10(mcap) = 3.91 + 0.405 (± 0.12 s.e.) × log10(TVL), a ×0.14 multiple at $100M TVL. The Huber-robust fit of earlier versions is gone — a robust loss wrecks the band calibration the bands are priced from. Candidate terms face a sterner admission rule than before: a term is kept only if it improves both of two deterministic 5-fold cross-validations and worsens neither walk-forward. A shrunk category multiple, growth, age, chain count, a size bend, ridge penalties at λ=4 and λ=64 and a placebo were all tried under that rule; only the size curve survives it. The bands are normalized conformal with split Student-t tails: leave-one-out residuals are divided by a fitted per-protocol scale, the scaled residuals set the conformal quantiles, and each tail is widened by its own t fit (df 15 below the curve, 5.5 above) before the conformal level correction — mean P10–P90 width 2.16 dex.

The odds half reads the launch-age record of the 518 dated peers that could rank or already record a token: the share recording one rises with tokenless age (under 6 months 38%, 1–1.5 years 48%, 2–3 years 74%, 3–5 years 88%), and that empirical curve — shrunk, pooled non-decreasing — is the baseline, repriced by multipliers for size (+0.45), seven-day growth (−1.03), category token share (+1.10), an off-list parent step-down (−2.26), brand size (+0.18) and a tokened sibling under the same brand (+2.13), each admitted only if it wins on both folds (AUC 0.852 / 0.872, Brier 0.153 / 0.140, 77% / 80% of peers called right). The recipe's governance question was tested head-on: the snapshot's ten fields carry no governance signal beyond a marker — a protocol calling itself a DAO, or sitting in the index's one governance category — that covers 3 of the 518 peers; it was tried under the same discipline and not kept. A Kaplan–Meier forward hazard over the same record was fitted as an alternative baseline and lost on Brier at equal AUC. Family features are built from names — the snapshot carries no parent field — and protocols with no recorded listing day take the undated peers' own baseline (88% record a token).

Validation is printed two ways wherever it appears, with both definitions stated. The single split fits on every peer except the last-listed few and prices those: the value model misses ×2.62 on the last-listed 31 (fit on the other 63), against ×4.17 for the kit starter's unfitted 0.25×TVL rule and ×3.24 for a fitted flat multiple on the same cohort; the odds model scores Brier 0.129 / AUC 0.890 on the newest fifth of its population. The pooled expanding-window walk-forward — the sterner statistic — is printed beside it, never instead of it (value ×2.05, odds Brier 0.185 / AUC 0.793), as are leave-one-out (×3.69) and the band coverages measured under each test (pooled walk-forward 54% / 74% inside the stated 50% / 80% conformal bands, single split 52% / 71%, leave-one-out 52% / 81%, each window's bands recalibrated on its own training residuals).

One modelling choice is shown rather than buried. The category-share multiplier (+1.10 ± 0.15, the most precisely estimated term in the odds fit) prices categories by their own record — and Risk Curators' record is poor (5 of 39 dated peers record a token), so Steakhouse Financial reads 17% where the record and the other multipliers alone read 71%. The dashboard fits the variant without the term, selection rerun from scratch, and prints both models' fold and walk-forward scores and both boards' top tens side by side: the variant loses on both folds and both walk-forwards (AUC 0.838 / 0.847, Brier 0.159 / 0.155, last-fifth Brier 0.160), so the term stays and the row sits at #20 — up from #74, because the new value model prices its $2.75B TVL at $53.7M fitted where the old one priced $24.6M.

Each row carries its conformal value band (P25–P75 and P10–P90), the rank range that band implies, and a farm verdict on a deposit sized at 0.02% of the protocol's TVL (min $250, capped): the expected drop is charged per-chain gas and a 4% T-bill carry charged to the priced position — the expected drop itself, not the deposit and not the protocol's whole TVL — and the plan is costed in eight steps per row in board.json. At the stated assumptions 17 rows read FARM NOW, 116 marginal, 65 skip. The Live tokens view carries the 402 already-trading protocols outside the exchange category, so the board's separation of already-trading from still-to-come is inspectable in full. All 758 protocols are accounted for exactly once: 198 ranked, 416 record a token, 144 set aside by rule. Two runs of the program produce byte-identical output, and the dashboard re-derives the board in the page — ranks, totals and an FNV checksum — and prints the comparison on the cover.

Entry for the [Token Radar bounty on make.fun](https://make.fun/bounty/token-radar-01).

## Run

```
node main.ts   # Node 22, writes board.json, dossier.json and the dashboard into out/
```

## Layout

- `main.ts` — the dossier program
- `lib/model.ts` — the radar-7 model (value fit, launch-age odds, farm verdicts and plans)
- `dashboard/` — the static dashboard the judge reads (index.html, app.js, app.css)
- `screenshots/` — board, detail and filtered views rendered from this dashboard
- `vendor/makefun-board.ts` — the kit's board writer, copied unchanged

MIT licensed — see LICENSE.
