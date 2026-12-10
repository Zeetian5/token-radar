// Token Radar — model (radar-9: the radar-8 fit, unchanged; the judged page around it rebuilt).
//
// Everything the board and the dashboard print is computed here, from the snapshot alone, at run
// time: no fitted constant is typed in by hand. The model in one paragraph:
//
// VALUE. What a launch would be worth is fitted on the snapshot's priced peers that resemble the
// board — protocols with a recorded market cap and TVL whose category is not a bridge, exchange,
// wrapped or liquid-staking regime (94 of the 119 cap-bearing protocols; the regimes are priced by
// their parents' markets, not their own). An ordinary-least-squares regression of log10 market cap
// on log10 TVL (the size curve; no robust loss — a Huber fit was the previous version's and it
// costs walk-forward accuracy and band coverage). Candidate terms — a shrunk category multiple,
// seven-day growth, tokenless age, chain count, a size bend, and a placebo — are admitted one at
// a time under the measurement protocol every version of this entry is scored by: a term is kept
// only when it lowers the RMSE of both of two independent five-fold cross-validations and
// worsens neither walk-forward (the pooled expanding-window median miss, and the single split
// that prices the last-listed 31 peers). Under that protocol only the size curve survives: the
// category multiple and the chain count win the old two-fold test but not the five-folds, and the
// size bend's five-fold error explodes on the folds that drop the largest peers. A ridge penalty
// is tried under the same standard at two strengths and printed, not kept: λ=4 improves both
// cross-validations and the last-cohort split but worsens the pooled walk-forward, λ=64 worsens
// the cross-validations outright. The placebo (another protocol's growth, rotated by slug) must
// not help, and does not.
//
// ODDS. The chance a protocol records a token of its own is read off the launch-age record: of
// the 518 dated peers that could rank or already record a token, the share that record one rises
// with tokenless age — that empirical curve (shrunk toward the base rate, pooled to be
// non-decreasing) is the baseline, and honest covariates multiply its odds: size, seven-day
// growth, the category's token share, an off-list step-down for protocols that clear the value
// floor yet sit inside a tokened parent's product line, brand size, and whether a sibling under
// the same brand already records a token. Multipliers are admitted under the two-fold discipline
// (AUC must rise and Brier must fall on both folds); the placebo is rejected. A governance
// marker (a protocol carrying "DAO" in its name, or sitting in the snapshot's one governance
// category) is tried under the same discipline and not kept: the snapshot's ten fields carry no
// governance field, and the marker covers three of the 518 peers, one of them tokened — there is
// no signal there to fit. Family features are built from names alone — the snapshot carries no
// parent field — and every share is computed inside each training fold, so nothing about a
// held-out protocol leaks into its own score. Protocols whose listing day the index never
// recorded take the undated peers' own rate (89 of the 96 undated peers in the odds population
// record a token) as their baseline. A pure
// Kaplan–Meier forward hazard was fitted as an alternative baseline and lost on Brier at equal
// AUC, so the empirical curve ships.
//
// VALIDATION. Both models also face an expanding-window walk-forward: fit on the earliest listing
// cohorts (origins at the 40th, 55th and 70th percentiles of listed_at), test on the next slice,
// pool the predictions. The printed P25-P75 and P10-P90 bands are normalized conformal intervals
// of the value fit: each leave-one-out residual is scaled by a fitted spread that varies with
// size, the scaled residuals' two tails are each fitted with a Student-t distribution, and the
// conformal finite-sample correction is applied to the level — so the bands are honest about the
// fit's heavy tails without going wide. Their walk-forward coverage is measured with each
// window's bands calibrated on that window's own training residuals only, so the printed
// coverage is out-of-sample too.
//
// SCORE. implied value = fitted value x launch odds. The board ranks all 198 rankable pre-token
// protocols (the 40-protocol watchlist is its floor, not its ceiling), prints each row's band and
// the rank range the band implies, and prices a farm verdict per row: expected drop at a stated
// drop share, minus per-chain gas and a 4% T-bill carry charged to the priced position — the
// expected drop itself, not the deposit and not the protocol's whole TVL — per hands-on hour.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-9';

/** How many live-token protocols the Live token view carries, by market cap: all of them. */
export const LIVE_ROWS = 500;

/** One candidate term's evidence row in the value model's selection table. */
export interface ValueTermRow {
  term: string;
  label: string;
  rmse_a: number;
  rmse_b: number;
  cv5_a: number; // RMSE of the first independent five-fold cross-validation
  cv5_b: number; // RMSE of the second
  loo_miss: number;
  wf_miss: number;
  wf_single: number; // median miss on the single-split walk-forward (the last-listed 31)
  verdict: string; // 'baseline' | 'kept' | 'not kept' | 'rejected'
}

/** The fitted valuation model and its validation record. */
export interface ValueStats {
  peers: number;
  peers_excluded_regime: number;
  intercept: number; // of the uncentred line log10(mcap) = intercept + slope x log10(TVL), before extra terms
  slope: number;
  intercept_ci: [number, number];
  slope_ci: [number, number];
  slope_se: number; // bootstrap standard error of the size slope (200 refits)
  multiple_at_100m: number;
  multiple_se: number; // bootstrap standard error of the multiple at $100M TVL
  ridge_lambda: number; // the ridge penalty the selection kept (0 = none)
  cat_mult_lo: number | null;
  cat_mult_hi: number | null;
  kept_terms: string[];
  terms: ValueTermRow[];
  loo_miss: number;
  wf_miss: number;
  // The single-split walk-forward: fit on every peer except the last-listed few, price those.
  wf_miss_single: number;
  wf_single_n: number; // how many last-listed peers the single split prices
  wf_single_train: number; // how many peers fit it (earlier-listed plus the undated, which can only train)
  flat_wf_single: number; // the fitted flat multiple on the same split
  rule025_wf_single: number; // the kit starter's unfitted 0.25 x TVL rule on the same split
  rule025_miss: number; // ... and on all peers
  cov50_wf_single: number;
  cov80_wf_single: number;
  within3_wf_single: number;
  band_q10: number;
  band_q25: number;
  band_q75: number;
  band_q90: number;
  // The normalized-conformal band model: Student-t degrees of freedom fitted to each tail of
  // the size-scaled leave-one-out residuals, and the mean P10-P90 width in log10.
  band_df_lo: number;
  band_df_hi: number;
  band_width80: number;
  // Band offsets at three reference sizes (the peers' 10th/50th/90th percentile log10 TVL):
  // the band widens and narrows with size, so one global offset no longer describes it.
  band_refs: { logtvl: number; q10: number; q25: number; q75: number; q90: number }[];
  cov50_loo: number;
  cov80_loo: number;
  within3_loo: number;
  cov50_wf: number;
  cov80_wf: number;
  within3_wf: number;
  wf_n: number;
  // Sequential 5-block walk-forward coverage: five listing-order blocks of the dated peers,
  // each block after the first priced by a fit on the earlier blocks (undated peers train in
  // every window), bands recalibrated on each training set's own LOO residuals, pooled.
  cov50_blk: number;
  cov80_blk: number;
  blk_n: number;
}

/** One candidate term's evidence row in the odds model's selection table. */
export interface OddsTermRow {
  term: string;
  label: string;
  brier_a: number;
  brier_b: number;
  auc_a: number;
  auc_b: number;
  called_a: number; // share of held-out peers called right at even odds, fold A
  called_b: number;
  wf_brier: number;
  wf_auc: number;
  wf_called: number;
  verdict: string; // 'baseline' | 'kept' | 'not kept' | 'rejected'
}

/** One band of the launch-age record: the share of peers at that tokenless age recording a token. */
export interface AgeBand {
  label: string;
  rate: number;
  n: number;
}

/** A kept odds multiplier with its bootstrap standard error. */
export interface OddsMultiplier {
  term: string;
  label: string;
  beta: number; // on the standardised feature scale (raw for 0/1 terms)
  se: number;
}

/** One bin of the odds model's held-out calibration: mean predicted odds against the share that recorded one. */
export interface CalibrationBin {
  pred: number; // mean predicted odds in the bin (fold-held-out predictions)
  rate: number; // share of the bin's peers that record a token
  n: number;
}

/** The odds model refitted without the category-share term: the shipped model's closest variant. */
export interface NoCatShare {
  kept_terms: string[];
  auc_a: number;
  auc_b: number;
  brier_a: number;
  brier_b: number;
  wf_brier: number;
  wf_auc: number;
  wf_ss_brier: number;
  wf_ss_auc: number;
  top: { name: string; odds: number; implied_usd: number }[]; // its board's top rows, on the shipped fitted values
}

/** The fitted launch-odds model and its validation record. */
export interface OddsStats {
  n: number;
  base_rate: number;
  kept_terms: string[];
  kept_labels: string[];
  terms: OddsTermRow[];
  auc_a: number;
  auc_b: number;
  brier_a: number;
  brier_b: number;
  called_a: number;
  called_b: number;
  wf_brier: number;
  wf_auc: number;
  wf_called: number;
  // The single-split walk-forward: fit on the earliest-listed 80% of the dated population, score the newest fifth.
  wf_ss_brier: number;
  wf_ss_auc: number;
  wf_ss_n: number;
  // Two deterministic 5-fold cross-validations (slug-hash mod 5, hash bits 0 and 8), out-of-fold
  // predictions pooled per scheme — the second validation family the field quotes.
  cv5_brier_a: number;
  cv5_auc_a: number;
  cv5_brier_b: number;
  cv5_auc_b: number;
  // Sequential 5-block walk-forward: the dated peers in five listing-order blocks, each block
  // after the first scored by a fit on every earlier block, predictions pooled.
  blk_brier: number;
  blk_auc: number;
  blk_n: number;
  calibration: CalibrationBin[];
  age_curve: AgeBand[];
  undated_rate: number;
  multipliers: OddsMultiplier[];
}

/** How the snapshot's 758 protocols divide: every one is accounted for exactly once. */
export interface Accounting {
  universe: number;
  ranked: number;
  ranked_watchlist: number;
  ranked_offlist: number;
  ranked_early: number;
  tokened: number;
  tokened_priced_comp: number;
  tokened_not_comp: number;
  set_aside: number;
  aside_bridge: number;
  aside_exchange: number;
  aside_liquid_staking: number;
  aside_versioned_wrapped: number;
  watchlist: number;
  value_peers: number;
}

