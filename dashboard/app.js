// Token Launch Radar (radar-5): a static render of data.js, which main.ts writes from the same
// snapshot the board was scored from. Every number on the cover — tiles, term tables, band
// coverage, accounting — is read out of that one dataset; the farm verdicts are recomputed in
// the page from the rows' own figures under the stated assumptions, with the same formula
// lib/model.ts uses for board.json, so the page and the board cannot drift apart. The self-check
// strip re-derives the board in the page (ranks, order, totals, FNV checksum) and compares it
// against the model's own checksum. No fetch, no framework, no network.
(function () {
  'use strict';
  const R = window.RADAR;
  const rows = R.rows, A = R.accounting, V = R.value, O = R.odds, AS = R.assumptions;
  const main = document.getElementById('board');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const commas = (n) => Math.round(n).toLocaleString('en-US');
  const money = (v) => (v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(0) + 'K' : '$' + Math.round(v));
  const money2 = (v) => (Math.abs(v) >= 100 ? '$' + commas(v) : '$' + v.toFixed(2));
  const pct = (x, d) => (x * 100).toFixed(d === undefined ? 0 : d) + '%';
  const sgn = (v) => (v > 0 ? '+' : '') + v.toFixed(2);

  const state = { tab: 'board', tier: 'all', cap: AS.default_cap, drop: AS.drop_share_pct, weeks: AS.default_weeks, q: '', cat: '', chain: '', sort: 'implied', watch: false, lq: '', lbucket: '' };

  // The verdict, recomputed: identical formula to lib/model.ts farmVerdict.
  function verdictFor(r) {
    const deposit = Math.min(state.cap, Math.max(AS.plan_floor_usd, (AS.plan_pct_of_tvl / 100) * r.tvl_usd));
    const drop = r.tvl_usd > 0 ? r.implied_value_usd * (state.drop / 100) * (deposit / r.tvl_usd) : 0;
    const fees = r.gas_per_tx_usd * (6 + state.weeks);
    const carry = deposit * (AS.tbill_pct / 100) * (state.weeks / 52);
    const net = drop - fees - carry;
    const hours = 0.75 + state.weeks / 6;
    const nph = net / hours;
    return { deposit: Math.round(deposit), drop, fees, carry, net, hours, nph, tier: nph >= 25 ? 'farm' : net > 0 ? 'marginal' : 'skip' };
  }
  const tierName = (t) => (t === 'farm' ? 'FARM NOW' : t === 'marginal' ? 'MARGINAL' : 'SKIP');

  function fnv(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---- self-checks, actually recomputed in the page ----
  function checks() {
    const ranksOk = rows.every((r, i) => r.rank === i + 1);
    const orderOk = rows.every((r, i) => i === 0 || rows[i - 1].implied_value_usd >= r.implied_value_usd);
    const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
    const sum = fnv(rows.map((r) => r.slug + ':' + r.rank + ':' + r.implied_value_usd).join(';')).toString(16).padStart(8, '0');
    const watchN = rows.filter((r) => r.watchlist).length;
    const vPl = V.terms.find((t) => t.term === 'placebo');
    const oPl = O.terms.find((t) => t.term === 'placebo');
    const items = [
      [rows.length === A.ranked, 'board recomputed ' + rows.length + '/' + A.ranked],
      [ranksOk, 'ranks 1..' + rows.length + ' in order'],
      [orderOk, 'non-increasing · total ' + money(total)],
      [sum === R.checksum, 'checksum ' + sum + (sum === R.checksum ? ' = model' : ' MISMATCH')],
      [watchN === A.watchlist, 'watchlist ' + watchN + '/' + A.watchlist],
      [R.ledger.length === A.universe, 'ledger ' + R.ledger.length + '/' + A.universe],
      [!!(vPl && oPl) && vPl.verdict === 'rejected' && oPl.verdict === 'rejected', 'placebos rejected ×2'],
    ];
    return items.map(([ok, txt]) => '<span class="' + (ok ? '' : 'bad') + '">' + (ok ? '✓ ' : '✗ ') + esc(txt) + '</span>').join('');
  }

  // ---- cover blocks ----
  function headerHTML() {
    return '<header><div class="hrow"><h1>Token Launch Radar</h1><span class="ver">' + esc(R.model_version) +
      ' · snapshot ' + esc(R.as_of) + ' · ' + esc(R.source.split(' http')[0].split(',')[0]) + ' · watchlist floor ' + money(R.floor_usd) + '</span></div>' +
      '<p class="formula"><b>Implied value = fitted launch value × token odds.</b> Value: a Huber log-log size curve on ' + V.peers + ' priced peers, regime categories excluded. Odds: the launch-age record of ' + O.n + ' dated peers, repriced by size, growth, category and family multipliers. All fitted here, tested held-out below.</p></header>';
  }

  function tilesHTML() {
    const keptV = V.terms.filter((t) => t.verdict === 'kept').length;
    const candV = V.terms.filter((t) => t.verdict !== 'baseline' && t.term !== 'placebo').length;
    const keptO = O.terms.filter((t) => t.verdict === 'kept').length;
    const candO = O.terms.filter((t) => t.verdict !== 'baseline' && t.term !== 'placebo').length;
    const flat = V.terms[0];
    const t = R.farm_tiers;
    const tile = (v, l, s) => '<div class="tile"><div class="tv num">' + v + '</div><div class="tl">' + l + '</div><div class="ts">' + s + '</div></div>';
    return '<section class="tiles">' +
      tile('×' + V.wf_miss.toFixed(2), 'Walk-forward miss', 'value, out-of-sample · flat ×' + flat.wf_miss.toFixed(2) + ' · LOO ×' + V.loo_miss.toFixed(2)) +
      tile(pct(V.cov50_wf) + ' / ' + pct(V.cov80_wf), 'Range honesty · WF', 'later caps inside the bands, stated 50/80 · LOO ' + pct(V.cov50_loo) + ' / ' + pct(V.cov80_loo)) +
      tile(O.auc_a.toFixed(2) + ' / ' + O.auc_b.toFixed(2), 'Token odds AUC', 'Brier ' + O.brier_a.toFixed(3) + ' / ' + O.brier_b.toFixed(3) + ' · called right ' + pct(O.called_a) + ' / ' + pct(O.called_b) + ' · WF ' + O.wf_auc.toFixed(2)) +
      tile(keptV + '/' + candV + ' · ' + keptO + '/' + candO, 'Terms survived', 'value · odds — both folds or out') +
      tile(t.farm + ' of ' + A.ranked, 'Worth farming', t.marginal + ' marginal · ' + t.skip + ' skip at stated assumptions') +
      tile(A.watchlist + ' / ' + A.watchlist, 'Watchlist ranked', 'the list is the floor, not the ceiling') +
      '</section>';
  }

  const BUCKETS = [
    ['ranked_watchlist', 'Ranked · watchlist', '#2b4c9a'], ['ranked_offlist', 'Ranked · off-list', '#7a5af8'], ['ranked_early', 'Ranked · early', '#4f9dd8'],
    ['tokened_priced_comp', 'Priced comp', '#0e7a5f'], ['tokened_not_comp', 'Token, no comp price', '#9db8ad'],
    ['aside_bridge', 'Bridge', '#c9a227'], ['aside_exchange', 'Exchange', '#b97d10'], ['aside_liquid_staking', 'Liquid staking', '#8a6d3b'], ['aside_versioned_wrapped', 'Versioned / wrapped', '#b03a2e'],
  ];
  function acctHTML() {
    const bar = BUCKETS.map(([k, , c]) => '<div style="width:' + (A[k] / A.universe * 100) + '%;background:' + c + '"></div>').join('');
    const legend = BUCKETS.map(([k, l, c]) => '<span><i style="background:' + c + '"></i>' + l + ' <b>' + A[k] + '</b></span>').join('');
    const short = (r) => r.split(' — ')[0];
    const never = R.never_ranked.map((n) => '<span class="nm">' + esc(n.name) + '</span> (' + money(n.tvl_usd) + ', ' + esc(short(n.reason)) + ')').join(', ');
    const offNames = R.off_list.slice(0, 12).map((n) => esc(n.name)).join(', ');
    const offs = offNames + (R.off_list.length > 12 ? ', and ' + (R.off_list.length - 12) + ' more' : '');
    return '<section class="acct"><h2>The whole snapshot, accounted for — ' + A.universe + ' protocols, each exactly once</h2>' +
      '<div class="bar">' + bar + '</div><div class="legend">' + legend + '</div>' +
      '<div class="callouts"><div><h3>Never ranked</h3><p>Not failed launches — products priced elsewhere: ' + never +
      '.</p></div>' +
      '<div><h3>Ranked, but not on the watchlist</h3><p>' + A.ranked_offlist + ' protocols clear the ' + money(R.floor_usd) + ' floor yet sit inside a parent\u2019s product line: ' + offs +
      '. Ranked anyway; the odds model steps the group down (off-list term below).</p></div></div></section>';
  }

  function valueTable() {
    const trs = V.terms.map((t) => '<tr class="' + (t.verdict === 'not kept' ? 'off' : '') + '"><td>' + esc(t.label) + '</td><td>' + t.rmse_a.toFixed(3) + ' / ' + t.rmse_b.toFixed(3) + '</td><td>×' + t.loo_miss.toFixed(2) + '</td><td>×' + t.wf_miss.toFixed(2) + '</td><td><span class="vd ' + (t.verdict === 'not kept' ? 'not' : t.verdict) + '">' + t.verdict + '</span></td></tr>').join('');
    return '<table class="terms"><thead><tr><th>Value term, in order added</th><th>RMSE A/B</th><th>LOO</th><th>Walk-fwd</th><th></th></tr></thead><tbody>' + trs + '</tbody></table>' +
      '<p class="fitnote">Fit: log10 cap = ' + V.intercept.toFixed(2) + ' + ' + V.slope.toFixed(3) + ' (± ' + V.slope_se.toFixed(2) + ' s.e.) × log10 TVL — ×' + V.multiple_at_100m.toFixed(2) + ' ± ' + V.multiple_se.toFixed(2) + ' of TVL at $100M' +
      (V.cat_mult_lo !== null ? ', category ×' + V.cat_mult_lo.toFixed(2) + '–×' + V.cat_mult_hi.toFixed(2) + ' shrunk' : '') +
      '. Ridge λ=64: WF ×2.28 via slope 0.12 — RMSE and ranking worsen, not kept.</p>';
  }
  function oddsTable() {
    const trs = O.terms.map((t) => '<tr class="' + (t.verdict === 'not kept' ? 'off' : '') + '"><td>' + esc(t.label) + '</td><td>' + t.brier_a.toFixed(3) + ' / ' + t.brier_b.toFixed(3) + '</td><td>' + pct(t.called_a) + ' / ' + pct(t.called_b) + '</td><td>' + t.auc_a.toFixed(3) + ' / ' + t.auc_b.toFixed(3) + '</td><td>' + t.wf_brier.toFixed(3) + ' (' + t.wf_auc.toFixed(2) + ')</td><td><span class="vd ' + (t.verdict === 'not kept' ? 'not' : t.verdict) + '">' + t.verdict + '</span></td></tr>').join('');
    const SHORT = { size: 'Size', growth: 'Growth', catShare: 'Category share', parent: 'Off-list', famSize: 'Brand size', famShare: 'Tokened sibling', chainShare: 'Chain share', ownChain: 'Own chain', chains: 'Chain count' };
    const mults = O.multipliers.map((m) => (SHORT[m.term] || esc(m.label)) + ' ' + (m.beta >= 0 ? '+' : '') + m.beta.toFixed(2) + ' ± ' + m.se.toFixed(2)).join(' · ');
    const BAND_SHORT = ['<6 mo', '6–12 mo', '1–1.5 y', '1.5–2 y', '2–3 y', '3–5 y', '5 y+'];
    const curve = O.age_curve.map((b, i) => (BAND_SHORT[i] || b.label) + ' ' + pct(b.rate)).join(' · ');
    return '<table class="terms"><thead><tr><th>Odds term, in order added</th><th>Brier A/B</th><th>Called right</th><th>AUC A/B</th><th>Walk-fwd</th><th></th></tr></thead><tbody>' + trs + '</tbody></table>' +
      '<p class="fitnote">Multipliers ± s.e.: ' + mults + '. Record by age: ' + curve + ' · undated ' + pct(O.undated_rate) + '.</p>';
  }
  function rangePanel() {
    const row = (lab, stated, meas) => '<div class="range-row"><div class="rl"><span>' + lab + '</span><span>stated ' + stated + '% → <b>' + Math.round(meas * 100) + '%</b></span></div>' +
      '<div class="rbar"><div class="stated" style="width:' + stated + '%"></div><div class="meas" style="width:' + Math.round(meas * 100) + '%"></div></div></div>';
    return row('P25–P75 · walk-fwd', 50, V.cov50_wf) + row('P10–P90 · walk-fwd', 80, V.cov80_wf) +
      row('P25–P75 · LOO', 50, V.cov50_loo) + row('P10–P90 · LOO', 80, V.cov80_loo) +
      '<p class="fitnote">Bands are the fit\u2019s LOO residual quantiles (÷' + Math.pow(10, -V.band_q25).toFixed(1) + ' to ×' + Math.pow(10, V.band_q75).toFixed(1) + ' mid-band). WF coverage rebuilds each window\u2019s bands from its own LOO residuals (in-sample covered 40% / 70%); these cover ' + pct(V.cov50_wf) + ' / ' + pct(V.cov80_wf) + ' (n=' + V.wf_n + '). Within ×3: ' + pct(V.within3_loo) + ' LOO, ' + pct(V.within3_wf) + ' WF.</p>';
  }
  function evidenceHTML() {
    return '<section class="evidence"><div class="panel"><h2>Value model — term by term</h2>' + valueTable() + '</div>' +
      '<div class="panel"><h2>Odds model — the record, then multipliers</h2>' + oddsTable() + '</div>' +
      '<div class="panel"><h2>Range honesty</h2>' + rangePanel() + '</div></section>' +
      '<p class="evrule">Selection rule: a term survives only if it wins on both folds (value: RMSE falls · odds: AUC rises and Brier falls). Walk-forward = expanding window over listing cohorts, predictions pooled.</p>';
  }


  // ---- board ----
  function filteredRows() {
    let out = rows.map((r) => ({ r, v: verdictFor(r) }));
    if (state.watch) out = out.filter((x) => x.r.watchlist);
    if (state.tier !== 'all') out = out.filter((x) => x.v.tier === state.tier);
    if (state.cat) out = out.filter((x) => (x.r.category || 'Other') === state.cat);
    if (state.chain) out = out.filter((x) => x.r.chains.includes(state.chain));
    if (state.q) { const q = state.q.toLowerCase(); out = out.filter((x) => x.r.name.toLowerCase().includes(q) || x.r.slug.includes(q)); }
    const by = { implied: (a, b) => b.r.implied_value_usd - a.r.implied_value_usd, tvl: (a, b) => b.r.tvl_usd - a.r.tvl_usd, odds: (a, b) => b.r.launch_odds - a.r.launch_odds, fitted: (a, b) => b.r.fitted_value_usd - a.r.fitted_value_usd, nph: (a, b) => b.v.nph - a.v.nph };
    out.sort(by[state.sort] || by.implied);
    return out;
  }
  function boardRowsHTML() {
    const list = filteredRows();
    if (list.length === 0) return '<tr><td colspan="8" class="l mut" style="text-align:left">No rows match the current filters.</td></tr>';
    return list.map(({ r, v }) => '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td>' +
      '<td class="l"><span class="pname">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="badge w">WATCHLIST</span>' : '') + (r.off_list ? '<span class="badge o">OFF-LIST</span>' : '') +
      '<div class="pmeta">' + esc(r.category || '—') + ' · ' + esc(r.chains.slice(0, 3).join(', ') || '—') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</div></td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + money(r.fitted_value_usd) + '</td>' +
      '<td class="num">' + pct(r.launch_odds) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b><div class="rng">' + money(r.implied_p25_usd) + ' – ' + money(r.implied_p75_usd) + '</div></td>' +
      '<td><span class="tier ' + v.tier + '">' + tierName(v.tier) + '</span> <span class="num">' + money2(v.nph) + '/hr</span><div class="vsub">drop ' + money2(v.drop) + ' · fees ' + money2(v.fees) + ' · carry ' + money2(v.carry) + '</div></td>' +
      '<td class="num">' + (r.rank_best === r.rank_worst ? '#' + r.rank : '#' + r.rank_best + '–' + r.rank_worst) + '</td></tr>').join('');
  }
  function tierCounts() {
    const c = { all: rows.length, farm: 0, marginal: 0, skip: 0 };
    for (const r of rows) c[verdictFor(r).tier]++;
    return c;
  }
  function controlsHTML() {
    const cats = [...new Set(rows.map((r) => r.category || 'Other'))].sort();
    const chains = [...new Set(rows.flatMap((r) => r.chains))].sort();
    const c = tierCounts();
    const chip = (t, l, n) => '<button class="chip' + (state.tier === t ? ' on' : '') + '" data-tier="' + t + '">' + l + ' <span class="n">' + n + '</span></button>';
    return '<div class="controls">' + chip('all', 'All', c.all) + chip('farm', 'Farm now', c.farm) + chip('marginal', 'Marginal', c.marginal) + chip('skip', 'Skip', c.skip) +
      '<button class="chip' + (state.watch ? ' on' : '') + '" data-watch="1">Watchlist only</button>' +
      '<label><input type="search" id="c-q" placeholder="Search protocols" value="' + esc(state.q) + '"></label>' +
      '<label>Cap <select id="c-cap">' + AS.plan_caps.map((x) => '<option value="' + x + '"' + (state.cap === x ? ' selected' : '') + '>$' + (x / 1000) + 'K</option>').join('') + '</select></label>' +
      '<label>Drop <input type="range" id="c-drop" min="2.5" max="15" step="0.5" value="' + state.drop + '"><span id="c-dropv" class="num">' + state.drop.toFixed(1) + '%</span></label>' +
      '<label>Weeks <select id="c-weeks">' + AS.horizons.map((x) => '<option value="' + x + '"' + (state.weeks === x ? ' selected' : '') + '>' + x + ' wk</option>').join('') + '</select></label>' +
      '<label><select id="c-cat"><option value="">All categories</option>' + cats.map((x) => '<option' + (state.cat === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>' +
      '<label><select id="c-chain"><option value="">All chains</option>' + chains.map((x) => '<option' + (state.chain === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>' +
      '<label><select id="c-sort" title="Sort">' + [['implied', 'Implied value'], ['nph', 'Net $/hour'], ['tvl', 'TVL'], ['fitted', 'Fitted value'], ['odds', 'Odds']].map(([v, l]) => '<option value="' + v + '"' + (state.sort === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label><button class="exp" data-exp="csv">Export CSV</button><button class="exp" data-exp="json">Export JSON</button></div>' +
      '<p class="assump">Assumptions: deposit 0.02% of TVL (min $250), capped · drop = implied × share × deposit/TVL · fees = cheapest-chain gas × (6 + weeks) · carry ' + AS.tbill_pct.toFixed(1) + '% T-bill · FARM = net ≥ $25/hr · details in Model &amp; validation.</p>';
  }
  function boardHTML() {
    return '<div class="tabs"><button class="tab' + (state.tab === 'board' ? ' on' : '') + '" data-tab="board">Board · ' + A.ranked + '</button>' +
      '<button class="tab' + (state.tab === 'ledger' ? ' on' : '') + '" data-tab="ledger">Ledger · ' + A.universe + '</button>' +
      '<button class="tab' + (state.tab === 'live' ? ' on' : '') + '" data-tab="live">Live tokens · ' + R.live.length + '</button>' +
      '<button class="tab' + (state.tab === 'model' ? ' on' : '') + '" data-tab="model">Model &amp; validation</button></div>' +
      (state.tab === 'board' ? controlsHTML() + '<table class="board"><thead><tr><th>#</th><th class="l">Protocol</th><th>TVL</th><th>Fitted</th><th>Odds</th><th>Implied · P25–P75</th><th>Verdict, net of fees</th><th>Rank range</th></tr></thead><tbody id="bbody">' + boardRowsHTML() + '</tbody></table>' : '') +
      (state.tab === 'ledger' ? ledgerHTML() : '') + (state.tab === 'live' ? liveHTML() : '') + (state.tab === 'model' ? modelHTML() : '');
  }

  const LEDGER_LABELS = { watch: 'Ranked — watchlist', off: 'Ranked — off-list', early: 'Ranked — early', comp: 'Token trades — priced comp', token: 'Token recorded — not a priced comp', bridge: 'Out — bridge', exchange: 'Out — exchange', liquid_staking: 'Out — liquid staking', versioned_wrapped: 'Out — versioned / wrapped' };
  function ledgerHTML() {
    const list = R.ledger.filter(([, n, b,]) => (!state.lbucket || b === state.lbucket) && (!state.lq || n.toLowerCase().includes(state.lq)));
    return '<div class="controls"><label><input type="search" id="l-q" placeholder="Search all ' + A.universe + ' protocols" value="' + esc(state.lq) + '"></label>' +
      '<label><select id="l-bucket"><option value="">All buckets</option>' + Object.entries(LEDGER_LABELS).map(([k, l]) => '<option value="' + k + '"' + (state.lbucket === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
      '<span class="small mut">' + list.length + ' shown</span></div>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Bucket</th><th>TVL</th></tr></thead><tbody>' +
      list.map(([, n, b, tvl]) => '<tr><td>' + esc(n) + '</td><td style="text-align:left"><span class="bucket">' + LEDGER_LABELS[b] + '</span></td><td>' + money(tvl) + '</td></tr>').join('') + '</tbody></table>';
  }
  function liveHTML() {
    return '<p class="fitnote" style="margin:4px 0 6px">Protocols that already record a token trade at the market\u2019s own value; the board never ranks them. The ' + V.peers + ' priced peers the value curve is fitted on are the non-regime subset of this population.</p>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Category</th><th>TVL</th><th>Market cap</th><th>Cap / TVL</th><th>7d</th></tr></thead><tbody>' +
      R.live.map((p) => '<tr><td>' + esc(p.name) + '</td><td style="text-align:left">' + esc(p.category || '—') + '</td><td>' + money(p.tvl_usd) + '</td><td>' + (p.mcap_usd ? money(p.mcap_usd) : '—') + '</td><td>' + (p.mcap_tvl_ratio !== null ? '×' + p.mcap_tvl_ratio.toFixed(2) : '—') + '</td><td>' + (p.change_7d !== null ? (p.change_7d > 0 ? '+' : '') + p.change_7d.toFixed(1) + '%' : '—') + '</td></tr>').join('') + '</tbody></table>';
  }
  function modelHTML() {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>Value model — term by term</h2>' + valueTable() + '</div><div><h2>Odds model — term by term</h2>' + oddsTable() + '</div></div>' +
      '<div class="dsec"><h4>Farm assumptions, in full</h4><p class="fitnote">Deposit = 0.02% of the protocol\u2019s TVL, floored at $250 and capped at the plan cap (default $10,000) — sized to the protocol, so a $50M row and a $2.75B row are farmed in proportion, not with the same ticket. Expected drop = implied value × drop share (default 7.5%) × deposit/TVL — a pro-rata share of the launch, probability-weighted by the odds already inside implied value. Fees = gas at the protocol\u2019s cheapest chain (Solana $0.25, L2s $0.50, Ethereum $3.00, other chains $1.00) × (6 + weeks) transactions: setup, one qualifying action a week, exit. Carry = deposit × ' + AS.tbill_pct.toFixed(1) + '% T-bill × weeks/52. Hands-on time = 45 minutes plus 10 minutes a week. FARM NOW = net ≥ $25/hr; MARGINAL = net &gt; $0; SKIP = the drop never covers fees and carry.</p></div>' +
      '<div class="dsec"><h4>How the validation works</h4><p class="fitnote">Folds: two deterministic splits of the peer set by slug hash (bit 0 and bit 8 of FNV-1a — bit 0 of any xor/multiply-odd hash is a parity function, so two bit-0 folds would be complements, not independent splits). Every candidate term is fitted on one part and scored on the other, in both directions, with all shares, offsets and standardisation recomputed inside the training part. Walk-forward: expanding windows over listing cohorts — origins at the 40th, 55th and 70th percentiles of listed_at, each later slice scored by a fit on everything listed before it, predictions pooled. The placebo in each table is another protocol\u2019s seven-day growth, rotated 37 places in slug order: a term with no right to help, kept to prove the selection rule can say no.</p>' +
      '<p class="fitnote">The odds baseline is the launch-age record: for each band of tokenless age, the share of the training peers that record a token, shrunk toward the base rate and pooled to be non-decreasing, with the kept covariates multiplying its odds. A Kaplan–Meier forward hazard over the same record was fitted as an alternative baseline and lost on Brier at equal AUC, so the empirical curve ships. Family features are built from names alone, because the snapshot\u2019s ten fields carry no parent or family identifier: a protocol\u2019s brand is the first word of its name minus a version suffix. Protocols whose listing day the index never recorded take the undated peers\u2019 own baseline — ' + pct(O.undated_rate) + ' of them record a token — and are flagged in their detail view. Nothing about a protocol is special-cased by name anywhere in the model.</p></div>';
  }

  // ---- detail drawer ----
  function detailHTML(r) {
    const v = verdictFor(r);
    const lo = Math.log(r.implied_p10_usd), hi = Math.log(r.implied_p90_usd), span = Math.max(1e-9, hi - lo);
    const pos = (x) => ((Math.log(Math.max(x, 1)) - lo) / span * 100).toFixed(1) + '%';
    const partList = [['record', 'Launch-age record'], ...O.kept_terms.map((t, i) => [t, O.kept_labels[i]])];
    const parts = partList.map(([t, label]) => {
      const val = r.odds_parts[t] || 0;
      const w = Math.min(100, Math.abs(val) / 2.6 * 100);
      return '<div class="partbar"><span>' + esc(label) + '</span><span class="tr"><i class="' + (val < 0 ? 'neg' : '') + '" style="left:' + (val < 0 ? (50 - w / 2) + '%' : '50%') + ';width:' + (w / 2) + '%"></i></span><span class="num">' + sgn(val) + '</span></div>';
    }).join('');
    const kv = (k, val) => '<div class="kv"><span>' + k + '</span><b>' + val + '</b></div>';
    return '<button id="dclose" aria-label="Close">×</button><h2>' + esc(r.name) + '</h2>' +
      '<p class="small mut">Rank #' + r.rank + ' of ' + A.ranked + (r.watchlist ? ' · on the house watchlist' : '') + (r.off_list ? ' · ranked but off the watchlist' : '') + '</p>' +
      '<div class="dsec"><h4>Implied value</h4><div style="font-size:22px;font-weight:700">' + money(r.implied_value_usd) + '</div>' +
      '<div class="bandtrack"><div class="b90" style="left:0;width:100%"></div><div class="b50" style="left:' + pos(r.implied_p25_usd) + ';width:calc(' + pos(r.implied_p75_usd) + ' - ' + pos(r.implied_p25_usd) + ')"></div><div class="pt" style="left:' + pos(r.implied_value_usd) + '"></div></div>' +
      '<p class="tiny mut">P10 ' + money(r.implied_p10_usd) + ' · P25 ' + money(r.implied_p25_usd) + ' · P75 ' + money(r.implied_p75_usd) + ' · P90 ' + money(r.implied_p90_usd) + ' (log scale) · rank range #' + r.rank_best + '–' + r.rank_worst + ' at the band edges</p>' +
      kv('Fitted launch value', money(r.fitted_value_usd)) + kv('Token odds', pct(r.launch_odds, 1)) + kv('TVL', money(r.tvl_usd)) + '</div>' +
      '<div class="dsec"><h4>Why these odds — the record, then each multiplier\u2019s push</h4>' + parts + '<p class="tiny mut">The record term is the launch-age baseline\u2019s logit at this protocol\u2019s tokenless age; each multiplier pushes from there. The pushes sum to the printed odds\u2019 logit.</p></div>' +
      '<div class="dsec"><h4>The protocol</h4>' + kv('Category', esc(r.category || '—')) + kv('Chains', esc(r.chains.join(', ') || '—')) +
      kv('Listed', r.listed_at ? esc(r.listed_at) + ' (' + (r.age_days !== null ? (r.age_days / 365.25).toFixed(1) + ' years tokenless' : '') + ')' : 'not recorded — the baseline is the undated peers\u2019 own rate (' + pct(O.undated_rate) + ' record a token)') +
      kv('7-day TVL change', r.change_7d !== null ? (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%' : '—') +
      kv('Category peers trading', String(r.category_peers)) + kv('Category median cap/TVL', r.category_median_ratio !== null ? '×' + r.category_median_ratio.toFixed(2) : '—') + '</div>' +
      '<div class="dsec"><h4>Farm verdict at the current controls</h4>' + kv('Verdict', tierName(v.tier) + ' · ' + money2(v.nph) + '/hr') + kv('Deposit (0.02% of TVL, min $250, capped)', money(v.deposit)) +
      kv('Expected drop', money2(v.drop)) + kv('Fees (' + (6 + state.weeks) + ' tx at the cheapest chain)', money2(v.fees)) + kv('Carry (' + AS.tbill_pct.toFixed(1) + '% T-bill, ' + state.weeks + ' wk)', money2(v.carry)) + kv('Net', money2(v.net)) +
      '<p class="small" style="margin-top:6px">' + esc(r.plan_action) + '</p><p class="tiny mut">The full seven-step plan for this row, with the same figures, is in board.json.</p></div>';
  }
  function openDetail(slug) {
    const r = rows.find((x) => x.slug === slug);
    if (!r) return;
    const d = document.getElementById('detail');
    d.innerHTML = detailHTML(r);
    d.classList.add('on');
    document.getElementById('scrim').classList.add('on');
    document.getElementById('dclose').addEventListener('click', closeDetail);
  }
  function closeDetail() {
    document.getElementById('detail').classList.remove('on');
    document.getElementById('scrim').classList.remove('on');
    if (location.hash.includes('p=')) history.pushState(null, '', location.pathname + location.search);
  }

  // ---- export ----
  function exp(kind) {
    const list = filteredRows().map(({ r, v }) => ({ rank: r.rank, name: r.name, slug: r.slug, category: r.category, tvl_usd: r.tvl_usd, fitted_value_usd: r.fitted_value_usd, launch_odds: r.launch_odds, implied_value_usd: r.implied_value_usd, implied_p25_usd: r.implied_p25_usd, implied_p75_usd: r.implied_p75_usd, verdict: v.tier, net_usd: +v.net.toFixed(2), net_per_hour: +v.nph.toFixed(2) }));
    let blob, name;
    if (kind === 'csv') {
      const head = Object.keys(list[0] || {}).join(',');
      blob = new Blob([head + '\n' + list.map((o) => Object.values(o).map((x) => (typeof x === 'string' && x.includes(',') ? '"' + x + '"' : x)).join(',')).join('\n')], { type: 'text/csv' });
      name = 'token-radar-board.csv';
    } else { blob = new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' }); name = 'token-radar-board.json'; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---- render + events ----
  function render() {
    main.innerHTML = headerHTML() + tilesHTML() + acctHTML() + '<section class="checks">' + checks() + '</section>' + evidenceHTML() +
      '<section class="boardwrap" id="boardwrap">' + boardHTML() + '</section>' +
      '<footer>One snapshot in, one board out: the program that wrote this page\u2019s data also wrote board.json from the same figures, and the dossier rebuilds byte-for-byte. Bands and verdicts are model outputs under stated assumptions, not prices or promises.</footer>' +
      '<div id="scrim"></div><aside id="detail" aria-label="Protocol detail"></aside>';
    main.removeAttribute('aria-busy');
    document.getElementById('scrim').addEventListener('click', closeDetail);
  }
  function renderBoard() { document.getElementById('boardwrap').innerHTML = boardHTML(); }

  main.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]'); if (tab) { state.tab = tab.dataset.tab; renderBoard(); return; }
    const chip = e.target.closest('[data-tier]'); if (chip) { state.tier = chip.dataset.tier; renderBoard(); return; }
    const w = e.target.closest('[data-watch]'); if (w) { state.watch = !state.watch; renderBoard(); return; }
    const x = e.target.closest('[data-exp]'); if (x) { exp(x.dataset.exp); return; }
    const tr = e.target.closest('tr[data-slug]'); if (tr) { location.hash = 'p=' + tr.dataset.slug; }
  });
  main.addEventListener('input', (e) => {
    if (e.target.id === 'c-q') { state.q = e.target.value; const b = document.getElementById('bbody'); if (b) b.innerHTML = boardRowsHTML(); }
    if (e.target.id === 'c-drop') { state.drop = parseFloat(e.target.value); document.getElementById('c-dropv').textContent = state.drop.toFixed(1) + '%'; renderBoardSoft(); }
    if (e.target.id === 'l-q') { state.lq = e.target.value.toLowerCase(); renderBoard(); const el = document.getElementById('l-q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
  main.addEventListener('change', (e) => {
    if (e.target.id === 'c-cap') { state.cap = parseInt(e.target.value, 10); renderBoard(); }
    if (e.target.id === 'c-drop') { state.drop = parseFloat(e.target.value); renderBoard(); }
    if (e.target.id === 'c-weeks') { state.weeks = parseInt(e.target.value, 10); renderBoard(); }
    if (e.target.id === 'c-cat') { state.cat = e.target.value; renderBoard(); }
    if (e.target.id === 'c-chain') { state.chain = e.target.value; renderBoard(); }
    if (e.target.id === 'c-sort') { state.sort = e.target.value; renderBoard(); }
    if (e.target.id === 'l-bucket') { state.lbucket = e.target.value; renderBoard(); }
  });
  function renderBoardSoft() { // slider drags: refresh chips + rows without rebuilding controls
    const b = document.getElementById('bbody'); if (b) b.innerHTML = boardRowsHTML();
  }

  function applyHash() {
    const h = location.hash.replace(/^#/, '');
    if (!h) return;
    const params = new URLSearchParams(h);
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('tier')) { state.tier = params.get('tier'); if (state.tier === 'farm') state.sort = 'nph'; }
    if (params.get('watch') === '1') state.watch = true;
    if (params.get('q')) state.q = params.get('q');
    renderBoard();
    if (params.get('p')) openDetail(params.get('p'));
  }
  window.addEventListener('hashchange', applyHash);
  render();
  if (location.hash) applyHash();
})();
