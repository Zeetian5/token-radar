// The token radar's model (radar-2): one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every protocol in the snapshot that records no token and is not a wrapped, staked,
// bridged or exchange product of another one — the watchlist is the floor of that universe, never its
// ceiling — plus every watchlist slug unconditionally. Two quantities are modelled from the snapshot's
// own figures, and nothing else:
//
//   implied value   a log-log regression fitted on the snapshot's token-bearing protocols:
//                   log10(mcap) = a + b x log10(tvl), ordinary least squares over the peers that
//                   record a market cap (centralised exchanges set aside: their token values are not
//                   set by protocol TVL). A pre-token protocol's implied value is the fitted line at
//                   its TVL — the median launch valuation of a peer of its size — with the residual
//                   spread kept as a range. Richer fits (category effects, chain count, growth, age)
//                   were fitted and rejected: on a deterministic five-fold split they predicted
//                   held-out market caps worse than TVL alone, so the model keeps the one signal
//                   that survives held out, and says so.
//
//   launch odds     an empirical propensity from the snapshot's cross-section: how often protocols
//                   of the same age band already record a token, adjusted by how token-prone the
//                   protocol's category and size band are relative to the whole index. Every share
//                   is shrunk toward the index-wide share so small cells cannot shout.
//
// The ranking is by implied value (the gate's order); odds and expected value (implied x odds) ride
// along as columns. No protocol name is ever special-cased: one function scores every row, and the
// whole computation is deterministic — the same snapshot always writes the same board, byte for byte.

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
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The fitted valuation line and its honest held-out score, computed from the snapshot at run time. */
export interface FitStats {
  n_peers: number;
  intercept: number;
  slope: number;
  r2_insample: number;
  sigma_log10: number;
  cv_folds: number;
  cv_r2_mean: number;
  cv_median_ape: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_lo_usd: number;
  implied_hi_usd: number;
  launch_odds: number;
  expected_value_usd: number;
  model: {
    log10_tvl: number;
    predicted_log10_mcap: number;
    odds_base: number;
    odds_category_adj: number;
    odds_size_adj: number;
    age_band: string;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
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
  implied_value_usd: number;
  implied_lo_usd: number;
  implied_hi_usd: number;
  launch_odds: number;
  expected_value_usd: number;
  odds_base: number;
  odds_category_adj: number;
  odds_size_adj: number;
  age_band: string;
  category_peers: number;
  category_median_ratio: number | null;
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

/** Everything the dashboard needs: the board, the live set, the fit and the universe it came from. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  universe_size: number;
  pretoken_size: number;
  fit: FitStats;
  rows: RadarRow[];
  live: LiveRow[];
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


/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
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

/**
 * Whether the board may rank a protocol as a launch candidate of its own: it records no token and is
 * not a versioned pool, a wrapped or staked product, a bridge or an exchange. The watchlist applies
 * the same exclusions; the board additionally force-includes every watchlist slug regardless.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPER_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  const words = p.name.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.some((w) => WRAPPER_WORDS.has(w))) return false;
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** FNV-1a over the slug: the deterministic fold a protocol's peer record falls in. */
function foldOf(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h = Math.imul(h ^ slug.charCodeAt(i), 16777619) >>> 0;
  }
  return h % 5;
}

/** Ordinary least squares for one regressor: log10(mcap) on log10(tvl). */
function ols(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return { a: my - b * mx, b };
}

/** The valuation fit over the snapshot's token-bearing peers, with its five-fold held-out score. */
export function fitValuation(snapshot: Snapshot): { fit: FitStats; predict: (tvl: number) => number } {
  const peers = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX');
  const xs = peers.map((p) => Math.log10(p.tvl_usd));
  const ys = peers.map((p) => Math.log10(p.mcap_usd!));
  const { a, b } = ols(xs, ys);
  const meanY = ys.reduce((s, v) => s + v, 0) / ys.length;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < ys.length; i++) {
    ssRes += (ys[i]! - (a + b * xs[i]!)) ** 2;
    ssTot += (ys[i]! - meanY) ** 2;
  }
  const sigma = Math.sqrt(ssRes / Math.max(1, ys.length - 2));
  // Five deterministic folds: refit without the fold, score the fold, pool the errors.
  const foldR2: number[] = [];
  const apes: number[] = [];
  for (let f = 0; f < 5; f++) {
    const trainX: number[] = [];
    const trainY: number[] = [];
    const testIdx: number[] = [];
    peers.forEach((p, i) => {
      if (foldOf(p.slug) === f) testIdx.push(i);
      else {
        trainX.push(xs[i]!);
        trainY.push(ys[i]!);
      }
    });
    if (testIdx.length === 0 || trainX.length < 3) continue;
    const m = ols(trainX, trainY);
    const tMean = testIdx.reduce((s, i) => s + ys[i]!, 0) / testIdx.length;
    let r = 0;
    let t = 0;
    for (const i of testIdx) {
      const pred = m.a + m.b * xs[i]!;
      r += (ys[i]! - pred) ** 2;
      t += (ys[i]! - tMean) ** 2;
      apes.push(Math.abs(10 ** pred - 10 ** ys[i]!) / 10 ** ys[i]!);
    }
    if (t > 0) foldR2.push(1 - r / t);
  }
  apes.sort((x, y) => x - y);
  const fit: FitStats = {
    n_peers: peers.length,
    intercept: a,
    slope: b,
    r2_insample: round3(ssTot === 0 ? 0 : 1 - ssRes / ssTot),
    sigma_log10: round3(sigma),
    cv_folds: foldR2.length,
    cv_r2_mean: round3(foldR2.reduce((s, v) => s + v, 0) / Math.max(1, foldR2.length)),
    cv_median_ape: round3(apes.length === 0 ? 0 : apes[Math.floor(apes.length / 2)]!),
  };
  return { fit, predict: (tvl: number) => a + b * Math.log10(Math.max(1, tvl)) };
}