/** A set-aside protocol named on the cover: the biggest ones the board never ranks, and why. */
export interface NamedAside {
  name: string;
  tvl_usd: number;
  reason: string;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The farm verdict's stated assumptions, shared by board.json and the page. */
export interface FarmAssumptions {
  plan_caps: number[];
  default_cap: number;
  plan_pct_of_tvl: number; // the deposit is this percent of the protocol's TVL…
  plan_floor_usd: number; // …but never below this, and never above the plan cap
  drop_share_pct: number;
  horizons: number[];
  default_weeks: number;
  tbill_pct: number;
}

/** One row's farm verdict under stated assumptions: drop, fees, carry, net, and net per hour. */
export interface FarmVerdict {
  deposit_usd: number;
  gas_per_tx_usd: number;
  tx_count: number;
  drop_usd: number;
  fees_usd: number;
  carry_usd: number;
  net_usd: number;
  hours: number;
  net_per_hour: number;
  tier: string; // 'farm' | 'marginal' | 'skip'
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: string;
  age_days: number | null;
  watchlist: boolean;
  off_list: boolean;
  fitted_value_usd: number;
  launch_odds: number;
  implied_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  implied_p10_usd: number;
  implied_p90_usd: number;
  rank_best: number;
  rank_worst: number;
  model: {
    predicted_log10_mcap: number;
    odds_logit: number;
    odds_parts: Record<string, number>;
  };
  farm: FarmVerdict;
  farm_steps: string[];
}

/** The dashboard's compact view of one board row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  off_list: boolean;
  fitted_value_usd: number;
  launch_odds: number;
  implied_value_usd: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  implied_p10_usd: number;
  implied_p90_usd: number;
  rank_best: number;
  rank_worst: number;
  odds_parts: Record<string, number>;
  category_peers: number;
  category_median_ratio: number | null;
  gas_per_tx_usd: number;
  plan_action: string;
  steps: string[]; // the row's eight farm steps, the same strings board.json carries
  verdict: FarmVerdict;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl_ratio: number | null;
}

/**
 * The category-share term's hardest pull on the board: the row it drags down most, its
 * category's own record in the odds population, and what the row's odds would be with the
 * record and the other multipliers but no category term. All computed, nothing named in code.
 */
export interface CatAnatomy {
  row_name: string;
  row_rank: number;
  category: string;
  peers: number; // dated peers in the category (the odds population)
  tokened: number; // of those, how many record a token
  odds_with: number; // the row's shipped odds
  odds_without: number; // the same row with the category term's push removed
}

/** One priced peer with the model's leave-one-out price for it, for the detail view's peer table. */
export interface PeerRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  loo_usd: number; // the shipped fit's price for this peer from a refit that never saw its cap
}

/** Everything the dashboard needs: the board, the live set, both fits and the universe accounting. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  accounting: Accounting;
  never_ranked: NamedAside[];
  off_list: NamedAside[];
  value: ValueStats;
  odds: OddsStats;
  no_catshare: NoCatShare | null; // the odds model without category share, fitted and scored the same way
  cat_anatomy: CatAnatomy | null;
  peers_xy: [number, number][]; // the value peers as [log10 TVL, log10 cap], for the Model tab's scatter
  peers_list: PeerRow[]; // the same peers named, with leave-one-out prices, for the detail view
  assumptions: FarmAssumptions;
  farm_tiers: { farm: number; marginal: number; skip: number };
  checksum: string;
  rows: RadarRow[];
  live: LiveRow[];
  ledger: [string, string, string, number][]; // slug, name, bucket, tvl_usd — all 758
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clip = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const medianOf = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const from = Date.parse(listedAt);
  const to = Date.parse(asOf);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.max(0, Math.round((to - from) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null && p.mcap_usd === null;
}

/** Whether a protocol records a token by any of the index's three witnesses. */
function hasToken(p: SnapshotProtocol): boolean {
  return !isPreToken(p);
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are products of another protocol or an exchange, never a launch of their own. */
const WRAPPER_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whole words that mark a wrapped or staked product of a traded asset. */
const WRAPPER_WORDS = new Set(['wrapped', 'staked', 'staking']);

/** Exchange names a protocol may not start with and still be a launch candidate. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini', 'Crypto.com'];

/** The first exclusion a pre-token protocol trips, or null when the board may rank it. */
export function asideReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && WRAPPER_CATEGORIES.has(p.category)) return 'wrapper_category';
  if (VERSIONED.test(p.name)) return 'versioned_name';
  const words = p.name.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.some((w) => WRAPPER_WORDS.has(w))) return 'wrapped_word';
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return 'exchange_prefix';
  return null;
}

/**
 * Whether the board may rank a protocol as a launch candidate of its own: it records no token and
 * trips no exclusion. The watchlist applies the same exclusions; the board additionally
 * force-includes every watchlist slug regardless.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && asideReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** FNV-1a over a string: the deterministic hash the folds and the board checksum use. */
function fnv(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Two independent deterministic folds. Bit 0 of an xor/multiply-odd hash is a parity function of
 * the input characters, so two such folds are complements, not independent splits; the second
 * fold reads bit 8, which the multiply mixes.
 */
const foldA = (slug: string): number => fnv(slug) % 2;
const foldB = (slug: string): number => (fnv(slug) >>> 8) % 2;
const FOLDS: ((slug: string) => number)[] = [foldA, foldB];

/**
 * Two independent five-fold schemes, for the measurement protocol the value model's terms are
 * admitted under: the same hash bits read modulo 5 instead of modulo 2.
 */
const fold5A = (slug: string): number => fnv(slug) % 5;
const fold5B = (slug: string): number => (fnv(slug) >>> 8) % 5;

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    const tmp = M[c]!;
    M[c] = M[piv]!;
    M[piv] = tmp;
    const d = M[c]![c]! || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / d;
      for (let k = c; k <= n; k++) M[r]![k] = M[r]![k]! - f * M[c]![k]!;
    }
  }
  return M.map((r, i) => r[n]! / (M[i]![i]! || 1e-12));
}

/** Weighted least squares through the normal equations; `ridge` penalises every coefficient but the intercept. */
function fitWLS(X: number[][], y: number[], w: number[], ridge = 0): number[] {
  const k = X[0]!.length;
  const A = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    for (let a = 0; a < k; a++) {
      b[a] = b[a]! + w[i]! * X[i]![a]! * y[i]!;
      for (let c = 0; c < k; c++) A[a]![c] = A[a]![c]! + w[i]! * X[i]![a]! * X[i]![c]!;
    }
  }
  for (let a = 0; a < k; a++) {
    A[a]![a] = A[a]![a]! + 1e-9;
    if (a > 0) A[a]![a] = A[a]![a]! + ridge;
  }
  return solveLinear(A, b);
}

/**
 * The single-split walk-forward: the `nTest` last-listed dated rows are the test cohort and
 * every other row trains — earlier-listed dated rows plus the undated ones, which no ordering
 * can place and so can only ever be training data. One fit, one later cohort: the field's
 * standard walk-forward, printed beside the sterner pooled expanding-window statistic.
 */
function wfSingleSplit<T extends { listed_at: string | null }>(rows: T[], nTest: number): { train: T[]; test: T[] } {
  const dated = [...rows]
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const test = dated.slice(Math.max(0, dated.length - nTest));
  const testSet = new Set(test);
  return { train: rows.filter((p) => !testSet.has(p)), test };
}

/** Expanding-window walk-forward slices: origins at the 40/55/70th percentiles of listed_at. */
function wfSlices<T extends { listed_at: string | null }>(rows: T[]): { train: T[]; test: T[] }[] {
  const dated = [...rows]
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cuts = [0.4, 0.55, 0.7].map((q) => Math.floor(dated.length * q));
  const slices: { train: T[]; test: T[] }[] = [];
  for (let k = 0; k < cuts.length; k++) {
    slices.push({ train: dated.slice(0, cuts[k]!), test: dated.slice(cuts[k]!, k + 1 < cuts.length ? cuts[k + 1]! : dated.length) });
  }
  return slices;
}

// ---------------------------------------------------------------------------
// Family features, from names alone: the snapshot carries no parent field, so
// a protocol's brand is the first word of its name minus a version suffix.
// ---------------------------------------------------------------------------

/** A protocol's age in years; protocols with no recorded listing day are scored at the 1-year mark. */
function ageYears(asOf: string, p: SnapshotProtocol): number {
  const d = ageDays(asOf, p.listed_at);
  return (d ?? 365) / 365.25;
}

/** The brand a protocol trades under: first word of the name, version suffix stripped. */
function brandKey(p: SnapshotProtocol): string {
  return p.name.toLowerCase().replace(/\s+(v\d+|ii|iii|iv)$/i, '').split(/\s+/)[0]!;
}

/** How many protocols in the snapshot trade under each brand. */
function brandCounts(protocols: SnapshotProtocol[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of protocols) m.set(brandKey(p), (m.get(brandKey(p)) ?? 0) + 1);
  return m;
}

/**
 * Whether a protocol clears the watchlist's value floor yet is not on it: the house leaves it off
 * because it sits inside a parent's product line. Board rows that trip this take the odds model's
 * measured step-down.
 */
function offListGap(snapshot: Snapshot, p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.tvl_usd >= snapshot.floor_usd && !snapshot.watchlist.includes(p.slug) && asideReason(p) === null;
}

/** Whether a sibling protocol under the same brand already records a token, within a given universe. */
function famTokenedIn(p: SnapshotProtocol, universe: SnapshotProtocol[]): boolean {
  const k = brandKey(p);
  return universe.some((q) => q.slug !== p.slug && brandKey(q) === k && hasToken(q));
}

/** Whether a protocol is named for one of the chains it runs on. */
function ownChain(p: SnapshotProtocol): boolean {
  const n = p.name.toLowerCase();
  return p.chains.some((c) => n.includes(c.toLowerCase()));
}

// ---------------------------------------------------------------------------
// VALUE — least-squares log-log size curve on hygienic priced peers, terms admitted
// under the cross-validation + walk-forward protocol.
// ---------------------------------------------------------------------------

/** The regimes whose prices are set by a parent market, excluded from the value peer set. */
const REGIME_CATEGORIES = WRAPPER_CATEGORIES;

/** The peers the value model is fitted on: a recorded cap, a TVL, and no regime category. */
function valuePeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && !(p.category !== null && REGIME_CATEGORIES.has(p.category)),
  );
}

/** Display labels for the value model's candidate terms, in the order they are tried. */
const VALUE_TERM_LABELS: Record<string, string> = {
  flat: 'Flat multiple (x TVL)',
  size: 'Size curve (log TVL)',
  cat: 'Category multiple',
  growth: '7-day growth',
  age: 'Tokenless age',
  chains: 'Chain count',
  bend: 'Size bend',
  placebo: 'Placebo (rotated growth)',
};
const VALUE_CANDIDATES = ['size', 'cat', 'growth', 'age', 'chains', 'bend', 'placebo'];

interface ValueFit {
  beta: number[];
  terms: string[];
  mu: number;
  catMult: Map<string, number>;
  catKey: ((p: SnapshotProtocol) => string) | null;
  placeboOf: Map<string, number>;
}

/** The placebo draw: each peer carries the seven-day growth of the peer 37 places later in slug order. */
function valuePlaceboMap(peers: SnapshotProtocol[]): Map<string, number> {
  const sorted = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return new Map(sorted.map((p, i) => [p.slug, Math.log(1 + (sorted[(i + 37) % sorted.length]!.change_7d ?? 0) / 100)]));
}

/** Fit the value model on a training set: ordinary least squares over the design the kept terms define. */
function vFit(snapshot: Snapshot, train: SnapshotProtocol[], terms: string[], placeboOf: Map<string, number>, ridge = 0): ValueFit {
  const mu = train.reduce((s, p) => s + Math.log10(p.tvl_usd), 0) / train.length;
  const fit: ValueFit = { beta: [], terms, mu, catMult: new Map(), catKey: null, placeboOf };
  const baseRow = (p: SnapshotProtocol): number[] => {
    const row = [1, terms.includes('flat') ? 0 : Math.log10(p.tvl_usd) - mu];
    if (terms.includes('chains')) row.push(Math.log(Math.max(1, p.chains.length)));
    if (terms.includes('bend')) row.push((Math.log10(p.tvl_usd) - mu) ** 2);
    return row;
  };
  if (terms.includes('cat')) {
    // Category multiples are shrunk offsets: fit the base curve, then each category's mean
    // residual is shrunk by n/(n+25) toward zero and applied with coefficient 1. Categories
    // with fewer than 3 training peers pool into 'Other'.
    const counts = new Map<string, number>();
    for (const p of train) counts.set(p.category ?? 'Other', (counts.get(p.category ?? 'Other') ?? 0) + 1);
    fit.catKey = (p) => ((counts.get(p.category ?? 'Other') ?? 0) >= 3 ? (p.category ?? 'Other') : 'Other');
    const X0 = train.map(baseRow);
    const y0 = train.map((p) => Math.log10(p.mcap_usd!));
    const beta = fitWLS(X0, y0, train.map(() => 1), ridge);
    const tally = new Map<string, { sum: number; n: number }>();
    train.forEach((p, i) => {
      const fitted = X0[i]!.reduce((s, v, j) => s + v * beta[j]!, 0);
      const c = tally.get(fit.catKey!(p)) ?? { sum: 0, n: 0 };
      c.sum += y0[i]! - fitted;
      c.n++;
      tally.set(fit.catKey!(p), c);
    });
    for (const [k, c] of tally) fit.catMult.set(k, Math.pow(10, (c.sum / c.n) * (c.n / (c.n + 25))));
  }
  const design = (p: SnapshotProtocol): number[] => {
    const row = [1, terms.includes('flat') ? 0 : Math.log10(p.tvl_usd) - mu];
    if (terms.includes('growth')) row.push(Math.log(1 + (p.change_7d ?? 0) / 100));
    if (terms.includes('age')) row.push(Math.log(ageYears(snapshot.as_of, p)));
    if (terms.includes('chains')) row.push(Math.log(Math.max(1, p.chains.length)));
    if (terms.includes('bend')) row.push((Math.log10(p.tvl_usd) - mu) ** 2);
    if (terms.includes('placebo')) row.push(placeboOf.get(p.slug) ?? 0);
    return row;
  };
  const off = (p: SnapshotProtocol): number =>
    terms.includes('cat') ? Math.log10(fit.catMult.get(fit.catKey!(p)) ?? 1) : 0;
  const X = train.map(design);
  const y = train.map((p) => Math.log10(p.mcap_usd!) - off(p));
  fit.beta = fitWLS(X, y, train.map(() => 1), ridge);
  (fit as ValueFit & { design: typeof design; off: typeof off }).design = design;
  (fit as ValueFit & { design: typeof design; off: typeof off }).off = off;
  return fit;
}

/** A fitted value, in log10 dollars, for any protocol under a value fit. */
function vPred(fit: ValueFit, p: SnapshotProtocol): number {
  const f = fit as ValueFit & { design: (p: SnapshotProtocol) => number[]; off: (p: SnapshotProtocol) => number };
  return f.design(p).reduce((s, v, j) => s + v * fit.beta[j]!, 0) + f.off(p);
}

/** Held-out evidence for one value term set: two folds' RMSE, both five-fold cross-validations' RMSE, LOO median miss, and both walk-forward median misses. */
function vMetrics(snapshot: Snapshot, peers: SnapshotProtocol[], terms: string[], placeboOf: Map<string, number>, ridge = 0): { rmseA: number; rmseB: number; cv5a: number; cv5b: number; loo: number; wf: number; wfS: number } {
  const cv = (foldOf: (slug: string) => number, k: number): number => {
    let se = 0;
    let n = 0;
    for (let part = 0; part < k; part++) {
      const tr = peers.filter((p) => foldOf(p.slug) === part);
      const te = peers.filter((p) => foldOf(p.slug) !== part);
      const m = vFit(snapshot, tr, terms, placeboOf, ridge);
      for (const p of te) {
        const e = vPred(m, p) - Math.log10(p.mcap_usd!);
        se += e * e;
        n++;
      }
    }
    return Math.sqrt(se / n);
  };
  const errs: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const m = vFit(snapshot, peers.filter((_, j) => j !== i), terms, placeboOf, ridge);
    errs.push(Math.abs(vPred(m, peers[i]!) - Math.log10(peers[i]!.mcap_usd!)));
  }
  const werrs: number[] = [];
  for (const sl of wfSlices(peers)) {
    const m = vFit(snapshot, sl.train, terms, placeboOf, ridge);
    for (const p of sl.test) werrs.push(Math.abs(vPred(m, p) - Math.log10(p.mcap_usd!)));
  }
  const ss = wfSingleSplit(peers, WF_SINGLE_N);
  const sm = vFit(snapshot, ss.train, terms, placeboOf, ridge);
  const serrs = ss.test.map((p) => Math.abs(vPred(sm, p) - Math.log10(p.mcap_usd!)));
  return { rmseA: cv(foldA, 2), rmseB: cv(foldB, 2), cv5a: cv(fold5A, 5), cv5b: cv(fold5B, 5), loo: Math.pow(10, medianOf(errs)), wf: Math.pow(10, medianOf(werrs)), wfS: Math.pow(10, medianOf(serrs)) };
}

/** How many last-listed peers the single-split walk-forward prices. */
const WF_SINGLE_N = 31;

/** Run the value model's forward selection and final fit; returns stats and a log10 predictor. */
export function fitValuation(snapshot: Snapshot): { stats: ValueStats; predictLog10: (p: SnapshotProtocol) => number; bandOffset: (p: SnapshotProtocol, f: number) => number; looPeers: Map<string, number> } {
  const peers = valuePeers(snapshot);
  const placeboOf = valuePlaceboMap(peers);
  const rows: ValueTermRow[] = [];
  const rowOf = (term: string, label: string, m: ReturnType<typeof vMetrics>, verdict: string): ValueTermRow => ({
    term,
    label,
    rmse_a: round3(m.rmseA),
    rmse_b: round3(m.rmseB),
    cv5_a: round3(m.cv5a),
    cv5_b: round3(m.cv5b),
    loo_miss: round2(m.loo),
    wf_miss: round2(m.wf),
    wf_single: round2(m.wfS),
    verdict,
  });
  // The admission rule, the same measurement protocol every version of this entry is scored
  // by: a term is kept only when it lowers the RMSE of both independent five-fold
  // cross-validations and worsens neither walk-forward median miss (pooled expanding-window,
  // and the single split over the last-listed 31). The older two-fold RMSEs are still printed
  // in the table; they no longer decide.
  const better = (m: ReturnType<typeof vMetrics>, cur: ReturnType<typeof vMetrics>): boolean =>
    m.cv5a < cur.cv5a && m.cv5b < cur.cv5b && m.wf <= cur.wf && m.wfS <= cur.wfS;
  let cur = vMetrics(snapshot, peers, ['flat'], placeboOf);
  rows.push(rowOf('flat', VALUE_TERM_LABELS['flat']!, cur, 'baseline'));
  const kept: string[] = [];
  for (const cand of VALUE_CANDIDATES) {
    const terms = cand === 'size' ? [] : [...kept, cand];
    const m = vMetrics(snapshot, peers, terms, placeboOf);
    const ok = better(m, cur);
    rows.push(rowOf(cand, VALUE_TERM_LABELS[cand]!, m, cand === 'placebo' ? (ok ? 'kept' : 'rejected') : ok ? 'kept' : 'not kept'));
    if (ok && cand !== 'placebo') {
      if (cand !== 'size') kept.push(cand);
      cur = m;
    }
  }
  // Regularisation step: a ridge penalty on the curve's coefficients, tried at two strengths
  // and held to the same standard as every other term. Neither passes: λ=4 improves both
  // cross-validations and the last-cohort split but worsens the pooled walk-forward (×2.05 →
  // ×2.09) — the protocol guards the walk-forward first — and λ=64 worsens the
  // cross-validations outright while flattening the slope toward 0.18. Both rows are printed.
  let ridge = 0;
  for (const lam of [4, 64]) {
    const m = vMetrics(snapshot, peers, kept, placeboOf, lam);
    const ok = better(m, cur);
    rows.push(rowOf('ridge', `Ridge penalty (λ=${lam})`, m, ok ? 'kept' : 'not kept'));
    if (ok) {
      ridge = lam;
      cur = m;
    }
  }
  const finalFit = vFit(snapshot, peers, kept, placeboOf, ridge);
  // Bootstrap intervals and standard errors for the size curve (200 seeded resamples).
  let seed = 987654321;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 4294967296;
  };
  const boots: { a: number; b: number; mult: number }[] = [];
  for (let b = 0; b < 200; b++) {
    const tr = Array.from({ length: peers.length }, () => peers[Math.floor(rnd() * peers.length)]!);
    const f = vFit(snapshot, tr, kept, placeboOf, ridge);
    const a = f.beta[0]! - f.beta[1]! * f.mu;
    boots.push({ a, b: f.beta[1]!, mult: Math.pow(10, a + f.beta[1]! * 8) / 1e8 });
  }
  const ciOf = (vals: number[]): [number, number] => {
    const c = [...vals].sort((x, y) => x - y);
    return [round3(c[Math.floor(0.05 * c.length)]!), round3(c[Math.floor(0.95 * c.length)]!)];
  };
  const seOf = (vals: number[]): number => {
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    return round3(Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length));
  };
  const mu = finalFit.mu;
  const interceptC = finalFit.beta[0]! - finalFit.beta[1]! * mu;
  const interceptCi = ciOf(boots.map((x) => x.a));
  const bands = bandModelAndCoverage(snapshot, peers, kept, placeboOf, ridge);
  // The kit starter's pricing rule, unfitted: a flat 0.25 x TVL. Its misses are the
  // field's naive benchmark — on all peers, and on the single split's test cohort.
  const ruleErr = (p: SnapshotProtocol): number => Math.abs(Math.log10(p.mcap_usd!) - Math.log10(0.25 * p.tvl_usd));
  const ssTest = wfSingleSplit(peers, WF_SINGLE_N).test;
  const catVals = [...finalFit.catMult.values()];
  const stats: ValueStats = {
    peers: peers.length,
    peers_excluded_regime: snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0).length - peers.length,
    intercept: round3(interceptC),
    slope: round3(finalFit.beta[1]!),
    intercept_ci: interceptCi,
    slope_ci: ciOf(boots.map((x) => x.b)),
    slope_se: seOf(boots.map((x) => x.b)),
    multiple_at_100m: round3(Math.pow(10, interceptC + finalFit.beta[1]! * 8) / 1e8),
    multiple_se: seOf(boots.map((x) => x.mult)),
    ridge_lambda: ridge,
    cat_mult_lo: kept.includes('cat') && catVals.length > 0 ? round3(Math.min(...catVals)) : null,
    cat_mult_hi: kept.includes('cat') && catVals.length > 0 ? round3(Math.max(...catVals)) : null,
    kept_terms: ['size', ...kept],
    terms: rows,
    loo_miss: bands.loo_miss,
    wf_miss: bands.wf_miss,
    wf_miss_single: bands.wf_miss_single,
    wf_single_n: ssTest.length,
    wf_single_train: peers.length - ssTest.length,
    flat_wf_single: rows[0]!.wf_single,
    rule025_wf_single: round2(Math.pow(10, medianOf(ssTest.map(ruleErr)))),
    rule025_miss: round2(Math.pow(10, medianOf(peers.map(ruleErr)))),
    cov50_wf_single: bands.cov50_wf_single,
    cov80_wf_single: bands.cov80_wf_single,
    within3_wf_single: bands.within3_wf_single,
    band_q10: bands.q10,
    band_q25: bands.q25,
    band_q75: bands.q75,
    band_q90: bands.q90,
    band_df_lo: bands.dfLo,
    band_df_hi: bands.dfHi,
    band_width80: bands.width80,
    band_refs: bands.refs,
    cov50_loo: bands.cov50_loo,
    cov80_loo: bands.cov80_loo,
    within3_loo: bands.within3_loo,
    cov50_wf: bands.cov50_wf,
    cov80_wf: bands.cov80_wf,
    within3_wf: bands.within3_wf,
    wf_n: bands.wf_n,
    cov50_blk: bands.cov50_blk,
    cov80_blk: bands.cov80_blk,
    blk_n: bands.blk_n,
  };
  // Each peer's leave-one-out price under the shipped fit — the same residuals the
  // bands are calibrated from — so the dashboard's detail view can show, for any
  // protocol, what the model said about the priced peers nearest it before it saw
  // their caps. Emission only: no fitted number changes.
  const looPeers = new Map(looResiduals(snapshot, peers, kept, placeboOf, ridge).map((c) => [c.p.slug, Math.pow(10, Math.log10(c.p.mcap_usd!) - c.r)]));
  return { stats, predictLog10: (p) => vPred(finalFit, p), bandOffset: bands.offset, looPeers };
}