/** The age band a protocol's tokenless age falls in, for the odds cross-section. */
export function ageBand(age: number | null): string {
  if (age === null) return 'unlisted age';
  if (age < 365) return 'under 1y tokenless';
  if (age < 730) return '1-2y tokenless';
  if (age < 1460) return '2-4y tokenless';
  return 'over 4y tokenless';
}

/** The size band a protocol's TVL falls in, for the odds cross-section. */
function tvlBand(tvl: number): string {
  if (tvl < 10_000_000) return 'under $10M';
  if (tvl < 50_000_000) return '$10-50M';
  if (tvl < 200_000_000) return '$50-200M';
  if (tvl < 1_000_000_000) return '$200M-1B';
  return 'over $1B';
}

/** A share shrunk toward the index-wide share: small cells borrow the whole index's evidence. */
function shrunkShare(withToken: number, total: number, globalShare: number, strength = 10): number {
  if (total === 0) return globalShare;
  return (withToken + strength * globalShare) / (total + strength);
}

/** The launch-odds machinery: cross-section shares by age band, category and size band. */
export function buildOdds(snapshot: Snapshot): (p: SnapshotProtocol, age: number | null) => { odds: number; base: number; catAdj: number; tvlAdj: number; band: string } {
  const all = snapshot.protocols;
  const globalShare = all.filter(hasToken).length / Math.max(1, all.length);
  const tally = (key: (p: SnapshotProtocol) => string) => {
    const m = new Map<string, { tok: number; n: number }>();
    for (const p of all) {
      const k = key(p);
      const cell = m.get(k) ?? { tok: 0, n: 0 };
      cell.n += 1;
      if (hasToken(p)) cell.tok += 1;
      m.set(k, cell);
    }
    return m;
  };
  const byAge = tally((p) => ageBand(ageDays(snapshot.as_of, p.listed_at)));
  const byCat = tally((p) => p.category ?? 'Other');
  const byTvl = tally((p) => tvlBand(p.tvl_usd));
  const shareOf = (m: Map<string, { tok: number; n: number }>, k: string): number => {
    const cell = m.get(k);
    return cell === undefined ? globalShare : shrunkShare(cell.tok, cell.n, globalShare);
  };
  const clampAdj = (v: number): number => Math.min(1.8, Math.max(0.5, v));
  return (p, age) => {
    const band = ageBand(age);
    const base = shareOf(byAge, band);
    const catAdj = clampAdj(shareOf(byCat, p.category ?? 'Other') / globalShare);
    const tvlAdj = clampAdj(shareOf(byTvl, tvlBand(p.tvl_usd)) / globalShare);
    const odds = round2(Math.min(0.9, Math.max(0.02, base * catAdj * tvlAdj)));
    return { odds, base: round3(base), catAdj: round3(catAdj), tvlAdj: round3(tvlAdj), band };
  };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** The gas a first transaction costs on the protocol's first chain: layer-2s and Solana are cheap, mainnet is not. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $15-25 of mainnet gas';
  if (c === 'solana') return 'under $1 of fees';
  if (['arbitrum', 'base', 'optimism', 'zksync era', 'linea', 'scroll', 'mantle', 'blast', 'mode', 'polygon', 'bsc', 'avalanche'].includes(c)) return 'about $1-3 of gas';
  return 'about $3-6 of gas';
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow a small amount against it once so both sides of the market see the wallet.`;
  if (c.includes('dex')) return `Provide $${capital} split between USDC and the chain's main asset to ${name}'s busiest pool on ${chain}, and make two small swaps through the same wallet.`;
  if (c.includes('yield') && c.includes('aggregator')) return `Deposit $${capital} of USDC into ${name}'s auto-compounding vault on ${chain} and leave the vault shares untouched.`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open through its next rewards epoch.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain}; curator vaults count depositors, so keep the shares in the same wallet.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, half long and half short.`;
  if (c.includes('prediction')) return `Fund $${capital} and take one position in ${name}'s busiest market, then hold it to settlement.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold the minted asset.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} and hold it; real-world-asset issuers count holders, not traders.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy to expiry.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in one app on the far side.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the wallet.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: seven steps derived from its own record — category, chains, TVL, age and
 * seven-day momentum — never from a hand-written list of names. The dashboard regenerates the same
 * plan from the same figures, so the page and board.json cannot drift apart.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm with ${p.name}, and keep its seed phrase offline.`,
      cost: 'under $3 to set up, plus the first funding transfer',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
  ];
  if (p.chains.length >= 3) {
    steps.push({
      text: `Repeat a smaller position on ${p.chains[1]}, ${p.name}'s second chain: multi-chain protocols usually count each chain's users separately.`,
      cost: `about $${Math.round(capital / 2)} more capital and ${gasFor(p.chains[1]!)}`,
      time: '10 minutes',
    });
  } else if (p.change_7d !== null && p.change_7d <= -15) {
    steps.push({
      text: `${p.name}'s TVL fell ${Math.abs(Math.round(p.change_7d))}% in seven days: start at half size and add only if TVL stabilises for two weeks.`,
      cost: `about $${Math.round(capital / 2)} to start`,
      time: '5 minutes to check each week',
    });
  } else if (p.change_7d !== null && p.change_7d >= 20) {
    steps.push({
      text: `${p.name}'s TVL grew ${Math.round(p.change_7d)}% in seven days: growth this fast usually means a points or rewards program is live, so keep the weekly cadence while it lasts.`,
      cost: 'the weekly gas below',
      time: '10 minutes a week',
    });
  } else {
    steps.push({
      text: `Register the wallet in ${p.name}'s own app and complete its profile or first-run checklist if it has one; early-user lists are usually drawn from registered wallets.`,
      cost: 'nothing but the visit',
      time: '5 minutes',
    });
  }
  steps.push(
    {
      text: `Make one qualifying action each week — a deposit, a borrow, a swap or a vote — so the wallet reads as a returning user, not a one-off.`,
      cost: 'about $2 of gas a week on most chains',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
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
  );
  return steps;
}