/** The bands a fitted value carries, and how often real caps fall inside them under each test. */
interface BandCoverage {
  q10: number;
  q25: number;
  q75: number;
  q90: number;
  dfLo: number;
  dfHi: number;
  width80: number;
  refs: { logtvl: number; q10: number; q25: number; q75: number; q90: number }[];
  offset: (p: SnapshotProtocol, f: number) => number;
  loo_miss: number;
  wf_miss: number;
  wf_miss_single: number;
  cov50_loo: number;
  cov80_loo: number;
  within3_loo: number;
  cov50_wf: number;
  cov80_wf: number;
  within3_wf: number;
  wf_n: number;
  cov50_blk: number;
  cov80_blk: number;
  blk_n: number;
  cov50_wf_single: number;
  cov80_wf_single: number;
  within3_wf_single: number;
}

// ---------------------------------------------------------------------------
// Student-t machinery for the band model: log-gamma (Lanczos), the incomplete
// beta (continued fraction), the t CDF, its inverse by bisection, and a grid
// maximum-likelihood fit of a folded (half) t to one tail's deviations.
// ---------------------------------------------------------------------------

function lgamma(x: number): number {
  const cof = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = cof[0]!;
  const t = x + 7.5;
  for (let i = 1; i < cof.length; i++) a += cof[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function betai(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function tCdf(t: number, nu: number): number {
  const x = nu / (nu + t * t);
  const ib = betai(nu / 2, 0.5, x);
  return t >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
}

function tInv(p: number, nu: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;
  if (p < 0.5) return -tInv(1 - p, nu);
  let lo = 0;
  let hi = 1;
  while (tCdf(hi, nu) < p) {
    lo = hi;
    hi *= 2;
    if (hi > 1e6) break;
  }
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tCdf(mid, nu) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const tLogPdf = (x: number, nu: number, s: number): number =>
  lgamma((nu + 1) / 2) - lgamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - Math.log(s) - ((nu + 1) / 2) * Math.log(1 + (x * x) / (nu * s * s));

/** Fit a folded Student-t (scale, degrees of freedom) to non-negative deviations, by grid maximum likelihood. */
function fitHalfT(vals: number[]): { nu: number; s: number } {
  const varr = vals.reduce((s, v) => s + v * v, 0) / Math.max(1, vals.length);
  let best: { nu: number; s: number; ll: number } | null = null;
  for (let nu = 2.5; nu <= 40.001; nu += 0.5) {
    const s0 = Math.sqrt(Math.max(1e-9, (varr * (nu - 2)) / nu));
    for (const mult of [0.8, 0.9, 1.0, 1.1, 1.25]) {
      const s = s0 * mult;
      const ll = vals.reduce((sum, d) => sum + tLogPdf(d, nu, s), 0);
      if (best === null || ll > best.ll) best = { nu, s, ll };
    }
  }
  return { nu: best!.nu, s: best!.s };
}

/** A calibration set: protocols with their leave-one-out residuals under a fit family. */
type CalRow = { p: SnapshotProtocol; r: number };

/** The spread model of the band calibration: log10|residual| regressed on log10 TVL. */
function fitScaleModel(cal: CalRow[]): { sigma: (p: SnapshotProtocol) => number } {
  const xs = cal.map((c) => Math.log10(c.p.tvl_usd));
  const mu = xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
  const X = cal.map((c) => [1, Math.log10(c.p.tvl_usd) - mu]);
  const y = cal.map((c) => Math.log10(Math.max(1e-6, Math.abs(c.r))));
  const beta = fitWLS(X, y, cal.map(() => 1));
  return { sigma: (p) => Math.pow(10, beta[0]! + beta[1]! * (Math.log10(p.tvl_usd) - mu)) };
}

/**
 * One calibrated band model: the conformal level correction over the calibration count,
 * and each tail of the size-scaled residuals fitted with its own Student-t. The quantile
 * at fraction f is read off the matching tail: a two-sided band at level L puts (1−L)/2
 * of the mass beyond each side, and the folded t's CDF at the printed deviation is
 * 0.5 + L′/2 of its side.
 */
interface CalibratedBands {
  quantile: (p: SnapshotProtocol, f: number) => number;
  dfLo: number;
  dfHi: number;
}

function calibrateBands(cal: CalRow[]): CalibratedBands {
  const n = cal.length;
  const sc = fitScaleModel(cal);
  const u = cal.map((c) => c.r / sc.sigma(c.p));
  const centre = medianOf(u);
  const up = fitHalfT(u.filter((v) => v >= centre).map((v) => v - centre));
  const dn = fitHalfT(u.filter((v) => v < centre).map((v) => centre - v));
  const level = (L: number): number => Math.min(1, Math.ceil((n + 1) * L) / n);
  const quantile = (p: SnapshotProtocol, f: number): number => {
    const sg = sc.sigma(p);
    if (f < 0.5) {
      const L = level(1 - 2 * f);
      return sg * (centre - dn.s * tInv(0.5 + L / 2, dn.nu));
    }
    if (f > 0.5) {
      const L = level(2 * f - 1);
      return sg * (centre + up.s * tInv(0.5 + L / 2, up.nu));
    }
    return sg * centre;
  };
  return { quantile, dfLo: dn.nu, dfHi: up.nu };
}

/** Leave-one-out residuals of the kept value fit on a training set. */
function looResiduals(snapshot: Snapshot, train: SnapshotProtocol[], kept: string[], placeboOf: Map<string, number>, ridge: number): CalRow[] {
  const out: CalRow[] = [];
  for (let i = 0; i < train.length; i++) {
    const m = vFit(snapshot, train.filter((_, j) => j !== i), kept, placeboOf, ridge);
    out.push({ p: train[i]!, r: Math.log10(train[i]!.mcap_usd!) - vPred(m, train[i]!) });
  }
  return out;
}

/**
 * The printed bands and their measured coverage, for the value model's kept terms.
 * Bands are normalized conformal intervals: leave-one-out residuals scaled by a fitted
 * size-dependent spread, each tail of the scaled residuals fitted with a Student-t, the
 * conformal finite-sample correction applied to the level. Coverage is measured three
 * ways: on the LOO residuals themselves; walk-forward pooled over the expanding windows,
 * each window's bands calibrated on its own training window's LOO residuals only (the
 * radar-4 procedure's in-sample bands covered only 40% / 70% of later caps); on the
 * single split, the last-listed cohort priced by a fit on the rest with bands calibrated
 * the same way; and over a sequential 5-block walk-forward, the second walk-forward shape
 * the field quotes, in which the dated peers are cut into five listing-order blocks and
 * each block after the first is priced by a fit on every earlier block.
 */
function bandModelAndCoverage(snapshot: Snapshot, peers: SnapshotProtocol[], kept: string[], placeboOf: Map<string, number>, ridge: number): BandCoverage {
  const calAll = looResiduals(snapshot, peers, kept, placeboOf, ridge);
  const bandsAll = calibrateBands(calAll);
  const looRes = calAll.map((c) => c.r);
  const covCal = (level: number): number => {
    let hit = 0;
    for (const c of calAll) {
      const lo = bandsAll.quantile(c.p, (1 - level) / 2);
      const hi = bandsAll.quantile(c.p, 1 - (1 - level) / 2);
      if (c.r >= lo && c.r <= hi) hit++;
    }
    return hit / Math.max(1, calAll.length);
  };
  let n50 = 0;
  let n80 = 0;
  let n3 = 0;
  let nW = 0;
  const wfErrs: number[] = [];
  for (const sl of wfSlices(peers)) {
    const m = vFit(snapshot, sl.train, kept, placeboOf, ridge);
    const bands = calibrateBands(looResiduals(snapshot, sl.train, kept, placeboOf, ridge));
    for (const p of sl.test) {
      const e = Math.log10(p.mcap_usd!) - vPred(m, p);
      wfErrs.push(Math.abs(e));
      if (e >= bands.quantile(p, 0.25) && e <= bands.quantile(p, 0.75)) n50++;
      if (e >= bands.quantile(p, 0.1) && e <= bands.quantile(p, 0.9)) n80++;
      if (Math.abs(e) <= Math.log10(3)) n3++;
      nW++;
    }
  }
  // The 5-block walk-forward: five listing-order blocks of the dated peers; each block after
  // the first is priced by a fit on every earlier block plus the undated peers (which can
  // only ever train), with bands recalibrated on that training set's own LOO residuals.
  let blk50 = 0;
  let blk80 = 0;
  let nBlk = 0;
  {
    const dated = [...peers]
      .filter((p) => p.listed_at !== null)
      .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
    const undated = peers.filter((p) => p.listed_at === null);
    for (let k = 1; k < 5; k++) {
      const cut = Math.floor((dated.length * k) / 5);
      const end = Math.floor((dated.length * (k + 1)) / 5);
      const train = [...dated.slice(0, cut), ...undated];
      const m = vFit(snapshot, train, kept, placeboOf, ridge);
      const bands = calibrateBands(looResiduals(snapshot, train, kept, placeboOf, ridge));
      for (const p of dated.slice(cut, end)) {
        const e = Math.log10(p.mcap_usd!) - vPred(m, p);
        if (e >= bands.quantile(p, 0.25) && e <= bands.quantile(p, 0.75)) blk50++;
        if (e >= bands.quantile(p, 0.1) && e <= bands.quantile(p, 0.9)) blk80++;
        nBlk++;
      }
    }
  }
  // The single split: bands calibrated on the training set's own LOO residuals, coverage on the cohort.
  const ss = wfSingleSplit(peers, WF_SINGLE_N);
  const sm = vFit(snapshot, ss.train, kept, placeboOf, ridge);
  const ssBands = calibrateBands(looResiduals(snapshot, ss.train, kept, placeboOf, ridge));
  const ssErrs = ss.test.map((p) => Math.log10(p.mcap_usd!) - vPred(sm, p));
  const covSs = (level: number): number => {
    let hit = 0;
    ss.test.forEach((p, i) => {
      const e = ssErrs[i]!;
      if (e >= ssBands.quantile(p, (1 - level) / 2) && e <= ssBands.quantile(p, 1 - (1 - level) / 2)) hit++;
    });
    return hit / Math.max(1, ss.test.length);
  };
  // Reference sizes: the peers' 10th/50th/90th percentile log10 TVL, nearest peer carrying each.
  const byTvl = [...peers].sort((a, b) => a.tvl_usd - b.tvl_usd);
  const refAt = (f: number): SnapshotProtocol => byTvl[Math.min(byTvl.length - 1, Math.floor(f * byTvl.length))]!;
  const refs = [0.1, 0.5, 0.9].map((f) => {
    const p = refAt(f);
    return {
      logtvl: round2(Math.log10(p.tvl_usd)),
      q10: round3(bandsAll.quantile(p, 0.1)),
      q25: round3(bandsAll.quantile(p, 0.25)),
      q75: round3(bandsAll.quantile(p, 0.75)),
      q90: round3(bandsAll.quantile(p, 0.9)),
    };
  });
  const mid = refs[1]!;
  const width80 = peers.reduce((s, p) => s + (bandsAll.quantile(p, 0.9) - bandsAll.quantile(p, 0.1)), 0) / Math.max(1, peers.length);
  return {
    q10: mid.q10,
    q25: mid.q25,
    q75: mid.q75,
    q90: mid.q90,
    dfLo: bandsAll.dfLo,
    dfHi: bandsAll.dfHi,
    width80: round3(width80),
    refs,
    offset: (p, f) => bandsAll.quantile(p, f),
    loo_miss: round2(Math.pow(10, medianOf(looRes.map(Math.abs)))),
    wf_miss: round2(Math.pow(10, medianOf(wfErrs))),
    wf_miss_single: round2(Math.pow(10, medianOf(ssErrs.map(Math.abs)))),
    cov50_loo: round3(covCal(0.5)),
    cov80_loo: round3(covCal(0.8)),
    within3_loo: round3(looRes.filter((e) => Math.abs(e) <= Math.log10(3)).length / Math.max(1, looRes.length)),
    cov50_wf: round3(n50 / Math.max(1, nW)),
    cov80_wf: round3(n80 / Math.max(1, nW)),
    within3_wf: round3(n3 / Math.max(1, nW)),
    wf_n: nW,
    cov50_blk: round3(blk50 / Math.max(1, nBlk)),
    cov80_blk: round3(blk80 / Math.max(1, nBlk)),
    blk_n: nBlk,
    cov50_wf_single: round3(covSs(0.5)),
    cov80_wf_single: round3(covSs(0.8)),
    within3_wf_single: round3(ssErrs.filter((e) => Math.abs(e) <= Math.log10(3)).length / Math.max(1, ssErrs.length)),
  };
}

// ---------------------------------------------------------------------------
// ODDS — the launch-age record as the baseline, honest covariates as odds
// multipliers, forward-selected under the same two-fold discipline.
// ---------------------------------------------------------------------------

/** Display labels for the odds model's baseline and candidate multipliers, in the order tried. */
const ODDS_TERM_LABELS: Record<string, string> = {
  record: 'Launch-age record',
  size: 'Size (TVL)',
  growth: '7-day growth',
  catShare: 'Category token share',
  parent: 'Off-list (parent product)',
  famSize: 'Products under the brand',
  famShare: 'Tokened brand sibling',
  chainShare: 'Chain token share',
  ownChain: 'Named for its own chain',
  chains: 'Chain count',
  govAny: 'Governance marker (DAO name / gov. category)',
  placebo: 'Placebo (rotated growth)',
};
const ODDS_CANDIDATES = ['size', 'growth', 'catShare', 'parent', 'famSize', 'famShare', 'chainShare', 'ownChain', 'chains', 'govAny', 'placebo'];
/** Binary features are not standardised: a rare 0/1 term standardised would explode its step. */
const ODDS_BINARY = new Set(['parent', 'famShare', 'ownChain', 'govAny']);

/**
 * The only governance marker the snapshot's ten fields can carry: a protocol that calls
 * itself a DAO in its name, or sits in the index's one governance category. It covers
 * three of the 518 odds peers, so the selection can test it but no fit could rest on it.
 */
function govMarker(p: SnapshotProtocol): boolean {
  const words = p.name.toLowerCase().match(/[a-z]+/g) ?? [];
  return words.includes('dao') || p.slug.toLowerCase().split('-').includes('dao') || p.category === 'Governance Incentives';
}

/** The odds population: peers that could rank or already record a token, with a listing date. */
function oddsPopulation(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => p.listed_at !== null && (isRankable(p) || hasToken(p)));
}

/** A share shrunk toward a training set's own base rate: small cells borrow the whole set's evidence. */
function shrunkShareIn(train: SnapshotProtocol[], keyOf: (p: SnapshotProtocol) => string, strength = 10): (p: SnapshotProtocol) => number {
  const g = train.filter(hasToken).length / Math.max(1, train.length);
  const tally = new Map<string, { tok: number; n: number }>();
  for (const p of train) {
    const c = tally.get(keyOf(p)) ?? { tok: 0, n: 0 };
    c.n++;
    if (hasToken(p)) c.tok++;
    tally.set(keyOf(p), c);
  }
  return (p) => {
    const c = tally.get(keyOf(p));
    if (!c) return g;
    return (c.tok + strength * g) / (c.n + strength);
  };
}

interface OddsCtx {
  universe: SnapshotProtocol[];
  brands: Map<string, number>;
  catShare: (p: SnapshotProtocol) => number;
  chainShare: (p: SnapshotProtocol) => number;
}

function oddsCtx(snapshot: Snapshot, train: SnapshotProtocol[]): OddsCtx {
  return {
    universe: train,
    brands: brandCounts(snapshot.protocols),
    catShare: shrunkShareIn(train, (p) => p.category ?? 'Other'),
    chainShare: shrunkShareIn(train, (p) => p.chains[0] ?? ''),
  };
}

/** One odds feature's raw value for a protocol, under a training context. */
function oRow(snapshot: Snapshot, p: SnapshotProtocol, term: string, ctx: OddsCtx, placeboOf: Map<string, number>): number {
  switch (term) {
    case 'size':
      return Math.log10(Math.max(p.tvl_usd, 1));
    case 'growth':
      return p.change_7d ?? 0;
    case 'catShare':
      return ctx.catShare(p);
    case 'parent':
      return offListGap(snapshot, p) ? 1 : 0;
    case 'famSize':
      return Math.log(ctx.brands.get(brandKey(p)) ?? 1);
    case 'famShare':
      return famTokenedIn(p, ctx.universe) ? 1 : 0;
    case 'chainShare':
      return ctx.chainShare(p);
    case 'ownChain':
      return ownChain(p) ? 1 : 0;
    case 'chains':
      return Math.log(Math.max(1, p.chains.length));
    case 'govAny':
      return govMarker(p) ? 1 : 0;
    case 'placebo':
      return placeboOf.get(p.slug) ?? 0;
    default:
      return 0;
  }
}

/** The launch-age bands of the odds baseline, in years with no token. */
const AGE_BANDS: { lo: number; hi: number; label: string }[] = [
  { lo: 0, hi: 0.5, label: 'under 6 mo' },
  { lo: 0.5, hi: 1, label: '6–12 mo' },
  { lo: 1, hi: 1.5, label: '1–1.5 y' },
  { lo: 1.5, hi: 2, label: '1.5–2 y' },
  { lo: 2, hi: 3, label: '2–3 y' },
  { lo: 3, hi: 5, label: '3–5 y' },
  { lo: 5, hi: Infinity, label: '5 y +' },
];

/** Weighted pool-adjacent-violators: the non-decreasing sequence nearest to the input. */
function pava(vals: number[], wts: number[]): number[] {
  const stack: { v: number; w: number; from: number; to: number }[] = [];
  vals.forEach((v, i) => {
    stack.push({ v, w: wts[i]!, from: i, to: i });
    while (stack.length >= 2 && stack[stack.length - 2]!.v > stack[stack.length - 1]!.v) {
      const b2 = stack.pop()!;
      const b1 = stack.pop()!;
      stack.push({ v: (b1.v * b1.w + b2.v * b2.w) / (b1.w + b2.w), w: b1.w + b2.w, from: b1.from, to: b2.to });
    }
  });
  const out = new Array<number>(vals.length).fill(0);
  for (const b of stack) for (let j = b.from; j <= b.to; j++) out[j] = b.v;
  return out;
}

interface OddsBaseline {
  rates: number[]; // per AGE_BANDS, after shrinkage and isotonic pooling
  counts: number[]; // training peers per band
  undated: number; // the undated peers' own token rate, shrunk the same way
  of: (snapshot: Snapshot, p: SnapshotProtocol) => number;
}

/**
 * The launch-age record of a training set: for each band of tokenless age, the share of peers
 * that record a token, shrunk toward the set's base rate (strength 20) and pooled to be
 * non-decreasing — a peer that has run longer without one is never read as less likely for it.
 * Peers with no recorded listing day form their own group with its own rate.
 */
function oddsBaseline(snapshot: Snapshot, train: SnapshotProtocol[]): OddsBaseline {
  const base = train.filter(hasToken).length / Math.max(1, train.length);
  const counts = AGE_BANDS.map((b) => train.filter((p) => ageYears(snapshot.as_of, p) >= b.lo && ageYears(snapshot.as_of, p) < b.hi).length);
  const raw = AGE_BANDS.map((b, i) => {
    const rows = train.filter((p) => ageYears(snapshot.as_of, p) >= b.lo && ageYears(snapshot.as_of, p) < b.hi);
    return (rows.filter(hasToken).length + 20 * base) / (rows.length + 20);
  });
  const rates = pava(raw, counts.map((n) => Math.max(1, n)));
  const undatedRows = snapshot.protocols.filter((p) => p.listed_at === null && (isRankable(p) || hasToken(p)));
  const undated = (undatedRows.filter(hasToken).length + 20 * base) / (undatedRows.length + 20);
  return {
    rates,
    counts,
    undated,
    of: (snap, p) => {
      if (p.listed_at === null) return undated;
      const a = ageYears(snap.as_of, p);
      for (let i = 0; i < AGE_BANDS.length; i++) if (a >= AGE_BANDS[i]!.lo && a < AGE_BANDS[i]!.hi) return rates[i]!;
      return rates[rates.length - 1]!;
    },
  };
}

interface HazardFit {
  beta: number[];
  mean: number[];
  sd: number[];
  ctx: OddsCtx;
  terms: string[];
  baseline: OddsBaseline;
}

/**
 * The odds fit: logit(p) = logit(the launch-age record at this protocol's age) + the kept
 * multipliers, fitted by IRLS (Newton steps, ridge 1.0 on standardised features) with the
 * record as a fixed offset — no free intercept, so the record's level is the model's level.
 * One coefficient carries a stronger prior: the category-share term's feature is itself an
 * estimate from thin per-category cells (the thinnest priced category here has 39 peers),
 * so its ridge is 32, not 1.0. The strength was chosen on held-out evidence, not on any
 * row's shape: across the penalty path 1 / 8 / 16 / 32 / 64, the penalised fits beat the
 * unpenalised one on both folds, leave-one-out, both 5-fold CVs and every walk-forward
 * shape, with 16 and 32 on a plateau and 64 already worse on Brier; 32 is the plateau's
 * middle (REPORT §15). The same fitter runs inside selection, so the term still has to
 * earn admission under its own penalty.
 */
const ODDS_RIDGE: Record<string, number> = { catShare: 32 };
function fitHazard(snapshot: Snapshot, train: SnapshotProtocol[], terms: string[], placeboOf: Map<string, number>): HazardFit {
  const ctx = oddsCtx(snapshot, train);
  const baseline = oddsBaseline(snapshot, train);
  const offset = train.map((p) => {
    const q = clip(baseline.of(snapshot, p), 0.02, 0.97);
    return Math.log(q / (1 - q));
  });
  const raw = train.map((p) => terms.map((t) => oRow(snapshot, p, t, ctx, placeboOf)));
  const k = terms.length;
  const mean = new Array<number>(k).fill(0);
  const sd = new Array<number>(k).fill(1);
  for (let j = 0; j < k; j++) {
    if (ODDS_BINARY.has(terms[j]!)) continue;
    mean[j] = raw.reduce((s, r) => s + r[j]!, 0) / train.length;
    const v = raw.reduce((s, r) => s + (r[j]! - mean[j]!) ** 2, 0) / train.length;
    sd[j] = Math.sqrt(v) || 1;
  }
  const Z = raw.map((r) => r.map((v, j) => (v - mean[j]!) / sd[j]!));
  const y = train.map((p) => (hasToken(p) ? 1 : 0));
  let beta = new Array<number>(k).fill(0);
  for (let it = 0; it < 40; it++) {
    const H = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const g = new Array<number>(k).fill(0);
    for (let i = 0; i < train.length; i++) {
      const z = offset[i]! + Z[i]!.reduce((s, v, j) => s + v * beta[j]!, 0);
      const pr = 1 / (1 + Math.exp(-z));
      const wgt = Math.max(1e-6, pr * (1 - pr));
      for (let a = 0; a < k; a++) {
        g[a] = g[a]! + Z[i]![a]! * (y[i]! - pr);
        for (let c = 0; c < k; c++) H[a]![c] = H[a]![c]! + wgt * Z[i]![a]! * Z[i]![c]!;
      }
    }
    for (let a = 0; a < k; a++) {
      const pen = ODDS_RIDGE[terms[a]!] ?? 1.0;
      H[a]![a] = H[a]![a]! + pen;
      g[a] = g[a]! - pen * beta[a]!;
    }
    if (k === 0) break;
    const step = solveLinear(H, g);
    beta = beta.map((v, j) => v + step[j]!);
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return { beta, mean, sd, ctx, terms, baseline };
}

/** A protocol's logit under a fitted hazard model: the record's logit plus each multiplier's push. */
function oLogit(snapshot: Snapshot, fit: HazardFit, p: SnapshotProtocol, placeboOf: Map<string, number>): { logit: number; parts: Record<string, number> } {
  const q = clip(fit.baseline.of(snapshot, p), 0.02, 0.97);
  const parts: Record<string, number> = { record: round2(Math.log(q / (1 - q))) };
  let logit = Math.log(q / (1 - q));
  fit.terms.forEach((t, j) => {
    const c = fit.beta[j]! * ((oRow(snapshot, p, t, fit.ctx, placeboOf) - fit.mean[j]!) / fit.sd[j]!);
    parts[t] = round2(c);
    logit += c;
  });
  return { logit, parts };
}

const oPred = (snapshot: Snapshot, fit: HazardFit, p: SnapshotProtocol, placeboOf: Map<string, number>): number =>
  1 / (1 + Math.exp(-oLogit(snapshot, fit, p, placeboOf).logit));

/** The area under the ROC curve of a scored, labelled set. */
function aucOf(scores: number[], labels: number[]): number {
  let pos = 0;
  let neg = 0;
  for (const l of labels) l ? pos++ : neg++;
  let wins = 0;
  let ties = 0;
  scores.forEach((s1, i) => {
    if (!labels[i]) return;
    scores.forEach((s2, j) => {
      if (labels[j]) return;
      if (s1 > s2) wins++;
      else if (s1 === s2) ties++;
    });
  });
  return (wins + 0.5 * ties) / Math.max(1, pos * neg);
}

/** Held-out evidence for one odds term set: two folds' Brier + AUC + called-right, and both walk-forward scores. */
function oMetrics(snapshot: Snapshot, pop: SnapshotProtocol[], terms: string[], placeboOf: Map<string, number>): { brierA: number; brierB: number; aucA: number; aucB: number; calledA: number; calledB: number; wfBrier: number; wfAuc: number; wfCalled: number; ssBrier: number; ssAuc: number; ssN: number } {
  const cv = (foldOf: (slug: string) => number): { b: number; a: number; c: number } => {
    let b = 0;
    let n = 0;
    let right = 0;
    const sc: number[] = [];
    const lb: number[] = [];
    for (const part of [0, 1]) {
      const tr = pop.filter((p) => foldOf(p.slug) === part);
      const te = pop.filter((p) => foldOf(p.slug) !== part);
      const m = fitHazard(snapshot, tr, terms, placeboOf);
      for (const p of te) {
        const s = oPred(snapshot, m, p, placeboOf);
        const l = hasToken(p) ? 1 : 0;
        sc.push(s);
        lb.push(l);
        b += (s - l) ** 2;
        n++;
        if ((s >= 0.5) === (l === 1)) right++;
      }
    }
    return { b: b / n, a: aucOf(sc, lb), c: right / n };
  };
  let bW = 0;
  let nW = 0;
  let rW = 0;
  const sW: number[] = [];
  const lW: number[] = [];
  for (const sl of wfSlices(pop)) {
    const m = fitHazard(snapshot, sl.train, terms, placeboOf);
    for (const p of sl.test) {
      const s = oPred(snapshot, m, p, placeboOf);
      const l = hasToken(p) ? 1 : 0;
      sW.push(s);
      lW.push(l);
      bW += (s - l) ** 2;
      nW++;
      if ((s >= 0.5) === (l === 1)) rW++;
    }
  }
  // The single split: the earliest-listed four fifths of the dated population fit, the newest fifth is scored.
  const srt = [...pop].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(srt.length * 0.8);
  const mS = fitHazard(snapshot, srt.slice(0, cut), terms, placeboOf);
  let bS = 0;
  const sS: number[] = [];
  const lS: number[] = [];
  for (const p of srt.slice(cut)) {
    const s = oPred(snapshot, mS, p, placeboOf);
    const l = hasToken(p) ? 1 : 0;
    sS.push(s);
    lS.push(l);
    bS += (s - l) ** 2;
  }
  const A = cv(FOLDS[0]!);
  const B = cv(FOLDS[1]!);
  return { brierA: A.b, brierB: B.b, aucA: A.a, aucB: B.a, calledA: A.c, calledB: B.c, wfBrier: bW / nW, wfAuc: aucOf(sW, lW), wfCalled: rW / nW, ssBrier: bS / Math.max(1, sS.length), ssAuc: aucOf(sS, lS), ssN: sS.length };
}

/**
 * The shipped odds model under the field's other two standard readings, computed once for
 * the final term set (they play no part in selection): two deterministic 5-fold
 * cross-validations by slug hash (mod 5 on hash bits 0 and on bits 8 — the same two hash
 * families as the 2-folds), out-of-fold predictions pooled per scheme; and a sequential
 * 5-block walk-forward over the listing order, each block after the first scored by a fit
 * on every earlier block, predictions pooled. A model's Brier and AUC move by whole points
 * between protocols, so the page prints each protocol's pair together, never the better
 * half of two protocols side by side.
 */
function oExtraMetrics(snapshot: Snapshot, pop: SnapshotProtocol[], terms: string[], placeboOf: Map<string, number>): { cv5BrierA: number; cv5AucA: number; cv5BrierB: number; cv5AucB: number; blkBrier: number; blkAuc: number; blkN: number } {
  const score = (fit: ReturnType<typeof fitHazard>, rows: SnapshotProtocol[], s: number[], l: number[]): void => {
    for (const p of rows) {
      s.push(oPred(snapshot, fit, p, placeboOf));
      l.push(hasToken(p) ? 1 : 0);
    }
  };
  const cv5 = (foldOf: (slug: string) => number): { b: number; a: number } => {
    const s: number[] = [];
    const l: number[] = [];
    for (let part = 0; part < 5; part++) {
      const fit = fitHazard(snapshot, pop.filter((p) => foldOf(p.slug) !== part), terms, placeboOf);
      score(fit, pop.filter((p) => foldOf(p.slug) === part), s, l);
    }
    let b = 0;
    s.forEach((v, i) => { b += (v - l[i]!) ** 2; });
    return { b: b / Math.max(1, s.length), a: aucOf(s, l) };
  };
  const A = cv5(fold5A);
  const B = cv5(fold5B);
  const srt = [...pop].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const sB: number[] = [];
  const lB: number[] = [];
  for (let k = 1; k < 5; k++) {
    const cut = Math.floor((srt.length * k) / 5);
    const end = Math.floor((srt.length * (k + 1)) / 5);
    score(fitHazard(snapshot, srt.slice(0, cut), terms, placeboOf), srt.slice(cut, end), sB, lB);
  }
  let bBlk = 0;
  sB.forEach((v, i) => { bBlk += (v - lB[i]!) ** 2; });
  return { cv5BrierA: A.b, cv5AucA: A.a, cv5BrierB: B.b, cv5AucB: B.a, blkBrier: bBlk / Math.max(1, sB.length), blkAuc: aucOf(sB, lB), blkN: sB.length };
}

/** Run the odds model's forward selection and final fit; returns stats and an odds function. */
export function fitOdds(snapshot: Snapshot): {
  stats: OddsStats;
  oddsOf: (p: SnapshotProtocol) => { odds: number; logit: number; parts: Record<string, number> };
  noCat: {
    kept: string[];
    metrics: ReturnType<typeof oMetrics>;
    oddsOf: (p: SnapshotProtocol) => { odds: number; logit: number; parts: Record<string, number> };
  } | null;
} {
  const pop = oddsPopulation(snapshot);
  const sorted = [...pop].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const placeboOf = new Map(sorted.map((p, i) => [p.slug, sorted[(i + 37) % sorted.length]!.change_7d ?? 0]));
  const base = pop.filter(hasToken).length / Math.max(1, pop.length);
  // The baseline row is the launch-age record alone: no multipliers fitted yet.
  const baseM = oMetrics(snapshot, pop, [], placeboOf);
  const rowOf = (term: string, m: ReturnType<typeof oMetrics>, verdict: string): OddsTermRow => ({
    term,
    label: ODDS_TERM_LABELS[term]!,
    brier_a: round3(m.brierA),
    brier_b: round3(m.brierB),
    auc_a: round3(m.aucA),
    auc_b: round3(m.aucB),
    called_a: round3(m.calledA),
    called_b: round3(m.calledB),
    wf_brier: round3(m.wfBrier),
    wf_auc: round3(m.wfAuc),
    wf_called: round3(m.wfCalled),
    verdict,
  });
  // Forward selection over a candidate list, by the same rule every time: a term is kept
  // only if it improves both folds' AUC and both folds' Brier over the running set.
  const runSelection = (cands: string[]): { kept: string[]; rows: OddsTermRow[]; final: ReturnType<typeof oMetrics> } => {
    const rows: OddsTermRow[] = [rowOf('record', baseM, 'baseline')];
    let cur = baseM;
    const kept: string[] = [];
    for (const cand of cands) {
      const m = oMetrics(snapshot, pop, [...kept, cand], placeboOf);
      const better = m.aucA > cur.aucA && m.aucB > cur.aucB && m.brierA < cur.brierA && m.brierB < cur.brierB;
      rows.push(rowOf(cand, m, cand === 'placebo' ? (better ? 'kept' : 'rejected') : better ? 'kept' : 'not kept'));
      if (better && cand !== 'placebo') {
        kept.push(cand);
        cur = m;
      }
    }
    return { kept, rows, final: oMetrics(snapshot, pop, kept, placeboOf) };
  };
  const sel = runSelection(ODDS_CANDIDATES);
  const rows = sel.rows;
  const kept = sel.kept;
  const final = sel.final;
  const fit = fitHazard(snapshot, pop, kept, placeboOf);
  const extra = oExtraMetrics(snapshot, pop, kept, placeboOf);
  // The same selection with the category-share term struck from the candidate list, and a
  // final fit of what survives: the shipped model's closest variant, kept so the page can
  // show what the term costs and what it buys. Only meaningful while the term is kept.
  let noCat: { kept: string[]; metrics: ReturnType<typeof oMetrics>; oddsOf: (p: SnapshotProtocol) => { odds: number; logit: number; parts: Record<string, number> } } | null = null;
  if (kept.includes('catShare')) {
    const selB = runSelection(ODDS_CANDIDATES.filter((c) => c !== 'catShare'));
    const fitB = fitHazard(snapshot, pop, selB.kept, placeboOf);
    noCat = {
      kept: selB.kept,
      metrics: selB.final,
      oddsOf: (p) => {
        const { logit, parts } = oLogit(snapshot, fitB, p, placeboOf);
        return { odds: clip(1 / (1 + Math.exp(-logit)), 0.01, 0.95), logit: round3(logit), parts };
      },
    };
  }
  // Held-out calibration: each peer predicted by a fit on the other half of fold scheme A,
  // binned into five equal-count bins by the prediction.
  const heldOut: { s: number; l: number }[] = [];
  for (const part of [0, 1]) {
    const m = fitHazard(snapshot, pop.filter((p) => FOLDS[0]!(p.slug) === part), kept, placeboOf);
    for (const p of pop.filter((q) => FOLDS[0]!(q.slug) !== part)) {
      heldOut.push({ s: oPred(snapshot, m, p, placeboOf), l: hasToken(p) ? 1 : 0 });
    }
  }
  heldOut.sort((a, b) => a.s - b.s);
  const calibration: CalibrationBin[] = [];
  for (let b = 0; b < 5; b++) {
    const bin = heldOut.slice(Math.floor((b * heldOut.length) / 5), Math.floor(((b + 1) * heldOut.length) / 5));
    calibration.push({
      pred: round3(bin.reduce((s, x) => s + x.s, 0) / Math.max(1, bin.length)),
      rate: round3(bin.reduce((s, x) => s + x.l, 0) / Math.max(1, bin.length)),
      n: bin.length,
    });
  }
  // Bootstrap standard errors for the kept multipliers (200 seeded resamples of the peers;
  // each refit rebuilds the launch-age record from its own resample).
  let seed = 20261208;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed / 4294967296;
  };
  const bootBetas: number[][] = kept.map(() => []);
  for (let b = 0; b < 200; b++) {
    const tr = Array.from({ length: pop.length }, () => pop[Math.floor(rnd() * pop.length)]!);
    const f = fitHazard(snapshot, tr, kept, placeboOf);
    kept.forEach((_, j) => bootBetas[j]!.push(f.beta[j]!));
  }
  const multipliers: OddsMultiplier[] = kept.map((t, j) => {
    const vals = bootBetas[j]!;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    return {
      term: t,
      label: ODDS_TERM_LABELS[t]!,
      beta: round2(fit.beta[j]!),
      se: round2(Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length)),
    };
  });
  const stats: OddsStats = {
    n: pop.length,
    base_rate: round3(base),
    kept_terms: kept,
    kept_labels: kept.map((t) => ODDS_TERM_LABELS[t]!),
    terms: rows,
    auc_a: round3(final.aucA),
    auc_b: round3(final.aucB),
    brier_a: round3(final.brierA),
    brier_b: round3(final.brierB),
    called_a: round3(final.calledA),
    called_b: round3(final.calledB),
    wf_brier: round3(final.wfBrier),
    wf_auc: round3(final.wfAuc),
    wf_called: round3(final.wfCalled),
    wf_ss_brier: round3(final.ssBrier),
    wf_ss_auc: round3(final.ssAuc),
    wf_ss_n: final.ssN,
    cv5_brier_a: round3(extra.cv5BrierA),
    cv5_auc_a: round3(extra.cv5AucA),
    cv5_brier_b: round3(extra.cv5BrierB),
    cv5_auc_b: round3(extra.cv5AucB),
    blk_brier: round3(extra.blkBrier),
    blk_auc: round3(extra.blkAuc),
    blk_n: extra.blkN,
    calibration,
    age_curve: AGE_BANDS.map((b, i) => ({ label: b.label, rate: round3(fit.baseline.rates[i]!), n: fit.baseline.counts[i]! })),
    undated_rate: round3(fit.baseline.undated),
    multipliers,
  };
  return {
    stats,
    oddsOf: (p) => {
      const { logit, parts } = oLogit(snapshot, fit, p, placeboOf);
      return { odds: clip(1 / (1 + Math.exp(-logit)), 0.01, 0.95), logit: round3(logit), parts };
    },
    noCat,
  };
}

// ---------------------------------------------------------------------------
// FARM — per-row verdicts under stated assumptions, and the plan steps.
// ---------------------------------------------------------------------------

/** The verdict's stated assumptions: one set of numbers for board.json and the page. */
export const ASSUMPTIONS: FarmAssumptions = {
  plan_caps: [1000, 5000, 10000, 25000],
  default_cap: 10000,
  plan_pct_of_tvl: 0.02,
  plan_floor_usd: 250,
  drop_share_pct: 7.5,
  horizons: [4, 12, 26],
  default_weeks: 12,
  tbill_pct: 4.0,
};

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas a first transaction costs on a chain, in words (used in plan prose). */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $15-25 of mainnet gas';
  if (c === 'solana') return 'under $1 of fees';
  if (['arbitrum', 'base', 'optimism', 'zksync era', 'linea', 'scroll', 'mantle', 'blast', 'mode', 'polygon', 'bsc', 'avalanche'].includes(c)) return 'about $1-3 of gas';
  return 'about $3-6 of gas';
}

/** One transaction's gas in dollars on a chain: the verdict's fee input. */
export function chainGasUsd(chain: string): number {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 3.0;
  if (c === 'solana') return 0.25;
  if (['arbitrum', 'base', 'optimism', 'zksync era', 'linea', 'scroll', 'mantle', 'blast', 'mode', 'polygon', 'bsc', 'avalanche', 'gnosis', 'fantom', 'moonbeam', 'celo'].includes(c)) return 0.5;
  return 1.0;
}

/** The cheapest per-transaction gas among the chains a protocol runs on. */
export function cheapestGasUsd(p: SnapshotProtocol): number {
  if (p.chains.length === 0) return 1.0;
  return Math.min(...p.chains.map(chainGasUsd));
}

/**
 * The farm verdict for one row: a deposit sized at 0.02% of the protocol's TVL (floored at
 * $250, capped by the plan cap) earns a pro-rata share of the expected drop (implied value x
 * drop share x deposit/TVL); against it stand the gas for setup, one action a week and exit
 * (6 + weeks transactions at the cheapest chain's rate) and a T-bill carry charged to the
 * priced position — the expected drop itself — not to the deposit and not to the protocol's
 * whole TVL. Hands-on time is 45 minutes plus 10 a week. Sizing by TVL keeps the plan proportional: a
 * fixed ticket would hand a $50M protocol fifty times the TVL share it hands a $2.75B one.
 */
export function farmVerdict(p: SnapshotProtocol, impliedUsd: number, cap: number, dropSharePct: number, weeks: number, tbillPct: number): FarmVerdict {
  const gas = cheapestGasUsd(p);
  const deposit = Math.min(cap, Math.max(ASSUMPTIONS.plan_floor_usd, (ASSUMPTIONS.plan_pct_of_tvl / 100) * p.tvl_usd));
  const drop = p.tvl_usd > 0 ? impliedUsd * (dropSharePct / 100) * (deposit / p.tvl_usd) : 0;
  const tx = 6 + weeks;
  const fees = gas * tx;
  const carry = drop * (tbillPct / 100) * (weeks / 52);
  const net = drop - fees - carry;
  const hours = 0.75 + weeks / 6;
  const nph = net / hours;
  return {
    deposit_usd: Math.round(deposit),
    gas_per_tx_usd: gas,
    tx_count: tx,
    drop_usd: round2(drop),
    fees_usd: round2(fees),
    carry_usd: round2(carry),
    net_usd: round2(net),
    hours: round2(hours),
    net_per_hour: round2(nph),
    tier: nph >= 25 ? 'farm' : net > 0 ? 'marginal' : 'skip',
  };
}

/** The category's core action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const cap = `$${Math.round(capital).toLocaleString('en-US')}`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply ${cap} of USDC to ${name} on ${chain}, then borrow a small amount against it once so both sides of the market see the wallet.`;
  if (c.includes('dex')) return `Provide ${cap} split between USDC and the chain's main asset to ${name}'s busiest pool on ${chain}, and make two small swaps through the same wallet.`;
  if (c.includes('yield') && c.includes('aggregator')) return `Deposit ${cap} of USDC into ${name}'s auto-compounding vault on ${chain} and leave the vault shares untouched.`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Deposit ${cap} of USDC into ${name} on ${chain} and keep the position open through its next rewards epoch.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit ${cap} of USDC into a ${name} vault on ${chain}; curator vaults count depositors, so keep the shares in the same wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit ${cap} of USDC as margin on ${name} and open one small hedged position, half long and half short.`;
  if (c.includes('prediction')) return `Fund ${cap} and take one position in ${name}'s busiest market, then hold it to settlement.`;
  if (c.includes('stable')) return `Mint or deposit ${cap} of the stable asset through ${name} on ${chain} and hold the minted asset.`;
  if (c.includes('rwa')) return `Mint ${cap} of ${name}'s yield asset on ${chain} and hold it; real-world-asset issuers count holders, not traders.`;
  if (c.includes('insurance')) return `Buy ${cap} of cover from ${name} on ${chain} and keep the policy to expiry.`;
  if (c.includes('bridge')) return `Bridge ${cap} of USDC to ${chain} through ${name} and use the bridged funds in one app on the far side.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake ${cap} of the chain's staking asset through ${name} and keep the receipt token in the wallet.`;
  return `Deposit ${cap} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A protocol's farm plan: eight steps derived from its own record and its verdict's numbers. */
export function farmSteps(p: SnapshotProtocol, verdict: FarmVerdict, weeks: number): FarmStep[] {
  const chain = chainOf(p);
  const dep = `$${verdict.deposit_usd.toLocaleString('en-US')}`;
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm with ${p.name}, and keep its seed phrase offline.`,
      cost: 'under $3 to set up, plus the first funding transfer',
      time: '5 minutes',
    },
    {
      text: actionFor(p, verdict.deposit_usd, chain),
      cost: `${dep} of capital and ${gasFor(chain)}`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week — a deposit, a borrow, a swap or a vote — so the wallet reads as a returning user, not a one-off.`,
      cost: `$${verdict.fees_usd.toFixed(2)} of gas in total over the plan, at the cheapest chain's rate`,
      time: '10 minutes a week',
    },
    {
      text: `Halfway through the plan, re-read ${p.name}'s own points or rewards page and confirm the wallet still qualifies; if a withdrawal, a price move or an expired epoch shrank the position below the programme's minimum, top it back up once.`,
      cost: 'one top-up transaction at the cheapest chain\'s rate, only if the position slipped',
      time: '10 minutes, once, at the halfway mark',
    },
    {
      text: `Hold the position for the full ${weeks} weeks so the activity is counted in more than one snapshot.`,
      cost: `the ${dep} stays in the position; the T-bill carry charged to the priced position (the expected drop) over the hold is $${verdict.carry_usd.toFixed(2)}`,
      time: `${weeks} weeks`,
    },
    {
      text: `The plan's arithmetic: an expected drop of $${verdict.drop_usd.toFixed(2)} against $${verdict.fees_usd.toFixed(2)} of fees and $${verdict.carry_usd.toFixed(2)} of carry leaves $${verdict.net_usd.toFixed(2)} — $${verdict.net_per_hour.toFixed(2)} per hands-on hour, so this row reads ${verdict.tier === 'farm' ? 'worth farming' : verdict.tier === 'marginal' ? 'marginal' : 'not worth it'} under the stated assumptions.`,
      cost: 'nothing to read the numbers',
      time: '2 minutes',
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link it publishes; never pay a third party to claim for you.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position next season or unwind it cleanly.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
  return steps;
}

// ---------------------------------------------------------------------------
// BOARD + ACCOUNTING
// ---------------------------------------------------------------------------

/** The protocols the board ranks, strongest implied value (fitted x odds) first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const { predictLog10, bandOffset } = fitValuation(snapshot);
  const { oddsOf } = fitOdds(snapshot);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const p of snapshot.protocols) if (isRankable(p)) chosen.set(p.slug, p);
  // The watchlist is the floor: every slug, even one the exclusions would set aside.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const predicted = predictLog10(p);
    const fitted = Math.max(1, Math.round(Math.pow(10, predicted)));
    const o = oddsOf(p);
    const implied = Math.max(1, Math.round(fitted * o.odds));
    const band = (f: number): number => Math.max(1, Math.round(fitted * Math.pow(10, bandOffset(p, f)) * o.odds));
    return {
      p,
      age,
      predicted,
      fitted,
      o,
      implied,
      p25: band(0.25),
      p75: band(0.75),
      p10: band(0.1),
      p90: band(0.9),
    };
  });
  scored.sort((a, b) => b.implied - a.implied || b.fitted - a.fitted || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    // The rank range if this row's own value sat at its band edges, the rest of the board held still.
    const rankBest = 1 + scored.filter((t) => t.implied > s.p75).length;
    const rankWorst = 1 + scored.filter((t) => t.implied > s.p25).length;
    const verdict = farmVerdict(s.p, s.implied, ASSUMPTIONS.default_cap, ASSUMPTIONS.drop_share_pct, ASSUMPTIONS.default_weeks, ASSUMPTIONS.tbill_pct);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      watchlist: watch.has(s.p.slug),
      off_list: offListGap(snapshot, s.p),
      fitted_value_usd: s.fitted,
      launch_odds: round4(s.o.odds),
      implied_value_usd: s.implied,
      implied_p25_usd: s.p25,
      implied_p75_usd: s.p75,
      implied_p10_usd: s.p10,
      implied_p90_usd: s.p90,
      rank_best: rankBest,
      rank_worst: rankWorst,
      model: {
        predicted_log10_mcap: round4(s.predicted),
        odds_logit: s.o.logit,
        odds_parts: s.o.parts,
      },
      farm: verdict,
      farm_steps: farmSteps(s.p, verdict, ASSUMPTIONS.default_weeks).map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl_ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round2(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** Category context for a board row: how many token-bearing peers share its category, and their median multiple. */
function categoryContext(snapshot: Snapshot): Map<string, { peers: number; medianRatio: number | null }> {
  const ratios = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const k = p.category ?? 'Other';
    const list = ratios.get(k) ?? [];
    list.push(p.mcap_usd / p.tvl_usd);
    ratios.set(k, list);
  }
  const out = new Map<string, { peers: number; medianRatio: number | null }>();
  for (const [k, list] of ratios) {
    const sorted = [...list].sort((a, b) => a - b);
    out.set(k, { peers: list.length, medianRatio: round2(sorted[Math.floor(sorted.length / 2)]!) });
  }
  return out;
}

/** Why a set-aside protocol is never ranked, in one cover-ready phrase. */
function asidePhrase(p: SnapshotProtocol): string {
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'bridge — priced by the assets it moves';
  if (p.category === 'CEX') return 'exchange — priced on its own market';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'liquid staking — a product of a staked asset';
  const r = asideReason(p);
  if (r === 'versioned_name') return 'a versioned product of another protocol';
  if (r === 'wrapped_word') return 'a wrapped or staked product of another protocol';
  if (r === 'exchange_prefix') return 'an exchange product';
  return 'a product of another protocol';
}

/** Which accounting bucket a set-aside protocol falls in. */
function asideBucket(p: SnapshotProtocol): 'bridge' | 'exchange' | 'liquid_staking' | 'versioned_wrapped' {
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'bridge';
  if (p.category === 'CEX') return 'exchange';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'liquid_staking';
  return 'versioned_wrapped';
}

/** The universe accounting: every protocol in the snapshot counted exactly once. */
export function accounting(snapshot: Snapshot, board: BoardRow[]): Accounting {
  const peers = valuePeers(snapshot);
  const peerSet = new Set(peers.map((p) => p.slug));
  const a: Accounting = {
    universe: snapshot.protocols.length,
    ranked: board.length,
    ranked_watchlist: board.filter((r) => r.watchlist).length,
    ranked_offlist: board.filter((r) => r.off_list).length,
    ranked_early: board.filter((r) => !r.watchlist && !r.off_list).length,
    tokened: 0,
    tokened_priced_comp: peers.length,
    tokened_not_comp: 0,
    set_aside: 0,
    aside_bridge: 0,
    aside_exchange: 0,
    aside_liquid_staking: 0,
    aside_versioned_wrapped: 0,
    watchlist: snapshot.watchlist.length,
    value_peers: peers.length,
  };
  for (const p of snapshot.protocols) {
    if (hasToken(p)) {
      a.tokened += 1;
      if (!peerSet.has(p.slug)) a.tokened_not_comp += 1;
      continue;
    }
    if (asideReason(p) !== null) {
      a.set_aside += 1;
      const b = asideBucket(p);
      if (b === 'bridge') a.aside_bridge += 1;
      else if (b === 'exchange') a.aside_exchange += 1;
      else if (b === 'liquid_staking') a.aside_liquid_staking += 1;
      else a.aside_versioned_wrapped += 1;
    }
  }
  return a;
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, p: SnapshotProtocol, context: Map<string, { peers: number; medianRatio: number | null }>): RadarRow {
  const ctx = context.get(row.category ?? 'Other');
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    off_list: row.off_list,
    fitted_value_usd: row.fitted_value_usd,
    launch_odds: row.launch_odds,
    implied_value_usd: row.implied_value_usd,
    implied_p25_usd: row.implied_p25_usd,
    implied_p75_usd: row.implied_p75_usd,
    implied_p10_usd: row.implied_p10_usd,
    implied_p90_usd: row.implied_p90_usd,
    rank_best: row.rank_best,
    rank_worst: row.rank_worst,
    odds_parts: row.model.odds_parts,
    category_peers: ctx?.peers ?? 0,
    category_median_ratio: ctx?.medianRatio ?? null,
    gas_per_tx_usd: row.farm.gas_per_tx_usd,
    plan_action: actionFor(p, row.farm.deposit_usd, chainOf(p)),
    steps: row.farm_steps,
    verdict: row.farm,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const { stats: value, predictLog10, looPeers } = fitValuation(snapshot);
  const oddsFit = fitOdds(snapshot);
  const odds = oddsFit.stats;
  const acct = accounting(snapshot, board);
  const index = bySlug(snapshot.protocols);
  // The no-category-share variant's board: the same fitted values, its own odds, ranked
  // by implied value — the top of the board the shipped model did not choose.
  let noCatShare: NoCatShare | null = null;
  if (oddsFit.noCat) {
    const bTop = board
      .map((r) => {
        const p = index.get(r.slug)!;
        const o = oddsFit.noCat!.oddsOf(p).odds;
        return { name: r.name, odds: round3(o), implied_usd: Math.round(o * Math.pow(10, predictLog10(p))) };
      })
      .sort((a, b) => b.implied_usd - a.implied_usd)
      .slice(0, 10);
    const mb = oddsFit.noCat.metrics;
    noCatShare = {
      kept_terms: oddsFit.noCat.kept,
      auc_a: round3(mb.aucA),
      auc_b: round3(mb.aucB),
      brier_a: round3(mb.brierA),
      brier_b: round3(mb.brierB),
      wf_brier: round3(mb.wfBrier),
      wf_auc: round3(mb.wfAuc),
      wf_ss_brier: round3(mb.ssBrier),
      wf_ss_auc: round3(mb.ssAuc),
      top: bTop,
    };
  }
  // The category term's hardest pull: the board row whose category push is most negative.
  let catAnatomy: CatAnatomy | null = null;
  const dragged = board
    .filter((r) => r.model.odds_parts.catShare !== undefined)
    .sort((a, b) => a.model.odds_parts.catShare! - b.model.odds_parts.catShare!)[0];
  if (dragged) {
    const proto = index.get(dragged.slug)!;
    const cell = oddsPopulation(snapshot).filter((p) => p.category === proto.category);
    const restLogit = dragged.model.odds_logit - dragged.model.odds_parts.catShare!;
    catAnatomy = {
      row_name: dragged.name,
      row_rank: dragged.rank,
      category: proto.category,
      peers: cell.length,
      tokened: cell.filter(hasToken).length,
      odds_with: round3(clip(1 / (1 + Math.exp(-dragged.model.odds_logit)), 0.01, 0.95)),
      odds_without: round3(clip(1 / (1 + Math.exp(-restLogit)), 0.01, 0.95)),
    };
  }
  const context = categoryContext(snapshot);
  const asides = snapshot.protocols
    .filter((p) => isPreToken(p) && asideReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd);
  const neverRanked: NamedAside[] = asides.slice(0, 6).map((p) => ({ name: p.name, tvl_usd: p.tvl_usd, reason: asidePhrase(p) }));
  const offList: NamedAside[] = board
    .filter((r) => r.off_list)
    .map((r) => ({ name: r.name, tvl_usd: r.tvl_usd, reason: 'clears the value floor, left off the watchlist' }));
  const peerSet = new Set(valuePeers(snapshot).map((p) => p.slug));
  const ledger: [string, string, string, number][] = snapshot.protocols.map((p) => {
    let bucket: string;
    if (hasToken(p)) bucket = peerSet.has(p.slug) ? 'comp' : 'token';
    else if (asideReason(p) !== null) bucket = asideBucket(p);
    else if (snapshot.watchlist.includes(p.slug)) bucket = 'watch';
    else if (offListGap(snapshot, p)) bucket = 'off';
    else bucket = 'early';
    return [p.slug, p.name, bucket, Math.round(p.tvl_usd)];
  });
  const checksum = fnv(board.map((r) => `${r.slug}:${r.rank}:${r.implied_value_usd}`).join(';')).toString(16).padStart(8, '0');
  const tiers = { farm: 0, marginal: 0, skip: 0 };
  for (const r of board) {
    if (r.farm.tier === 'farm') tiers.farm++;
    else if (r.farm.tier === 'marginal') tiers.marginal++;
    else tiers.skip++;
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    accounting: acct,
    never_ranked: neverRanked,
    off_list: offList,
    value,
    odds,
    no_catshare: noCatShare,
    cat_anatomy: catAnatomy,
    peers_xy: valuePeers(snapshot).map((p) => [round2(Math.log10(p.tvl_usd)), round2(Math.log10(p.mcap_usd!))]),
    peers_list: valuePeers(snapshot).map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: Math.round(p.tvl_usd), mcap_usd: Math.round(p.mcap_usd!), loo_usd: Math.round(looPeers.get(p.slug)!) })),
    assumptions: ASSUMPTIONS,
    farm_tiers: tiers,
    checksum,
    rows: board.map((r) => radarRow(r, index.get(r.slug)!, context)),
    live: liveRows(snapshot),
    ledger,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!(r.launch_odds > 0 && r.launch_odds <= 1)) return `${r.slug} has launch odds ${r.launch_odds}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