/** The protocols the board ranks, strongest implied value first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const { fit, predict } = fitValuation(snapshot);
  const oddsOf = buildOdds(snapshot);
  const spread = 10 ** fit.sigma_log10;
  const chosen = new Map<string, SnapshotProtocol>();
  for (const p of snapshot.protocols) if (isRankable(p)) chosen.set(p.slug, p);
  // The watchlist is the floor: every slug, even one the exclusions would set aside.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const predicted = predict(p.tvl_usd);
    const implied = Math.max(1, Math.round(10 ** predicted));
    const o = oddsOf(p, age);
    return { p, age, predicted, implied, o };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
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
    implied_value_usd: s.implied,
    implied_lo_usd: Math.max(1, Math.round(s.implied / spread)),
    implied_hi_usd: Math.round(s.implied * spread),
    launch_odds: s.o.odds,
    expected_value_usd: Math.round(s.implied * s.o.odds),
    model: {
      log10_tvl: round4(Math.log10(Math.max(1, s.p.tvl_usd))),
      predicted_log10_mcap: round4(s.predicted),
      odds_base: s.o.base,
      odds_category_adj: s.o.catAdj,
      odds_size_adj: s.o.tvlAdj,
      age_band: s.o.band,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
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

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, context: Map<string, { peers: number; medianRatio: number | null }>): RadarRow {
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
    implied_value_usd: row.implied_value_usd,
    implied_lo_usd: row.implied_lo_usd,
    implied_hi_usd: row.implied_hi_usd,
    launch_odds: row.launch_odds,
    expected_value_usd: row.expected_value_usd,
    odds_base: row.model.odds_base,
    odds_category_adj: row.model.odds_category_adj,
    odds_size_adj: row.model.odds_size_adj,
    age_band: row.model.age_band,
    category_peers: ctx?.peers ?? 0,
    category_median_ratio: ctx?.medianRatio ?? null,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const { fit } = fitValuation(snapshot);
  const context = categoryContext(snapshot);
  const pretoken = snapshot.protocols.filter(isPreToken).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => r.tvl_usd < snapshot.floor_usd).length,
    live_size: live.length,
    universe_size: board.length,
    pretoken_size: pretoken,
    fit,
    rows: board.map((r) => radarRow(r, context)),
    live,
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
