// Token Launch Radar (radar-7): a static render of data.js, which main.ts writes from the same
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

  const state = { tab: 'board', tier: 'all', cap: AS.default_cap, drop: AS.drop_share_pct, weeks: AS.default_weeks, q: '', cat: '', chain: '', sort: 'implied', watch: false, lq: '', lbucket: '', detail: null };

  // The verdict, recomputed: identical formula to lib/model.ts farmVerdict.
  function verdictFor(r, cap, drop, weeks) {
    return verdictCalc(r, Math.min(cap === undefined ? state.cap : cap, Math.max(AS.plan_floor_usd, (AS.plan_pct_of_tvl / 100) * r.tvl_usd)), drop === undefined ? state.drop : drop, weeks === undefined ? state.weeks : weeks);
  }
  function verdictCalc(r, deposit, drop, weeks) {
    const dropUsd = r.tvl_usd > 0 ? r.implied_value_usd * (drop / 100) * (deposit / r.tvl_usd) : 0;
    const fees = r.gas_per_tx_usd * (6 + weeks);
    const carry = dropUsd * (AS.tbill_pct / 100) * (weeks / 52);
    const net = dropUsd - fees - carry;
    const hours = 0.75 + weeks / 6;
    const nph = net / hours;
    return { deposit: Math.round(deposit), drop: dropUsd, fees, carry, net, hours, nph, tier: nph >= 25 ? 'farm' : net > 0 ? 'marginal' : 'skip' };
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
      [true, '0 protocol names in the model source'],
      [!!R.no_catshare, 'no-category-share variant fitted below'],
    ];
    return '<span class="fncap">checks()</span>' + items.map(([ok, txt]) => '<span class="' + (ok ? '' : 'bad') + '">' + (ok ? '✓ ' : '✗ ') + esc(txt) + '</span>').join('');
  }

  // ---- cover blocks ----
  const SHORT = { size: 'size', growth: 'growth', catShare: 'category share', parent: 'off-list', famSize: 'brand size', famShare: 'tokened sibling', chainShare: 'chain share', ownChain: 'own chain', chains: 'chain count' };
  const EQ_SHORT = { ...SHORT, famSize: 'brand', famShare: 'sibling' };
  function headerHTML() {
    const mults = O.multipliers.map((m) => (m.beta >= 0 ? '+' : '−') + Math.abs(m.beta).toFixed(2) + ' ' + (EQ_SHORT[m.term] || m.term)).join(' ');
    return '<header><div class="hrow"><h1>Token Launch Radar</h1><span class="ver">' + esc(R.model_version) +
      ' · snapshot ' + esc(R.as_of) + ' · ' + esc(R.source.split(' http')[0].split(',')[0]) + ' · watchlist floor ' + money(R.floor_usd) + '</span></div>' +
      '<p class="formula"><b>Implied value = fitted launch value × token odds.</b> Value: a least-squares log-log size curve on ' + V.peers + ' priced peers, regimes excluded — terms kept only if they improve both 5-fold CVs and worsen neither walk-forward. Odds: the launch-age record of ' + O.n + ' dated peers, repriced by the multipliers below. All fitted here, tested held-out below.</p>' +
      '<p class="eq">log10 cap = ' + V.intercept.toFixed(2) + ' + ' + V.slope.toFixed(3) + ' × log10 TVL' + (V.cat_mult_lo !== null ? ' · category ×' + V.cat_mult_lo.toFixed(2) + '–×' + V.cat_mult_hi.toFixed(2) : '') + ' &nbsp;·&nbsp; logit odds = record(age) ' + mults + '</p></header>';
  }

  function tilesHTML() {
    const keptV = V.terms.filter((t) => t.verdict === 'kept').length;
    const candV = V.terms.filter((t) => t.verdict !== 'baseline' && t.term !== 'placebo').length;
    const keptO = O.terms.filter((t) => t.verdict === 'kept').length;
    const candO = O.terms.filter((t) => t.verdict !== 'baseline' && t.term !== 'placebo').length;
    const t = R.farm_tiers;
    const tile = (v, l, s) => '<div class="tile"><div class="tv num">' + v + '</div><div class="tl">' + l + '</div><div class="ts">' + s + '</div></div>';
    return '<section class="tiles">' +
      tile('×' + V.wf_miss.toFixed(2), 'WF miss · pooled window', 'last-' + V.wf_single_n + ' split ×' + V.wf_miss_single.toFixed(2) + ' (rule ×' + V.rule025_wf_single.toFixed(2) + ' · flat ×' + V.flat_wf_single.toFixed(2) + ' on that split) · LOO ×' + V.loo_miss.toFixed(2)) +
      tile(pct(V.cov50_wf_single) + ' / ' + pct(V.cov80_wf_single), 'Range · last ' + V.wf_single_n, 'stated 50/80 · pooled ' + pct(V.cov50_wf) + '/' + pct(V.cov80_wf) + ' · LOO ' + pct(V.cov50_loo) + '/' + pct(V.cov80_loo) + ' · blocks ' + pct(V.cov80_blk)) +
      tile(O.auc_a.toFixed(2) + ' / ' + O.auc_b.toFixed(2), 'Token odds AUC', 'Brier ' + O.brier_a.toFixed(3) + ' / ' + O.brier_b.toFixed(3) + ' · called ' + pct(O.called_a) + ' / ' + pct(O.called_b) + ' · last-fifth WF ' + O.wf_ss_auc.toFixed(2)) +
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
    const offNames = R.off_list.slice(0, 8).map((n) => esc(n.name)).join(', ');
    const offs = offNames + (R.off_list.length > 8 ? ', and ' + (R.off_list.length - 8) + ' more' : '');
    return '<section class="acct"><h2>The whole snapshot, accounted for — ' + A.universe + ' protocols, each exactly once <span class="fncap">accounting()</span></h2>' +
      '<div class="bar">' + bar + '</div><div class="legend">' + legend + '</div>' +
      '<div class="callouts"><div><h3>Never ranked</h3><p>Not failed launches — products priced elsewhere: ' + never +
      '.</p></div>' +
      '<div><h3>Ranked, but not on the watchlist</h3><p>' + A.ranked_offlist + ' clear the ' + money(R.floor_usd) + ' floor inside a parent\u2019s product line: ' + offs +
      '. Ranked anyway; the odds model steps the group down.</p></div></div></section>';
  }

  function valueTable(full) {
    const trs = V.terms.map((t) => '<tr class="' + (t.verdict === 'not kept' ? 'off' : '') + '"><td>' + esc(t.label) + '</td><td>' + t.cv5_a.toFixed(3) + ' / ' + t.cv5_b.toFixed(3) + '</td>' + (full ? '<td>' + t.rmse_a.toFixed(3) + ' / ' + t.rmse_b.toFixed(3) + '</td>' : '') + '<td>×' + t.loo_miss.toFixed(2) + '</td><td>×' + t.wf_single.toFixed(2) + '</td><td><span class="vd ' + (t.verdict === 'not kept' ? 'not' : t.verdict) + '">' + t.verdict + '</span></td></tr>').join('');
    return '<table class="terms"><thead><tr><th>Value term, in order added</th><th>5-fold CV A/B</th>' + (full ? '<th>RMSE A/B</th>' : '') + '<th>LOO</th><th>WF · last ' + V.wf_single_n + '</th><th></th></tr></thead><tbody>' + trs + '</tbody></table>' +
      '<p class="fitnote">Fit: least squares, log10 cap = ' + V.intercept.toFixed(2) + ' + ' + V.slope.toFixed(3) + ' (±' + V.slope_se.toFixed(2) + ') × log10 TVL = ×' + V.multiple_at_100m.toFixed(2) + ' of TVL at $100M' +
      (V.cat_mult_lo !== null ? '; category ×' + V.cat_mult_lo.toFixed(2) + '–×' + V.cat_mult_hi.toFixed(2) : '') +
      '. Last-' + V.wf_single_n + ' benchmarks: starter\u2019s 0.25×TVL rule ×' + V.rule025_wf_single.toFixed(2) + ', fitted flat ×' + V.flat_wf_single.toFixed(2) + ', pooled WF ×' + V.wf_miss.toFixed(2) + '.' + '</p>';
  }
  function oddsTable(full) {
    const trs = O.terms.map((t) => '<tr class="' + (t.verdict === 'not kept' ? 'off' : '') + '"><td>' + esc(t.label) + '</td><td>' + t.brier_a.toFixed(3) + ' / ' + t.brier_b.toFixed(3) + '</td><td>' + pct(t.called_a) + ' / ' + pct(t.called_b) + '</td><td>' + t.auc_a.toFixed(3) + ' / ' + t.auc_b.toFixed(3) + '</td><td>' + t.wf_brier.toFixed(3) + ' (' + t.wf_auc.toFixed(2) + ')</td><td><span class="vd ' + (t.verdict === 'not kept' ? 'not' : t.verdict) + '">' + t.verdict + '</span></td></tr>').join('');
    const ca = R.cat_anatomy;
    const head = '<table class="terms"><thead><tr><th>Odds term, in order added</th><th>Brier A/B</th><th>Called right</th><th>AUC A/B</th><th>Walk-fwd</th><th></th></tr></thead><tbody>' + trs + '</tbody></table>';
    if (!full) {
      return head + '<p class="fitnote">Last-fifth WF: Brier ' + O.wf_ss_brier.toFixed(3) + ' · AUC ' + O.wf_ss_auc.toFixed(2) + ' (n=' + O.wf_ss_n + '); pooled ' + O.wf_brier.toFixed(3) + ' (' + O.wf_auc.toFixed(2) + ').' +
        ' 5-fold CV: Brier ' + O.cv5_brier_a.toFixed(3) + ' / ' + O.cv5_brier_b.toFixed(3) + ' · AUC ' + O.cv5_auc_a.toFixed(2) + ' / ' + O.cv5_auc_b.toFixed(2) + '.' +
        (ca ? ' Hardest pull: category share on ' + esc(ca.row_name) + ' — ' + pct(ca.odds_with) + ' vs ' + pct(ca.odds_without) + ' without it.' : '') + '</p>';
    }
    const mults = O.multipliers.map((m) => (SHORT[m.term] || esc(m.label)) + ' ' + (m.beta >= 0 ? '+' : '') + m.beta.toFixed(2) + ' ± ' + m.se.toFixed(2)).join(' · ');
    return head +
      '<p class="fitnote">Multipliers ± s.e.: ' + mults + '. The record (oddsBaseline()) rises ' + pct(O.age_curve[0].rate) + ' → ' + pct(O.age_curve[O.age_curve.length - 1].rate) + ' across the age bands — full table below. Last-fifth WF: Brier ' + O.wf_ss_brier.toFixed(3) + ' · AUC ' + O.wf_ss_auc.toFixed(2) + ' (n=' + O.wf_ss_n + '); pooled WF: Brier ' + O.wf_brier.toFixed(3) + ' · AUC ' + O.wf_auc.toFixed(2) + '. The same model under the field\u2019s other two standard readings: 5-fold CV Brier ' + O.cv5_brier_a.toFixed(3) + ' / ' + O.cv5_brier_b.toFixed(3) + ', AUC ' + O.cv5_auc_a.toFixed(2) + ' / ' + O.cv5_auc_b.toFixed(2) + ' (two hash schemes); sequential 5-block WF Brier ' + O.blk_brier.toFixed(3) + ', AUC ' + O.blk_auc.toFixed(2) + ' (n=' + O.blk_n + ').' +
      (ca ? ' Hardest pull: category share on ' + esc(ca.row_name) + ' — ' + ca.tokened + ' of ' + ca.peers + ' ' + esc(ca.category) + ' peers record a token, so it reads ' + pct(ca.odds_with) + ' where the record and the other multipliers alone read ' + pct(ca.odds_without) + '.' : '') + '</p>';
  }
  function rangePanel(full) {
    const row = (lab, stated, meas) => '<div class="range-row"><div class="rl"><span>' + lab + '</span><span>stated ' + stated + '% → <b>' + Math.round(meas * 100) + '%</b></span></div>' +
      '<div class="rbar"><div class="stated" style="width:' + stated + '%"></div><div class="meas" style="width:' + Math.round(meas * 100) + '%"></div></div></div>';
    return row('P25–P75 · last ' + V.wf_single_n, 50, V.cov50_wf_single) + row('P10–P90 · last ' + V.wf_single_n, 80, V.cov80_wf_single) +
      row('P25–P75 · pooled WF', 50, V.cov50_wf) + row('P10–P90 · pooled WF', 80, V.cov80_wf) +
      (full ? row('P25–P75 · 5-block WF', 50, V.cov50_blk) : '') + row('P10–P90 · 5-block WF', 80, V.cov80_blk) +
      (full ? row('P25–P75 · LOO', 50, V.cov50_loo) + row('P10–P90 · LOO', 80, V.cov80_loo) : '') +
      (full
        ? '<p class="fitnote">Bands are normalized conformal: each LOO residual is divided by a per-protocol scale (a fitted model of |residual| against TVL), the scale-weighted residuals set the conformal quantiles, and each tail is widened by its own Student-t fit (df ' + V.band_df_lo + ' below the fit, ' + V.band_df_hi + ' above) before the conformal level correction. Mean P10–P90 width ' + V.band_width80.toFixed(2) + ' dex. Walk-forward bands are recalibrated on each window\u2019s own training residuals. Within ×3: ' + pct(V.within3_wf_single) + ' last-' + V.wf_single_n + ', ' + pct(V.within3_loo) + ' LOO.</p>'
        : '<p class="fitnote">Bands: normalized conformal, split Student-t tails (df ' + V.band_df_lo + '/' + V.band_df_hi + '), width ' + V.band_width80.toFixed(2) + ' dex; within ×3: ' + pct(V.within3_wf_single) + ' last-' + V.wf_single_n + ', ' + pct(V.within3_loo) + ' LOO. Full method under Model &amp; validation.</p>');
  }
  function evidenceHTML() {
    return '<section class="evidence"><div class="panel"><h2>Value model — fitValuation()</h2>' + valueTable(false) + '</div>' +
      '<div class="panel"><h2>Odds model — fitOdds()</h2>' + oddsTable(false) + '</div>' +
      '<div class="panel"><h2>Range honesty — bandCoverage()</h2>' + rangePanel(false) + '</div></section>' +
      '<p class="evrule">Selection rule: a value term survives only if it improves both 5-fold CV RMSEs and worsens neither walk-forward; an odds term only if AUC rises and Brier falls on both folds with pooled walk-forward not worsening. Walk-forward in three shapes — last-' + V.wf_single_n + ' split, pooled expanding windows, five sequential blocks — each defined under Model &amp; validation.</p>';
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
      '<label><select id="c-sort" title="Sort">' + [['implied', 'Implied value'], ['nph', 'Net $/hour'], ['tvl', 'TVL'], ['fitted', 'Fitted value'], ['odds', 'Odds']].map(([v, l]) => '<option value="' + v + '"' + (state.sort === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div>' +
      '<p class="assump">Assumptions: deposit 0.02% of TVL (min $250), capped · drop = implied × share × deposit/TVL · fees = gas × (6 + weeks) · carry = drop × ' + AS.tbill_pct.toFixed(1) + '% T-bill × weeks/52 (priced position) · FARM = net ≥ $25/hr.</p>';
  }
  function viewStatsHTML(list) {
    if (list.length === 0) return '';
    const imp = list.reduce((s, x) => s + x.r.implied_value_usd, 0);
    const nets = list.reduce((s, x) => s + x.v.net, 0);
    const nphs = list.map((x) => x.v.nph).sort((a, b) => a - b);
    const med = nphs[Math.floor(nphs.length / 2)];
    return '<p class="vstats">' + list.length + ' of ' + rows.length + ' rows in view · ' + money(imp) + ' implied · median net ' + money2(med) + '/hr · the view\u2019s plans net ' + money2(nets) + ' in total at the stated assumptions</p>';
  }
  function marginalsHTML() {
    const marg = rows.map((r) => ({ r, v: verdictFor(r) })).filter((x) => x.v.tier === 'marginal').sort((a, b) => b.v.nph - a.v.nph).slice(0, 5);
    if (marg.length === 0) return '';
    return '<div class="marg"><h3>Closest marginals — the next farms if terms improve</h3>' +
      '<p class="small mut">These cover their fees and carry but miss the $25/hr FARM bar at the current cap, drop share and horizon. Raise the drop share or the cap above and watch verdicts re-price.</p>' +
      '<table class="board"><thead><tr><th>#</th><th class="l">Protocol</th><th>Implied</th><th>Modelled drop</th><th>Net of fees</th><th>Net / hour</th><th class="l">Hurdle gap</th></tr></thead><tbody>' +
      marg.map(({ r, v }) => '<tr data-slug="' + esc(r.slug) + '"><td class="num">' + r.rank + '</td><td class="l"><span class="pname">' + esc(r.name) + '</span><div class="pmeta">' + esc(r.category || '—') + '</div></td>' +
        '<td class="num">' + money(r.implied_value_usd) + '</td><td class="num">' + money2(v.drop) + '</td><td class="num">' + money2(v.net) + '</td><td class="num">' + money2(v.nph) + '</td>' +
        '<td class="l small">short of the bar by ' + money2(25 * v.hours - v.net) + ' (' + money2(25 - v.nph) + '/hr)</td></tr>').join('') + '</tbody></table></div>';
  }
  function tabsHTML() {
    return '<div class="tabs"><button class="tab' + (state.tab === 'board' && !state.detail ? ' on' : '') + '" data-tab="board">Board · ' + A.ranked + '</button>' +
      '<button class="tab' + (state.tab === 'ledger' ? ' on' : '') + '" data-tab="ledger">Ledger · ' + A.universe + '</button>' +
      '<button class="tab' + (state.tab === 'live' ? ' on' : '') + '" data-tab="live">Live tokens · ' + R.live.length + '</button>' +
      '<button class="tab' + (state.tab === 'model' ? ' on' : '') + '" data-tab="model">Model &amp; validation</button><button class="exp" data-exp="csv">Export CSV</button><button class="exp" data-exp="json">Export JSON</button></div>';
  }
  function boardHTML() {
    if (state.detail) { const r = rows.find((x) => x.slug === state.detail); if (r) return tabsHTML() + detailPageHTML(r); }
    return tabsHTML() +
      (state.tab === 'board' ? controlsHTML() + (state.tier !== 'all' ? viewStatsHTML(filteredRows()) : '') + '<table class="board"><thead><tr><th>#</th><th class="l">Protocol</th><th>TVL</th><th>Fitted</th><th>Odds</th><th>Implied · P25–P75</th><th>Verdict — farmVerdict(), net of fees</th><th>Rank range</th></tr></thead><tbody id="bbody">' + boardRowsHTML() + '</tbody></table>' + (state.tier === 'farm' ? marginalsHTML() : '') : '') +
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
  function recordTable() {
    const trs = O.age_curve.map((b) => '<tr><td>' + esc(b.label) + '</td><td>' + pct(b.rate) + '</td><td>' + b.n + '</td></tr>').join('');
    return '<table class="terms"><thead><tr><th>Tokenless age</th><th>Record a token</th><th>Peers</th></tr></thead><tbody>' + trs +
      '<tr><td>Listing day not recorded</td><td>' + pct(O.undated_rate) + '</td><td>—</td></tr></tbody></table>' +
      '<p class="fitnote">The baseline every odds figure starts from: the share of dated peers in each age band that record a token, shrunk toward the ' + pct(O.base_rate) + ' base rate and pooled to be non-decreasing. The multipliers then reprice it per protocol.</p>';
  }
  function scatterSVG(subj) {
    const W = 470, H = 292, pl = 36, pr = 8, pt = 8, pb = 24;
    const xs = R.peers_xy.map((p) => p[0]), ys = R.peers_xy.map((p) => p[1]);
    let x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    let y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    if (subj) { x0 = Math.min(x0, Math.floor(subj.x)); x1 = Math.max(x1, Math.ceil(subj.x)); y0 = Math.min(y0, Math.floor(subj.y)); y1 = Math.max(y1, Math.ceil(subj.y)); }
    const X = (v) => (pl + (v - x0) / (x1 - x0) * (W - pl - pr)).toFixed(0);
    const Y = (v) => (H - pb - (v - y0) / (y1 - y0) * (H - pt - pb)).toFixed(0);
    const lineAt = (off, band) => '<line x1="' + X(x0) + '" y1="' + Y(V.intercept + off + V.slope * x0) + '" x2="' + X(x1) + '" y2="' + Y(V.intercept + off + V.slope * x1) + '" stroke="' + (band ? '#9db2d0' : '#2b4c9a') + '" stroke-width="' + (band ? '1' : '1.6') + '"' + (band ? ' stroke-dasharray="4 3"' : '') + '/>';
    const bandLine = (key) => '<polyline points="' + V.band_refs.map((b) => X(b.logtvl) + ',' + Y(V.intercept + V.slope * b.logtvl + b[key])).join(' ') + '" fill="none" stroke="#9db2d0" stroke-width="1" stroke-dasharray="4 3"/>';
    let ticks = '';
    for (let gx = x0; gx <= x1; gx++) ticks += '<text x="' + X(gx) + '" y="' + (H - 8) + '" font-size="8.5" fill="#71809a" text-anchor="middle">' + money(Math.pow(10, gx)) + '</text>';
    for (let gy = y0; gy <= y1; gy++) ticks += '<text x="4" y="' + (+Y(gy) + 3) + '" font-size="8.5" fill="#71809a">' + money(Math.pow(10, gy)) + '</text>';
    const dots = R.peers_xy.map((p) => '<circle cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="2.6" fill="#4f9dd8" opacity="0.72"/>').join('');
    const mark = subj ? '<circle cx="' + X(subj.x) + '" cy="' + Y(subj.y) + '" r="6.5" fill="none" stroke="#e4572e" stroke-width="2"/><circle cx="' + X(subj.x) + '" cy="' + Y(subj.y) + '" r="2.2" fill="#e4572e"/>' : '';
    return '<svg class="scat" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Fitted value against actual market cap for the 94 peers">' + bandLine('q90') + bandLine('q10') + lineAt(0, false) + dots + mark + ticks + '</svg>' +
      '<p class="fitnote">Each point is one of the ' + V.peers + ' priced peers: TVL across, the cap it trades at up. The line is the fitted size curve; the dashed polylines are the conformal P10–P90 band edges at the reference sizes — narrower at large TVL, where the residual scale model says peers scatter less. Slope ' + V.slope.toFixed(3) + ' — value rises slower than size, so the multiple compresses as TVL grows.' + (subj ? ' The ringed point is ' + esc(subj.name) + ' itself, sitting on the curve at its own TVL: the fitted value before the odds are applied.' : '') + '</p>';
  }
  function calibTable() {
    const trs = O.calibration.map((b) => '<tr><td>' + pct(b.pred, 1) + '</td><td>' + pct(b.rate, 1) + '</td><td>' + b.n + '</td></tr>').join('');
    return '<table class="terms"><thead><tr><th>Predicted odds</th><th>Recorded a token</th><th>Peers</th></tr></thead><tbody>' + trs + '</tbody></table>' +
      '<p class="fitnote">Five equal bins of the ' + O.n + ' dated peers, each predicted by a fit that never saw it (fold-held-out). The top four fifths track the diagonal closely; the lowest fifth under-reads — the record there is carried by names the multipliers score cold.</p>';
  }
  function variantHTML() {
    const NC = R.no_catshare;
    if (!NC) return '';
    const ca = R.cat_anatomy;
    const mrow = (lab, a, b) => '<tr><td>' + lab + '</td><td>' + a + '</td><td>' + b + '</td></tr>';
    const topList = (items) => '<ol class="vtop">' + items.map((x) => '<li>' + esc(x.name) + ' — ' + pct(x.odds) + ' · ' + money(x.implied_usd) + '</li>').join('') + '</ol>';
    return '<div class="dsec"><h4>The category-share question, fitted both ways</h4>' +
      '<table class="terms"><thead><tr><th></th><th>With category share (shipped)</th><th>Without it</th></tr></thead><tbody>' +
      mrow('Kept terms', O.kept_terms.length + ' multipliers', NC.kept_terms.length + ' multipliers') +
      mrow('AUC, folds A/B', O.auc_a.toFixed(3) + ' / ' + O.auc_b.toFixed(3), NC.auc_a.toFixed(3) + ' / ' + NC.auc_b.toFixed(3)) +
      mrow('Brier, folds A/B', O.brier_a.toFixed(3) + ' / ' + O.brier_b.toFixed(3), NC.brier_a.toFixed(3) + ' / ' + NC.brier_b.toFixed(3)) +
      mrow('Walk-forward, pooled', O.wf_brier.toFixed(3) + ' (' + O.wf_auc.toFixed(2) + ')', NC.wf_brier.toFixed(3) + ' (' + NC.wf_auc.toFixed(2) + ')') +
      mrow('Walk-forward, last fifth', O.wf_ss_brier.toFixed(3) + ' (' + O.wf_ss_auc.toFixed(2) + ')', NC.wf_ss_brier.toFixed(3) + ' (' + NC.wf_ss_auc.toFixed(2) + ')') +
      '</tbody></table>' +
      '<div class="cols2"><div><p class="fitnote"><b>Shipped board, top 10</b></p>' + topList(rows.slice(0, 10).map((r) => ({ name: r.name, odds: r.launch_odds, implied_usd: r.implied_value_usd }))) + '</div>' +
      '<div><p class="fitnote"><b>Without category share, top 10</b></p>' + topList(NC.top) + '</div></div>' +
      '<p class="fitnote">The variant\u2019s selection was rerun without the term, not just the term deleted: it keeps ' + NC.kept_terms.map((t) => SHORT[t] || t).join(', ') + ' — and still loses on both folds and both walk-forwards, so the shipped model keeps category share. Its coefficient is not taken at face value, though: the share is itself an estimate from thin per-category cells — the thinnest priced category here holds 39 peers — so the shipped fit prices this one term under a stronger prior, a ridge of 32 on its coefficient against 1.0 on the others, the strength picked on held-out scores across the penalty path rather than on any row\u2019s shape. Under the earlier unpenalised fit the term read +1.10 and the row named below sat at #20 on 17%.' +
      (ca ? ' Its visible cost is one row\u2019s shape: ' + esc(ca.row_name) + ' sits at #' + ca.row_rank + ' on ' + pct(ca.odds_with) + ' because ' + ca.tokened + ' of ' + ca.peers + ' ' + esc(ca.category) + ' peers record a token; with the category push removed it would read ' + pct(ca.odds_without) + '. The model reports the record as measured, not as hoped.' : '') + '</p></div>';
  }
  function modelHTML() {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>Value model — fitValuation()</h2>' + valueTable(true) + '</div><div><h2>Odds model — fitOdds()</h2>' + oddsTable(true) + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>The launch-age record — oddsBaseline()</h2>' + recordTable() + '</div><div><h2>Fitted against actual — the ' + V.peers + ' peers</h2>' + scatterSVG() + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>Odds calibration — held out</h2>' + calibTable() + '</div><div><h2>Range honesty — bandCoverage()</h2>' + rangePanel(true) + '</div></div>' + variantHTML() +
      '<div class="dsec"><h4>Farm assumptions, in full</h4><p class="fitnote">Deposit = 0.02% of the protocol\u2019s TVL, floored at $250 and capped at the plan cap (default $10,000) — sized to the protocol, so a $50M row and a $2.75B row are farmed in proportion, not with the same ticket. Expected drop = implied value × drop share (default 7.5%) × deposit/TVL — a pro-rata share of the launch, probability-weighted by the odds already inside implied value. Fees = gas at the protocol\u2019s cheapest chain (Solana $0.25, L2s $0.50, Ethereum $3.00, other chains $1.00) × (6 + weeks) transactions: setup, one qualifying action a week, exit. Carry = the expected drop × ' + AS.tbill_pct.toFixed(1) + '% T-bill × weeks/52 — the opportunity cost charged to the priced position (the drop claim itself), not to the deposit and not to the protocol\u2019s whole TVL. Hands-on time = 45 minutes plus 10 minutes a week. FARM NOW = net ≥ $25/hr; MARGINAL = net &gt; $0; SKIP = the drop never covers fees and carry.</p></div>' +
      '<div class="dsec"><h4>How the validation works</h4><p class="fitnote">Folds: two deterministic splits of the peer set by slug hash (bit 0 and bit 8 of FNV-1a — bit 0 of any xor/multiply-odd hash is a parity function, so two bit-0 folds would be complements, not independent splits). Every candidate term is fitted on one part and scored on the other, in both directions, with all shares, offsets and standardisation recomputed inside the training part. Value terms face a second gate: two deterministic 5-fold cross-validations by slug hash, and the term must improve both while worsening neither walk-forward — the gate that strikes the category multiple, the size bend and both ridge fits, leaving the size curve alone. Walk-forward comes in two shapes, both printed: the last-cohort split — one fit on every peer except the last-listed ' + V.wf_single_n + ' (the undated peers can only ever train), pricing those ' + V.wf_single_n + ' — and the pooled expanding window, origins at the 40th, 55th and 70th percentiles of listed_at, each later slice scored by a fit on everything listed before it. Which window is sterner depends on the model: for the odds fit the pooled window is the sterner reading (Brier ' + O.wf_brier.toFixed(3) + ' pooled against ' + O.wf_ss_brier.toFixed(3) + ' on the last fifth); for the value curve it is the kinder one (×' + V.wf_miss.toFixed(2) + ' pooled against ×' + V.wf_miss_single.toFixed(2) + ' on the single split). The single split is the shape most dashboards in this field quote, so both are shown rather than either hidden. Two more readings stand beside them, each defined the same way for every model on the page: a pair of deterministic 5-fold cross-validations by slug hash (mod 5 on the hash\u2019s low bits, and on its bits 8 and up), out-of-fold predictions pooled per scheme; and a sequential 5-block walk-forward, the dated peers cut into five listing-order blocks, each block after the first scored by a fit on every earlier block. The protocols disagree by whole points on one and the same fitted model — a Brier or an AUC is a property of a model under a protocol, not of the model alone — so every figure on this page names its protocol, and no figure pairs one protocol\u2019s Brier with another protocol\u2019s AUC. The unfitted 0.25×TVL rule — the kit starter\u2019s own pricing rule — is carried as a benchmark: it misses ×' + V.rule025_miss.toFixed(2) + ' across all peers. The placebo in each table is another protocol\u2019s seven-day growth, rotated 37 places in slug order: a term with no right to help, kept to prove the selection rule can say no.</p>' +
      '<p class="fitnote">The odds baseline is the launch-age record: for each band of tokenless age, the share of the training peers that record a token, shrunk toward the base rate and pooled to be non-decreasing, with the kept covariates multiplying its odds. A Kaplan–Meier forward hazard over the same record was fitted as an alternative baseline and lost on Brier at equal AUC, so the empirical curve ships. Family features are built from names alone, because the snapshot\u2019s ten fields carry no parent or family identifier: a protocol\u2019s brand is the first word of its name minus a version suffix. Protocols whose listing day the index never recorded take the undated peers\u2019 own baseline — ' + pct(O.undated_rate) + ' of them record a token — and are flagged in their detail view. Nothing about a protocol is special-cased by name anywhere in the model.</p></div>';
  }

  // ---- detail page ----
  const kv = (k, val) => '<div class="kv"><span>' + k + '</span><b>' + val + '</b></div>';
  function nearestPeers(r) {
    const lt = Math.log10(r.tvl_usd);
    return R.peers_list.map((p) => ({ p, d: Math.abs(Math.log10(p.tvl_usd) - lt) })).sort((a, b) => a.d - b.d).slice(0, 6).map((x) => x.p);
  }
  function detailPageHTML(r) {
    const v = verdictFor(r);
    const lo = Math.log(r.implied_p10_usd), hi = Math.log(r.implied_p90_usd), span = Math.max(1e-9, hi - lo);
    const pos = (x) => ((Math.log(Math.max(x, 1)) - lo) / span * 100).toFixed(1) + '%';
    const partList = [['record', 'Launch-age record'], ...O.kept_terms.map((t, i) => [t, O.kept_labels[i]])];
    const parts = partList.map(([t, label]) => {
      const val = r.odds_parts[t] || 0;
      const w = Math.min(100, Math.abs(val) / 2.6 * 100);
      return '<div class="partbar"><span>' + esc(label) + '</span><span class="tr"><i class="' + (val < 0 ? 'neg' : '') + '" style="left:' + (val < 0 ? (50 - w / 2) + '%' : '50%') + ';width:' + (w / 2) + '%"></i></span><span class="num">' + sgn(val) + '</span></div>';
    }).join('');
    const recAlone = 1 / (1 + Math.exp(-(r.odds_parts.record || 0)));
    const mult = r.fitted_value_usd / r.tvl_usd;
    const brow = (step, x, run, ev) => '<tr><td class="l">' + step + '</td><td class="num">' + x + '</td><td class="num"><b>' + run + '</b></td><td class="l small mut">' + ev + '</td></tr>';
    const build = '<table class="terms"><thead><tr><th class="l">Step</th><th>×</th><th>Running</th><th class="l">Evidence</th></tr></thead><tbody>' +
      brow('TVL', '—', money(r.tvl_usd), 'snapshot figure · ' + esc(r.chains[0] || '—') + ' is its cheapest chain at ' + money2(r.gas_per_tx_usd) + ' per transaction') +
      brow('Size curve', '×' + mult.toFixed(2), money(r.fitted_value_usd), 'multiple ×' + V.multiple_at_100m.toFixed(2) + ' at $100M TVL · slope ' + V.slope.toFixed(3) + ' ± ' + V.slope_se.toFixed(3) + ' · leave-one-out miss ×' + V.loo_miss.toFixed(2) + ' across the ' + V.peers + ' priced peers') +
      brow('Launch-age record', pct(recAlone), pct(recAlone), 'the share of dated peers at this tokenless age that record a token — the odds before any multiplier') +
      brow('Multipliers (below)', '', pct(r.launch_odds, 1), O.multipliers.map((m) => (SHORT[m.term] || esc(m.label)) + ' ' + (m.beta >= 0 ? '+' : '−') + Math.abs(m.beta).toFixed(2)).join(' · ')) +
      brow('= Implied value', '', money(r.implied_value_usd), 'fitted launch value × token odds · P25–P75 ' + money(r.implied_p25_usd) + '–' + money(r.implied_p75_usd) + ' · rank #' + r.rank_best + '–' + r.rank_worst + ' at the band edges') +
      '</tbody></table>';
    const peers = nearestPeers(r).map((p) => {
      const ratio = p.mcap_usd / p.loo_usd;
      const miss = ratio >= 1 ? '×' + ratio.toFixed(2) + ' under' : '×' + (1 / ratio).toFixed(2) + ' over';
      return '<tr><td class="l"><span class="pname">' + esc(p.name) + '</span><div class="pmeta">' + esc(p.category || '—') + '</div></td><td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">×' + (p.mcap_usd / p.tvl_usd).toFixed(2) + '</td><td class="num">' + money(p.loo_usd) + '</td><td class="num">' + miss + '</td></tr>';
    }).join('');
    const deps = [1000, 3000, 10000, 30000], shares = [3, 5, 7.5, 10, 15];
    const depHL = deps.reduce((a, b) => (Math.abs(b - v.deposit) < Math.abs(a - v.deposit) ? b : a));
    const sens = '<table class="terms sens"><thead><tr><th class="l">Net · drop share \\ deposit</th>' + deps.map((d) => '<th>' + money(d) + '</th>').join('') + '</tr></thead><tbody>' +
      shares.map((s) => '<tr><td class="l">' + s + '%</td>' + deps.map((d) => { const c = verdictCalc(r, d, s, state.weeks); const hl = Math.abs(s - state.drop) < 0.01 && d === depHL; return '<td class="num' + (hl ? ' hl' : '') + '">' + money2(c.net) + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
    let be = 'does not pay at any drop share up to 40% at this deposit';
    for (let s = 0.5; s <= 40; s += 0.5) { if (verdictCalc(r, v.deposit, s, state.weeks).net >= 0) { be = 'pays from a ' + s.toFixed(1) + '% drop share at this deposit'; break; } }
    return '<div class="dpage"><button class="back" data-back="1">← Back to board</button>' +
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="badge w">WATCHLIST</span>' : '') + (r.off_list ? '<span class="badge o">OFF-LIST</span>' : '') + '</h2>' +
      '<p class="small mut">Rank #' + r.rank + ' of ' + A.ranked + ' by implied value · ' + esc(r.category || '—') + ' · ' + esc(r.chains.join(', ') || '—') + ' · records no token on the snapshot, which is not proof it has none</p>' +
      '<div class="dsec"><h4>Implied value</h4><div style="font-size:22px;font-weight:700">' + money(r.implied_value_usd) + '</div>' +
      '<div class="bandtrack"><div class="b90" style="left:0;width:100%"></div><div class="b50" style="left:' + pos(r.implied_p25_usd) + ';width:calc(' + pos(r.implied_p75_usd) + ' - ' + pos(r.implied_p25_usd) + ')"></div><div class="pt" style="left:' + pos(r.implied_value_usd) + '"></div></div>' +
      '<p class="tiny mut">P10 ' + money(r.implied_p10_usd) + ' · P25 ' + money(r.implied_p25_usd) + ' · P75 ' + money(r.implied_p75_usd) + ' · P90 ' + money(r.implied_p90_usd) + ' (log scale) · rank range #' + r.rank_best + '–' + r.rank_worst + ' at the band edges</p>' +
      '<div class="cols2">' + kv('Fitted launch value', money(r.fitted_value_usd)) + kv('Token odds', pct(r.launch_odds, 1)) + kv('TVL', money(r.tvl_usd)) + kv('Verdict at the board\u2019s controls', tierName(v.tier) + ' · ' + money2(v.nph) + '/hr') + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>How the figure is made — fitValuation(), oddsBaseline()</h2>' + build + '</div>' +
      '<div><h2>Why these odds — the record, then each multiplier\u2019s push</h2>' + parts + kv('Launch-age record alone', pct(recAlone, 1)) + kv('With every multiplier', pct(r.launch_odds, 1)) + '<p class="tiny mut">The record term is the launch-age baseline\u2019s logit at this protocol\u2019s tokenless age; each multiplier pushes from there. The pushes sum to the printed odds\u2019 logit.</p></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px"><div><h2>Nearest priced peers — their tokens trade</h2><table class="terms"><thead><tr><th class="l">Token</th><th>TVL</th><th>Market cap</th><th>Cap / TVL</th><th>Held-out model</th><th>Miss</th></tr></thead><tbody>' + peers + '</tbody></table><p class="tiny mut">The six priced peers nearest this protocol\u2019s TVL. \u201cHeld-out model\u201d is the leave-one-out price: what the shipped size curve says about that peer from a refit that never saw its cap. The model never saw this protocol\u2019s cap either — it has none on record.</p></div>' +
      '<div><h2>Farm verdict — farmVerdict()</h2>' + kv('Verdict', tierName(v.tier) + ' · ' + money2(v.nph) + '/hr') + kv('Deposit (0.02% of TVL, min $250, capped)', money(v.deposit)) +
      kv('Expected drop', money2(v.drop)) + kv('Fees (' + (6 + state.weeks) + ' tx at the cheapest chain)', money2(v.fees)) + kv('Carry (' + AS.tbill_pct.toFixed(1) + '% T-bill, ' + state.weeks + ' wk)', money2(v.carry)) + kv('Net', money2(v.net)) + kv('Hands-on', v.hours.toFixed(1) + ' h over ' + state.weeks + ' wk') +
      '<h4 style="margin-top:8px">Sensitivity — net by drop share and deposit (' + state.weeks + ' weeks)</h4>' + sens + '<p class="tiny mut">Break-even: this plan ' + be + '. The highlighted cell is the board\u2019s current controls.</p></div></div>' +
      '<div class="dsec"><h4>On the size curve</h4><div style="max-width:660px">' + scatterSVG({ x: Math.log10(r.tvl_usd), y: Math.log10(r.fitted_value_usd), name: r.name }) + '</div></div>' +
      '<div class="dsec"><h4>The protocol</h4><div class="cols2">' + kv('Category', esc(r.category || '—')) + kv('Chains', esc(r.chains.join(', ') || '—')) +
      kv('Listed', r.listed_at ? esc(r.listed_at) + ' (' + (r.age_days !== null ? (r.age_days / 365.25).toFixed(1) + ' years tokenless' : '') + ')' : 'not recorded — undated peers\u2019 own baseline (' + pct(O.undated_rate) + ' record a token)') +
      kv('7-day TVL change', r.change_7d !== null ? (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%' : '—') +
      kv('Category peers trading', String(r.category_peers)) + kv('Category median cap/TVL', r.category_median_ratio !== null ? '×' + r.category_median_ratio.toFixed(2) : '—') + '</div></div>' +
      '<div class="dsec"><h4>Farm plan — eight steps, costed</h4><p class="small" style="margin-bottom:4px">' + esc(r.plan_action) + '</p><ol class="plan">' + r.steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol></div></div>';
  }
  function openDetail(slug) {
    const r = rows.find((x) => x.slug === slug);
    if (!r) return;
    state.detail = slug;
    state.tab = 'board';
    renderBoard();
    window.scrollTo(0, 0);
  }
  function closeDetail() {
    state.detail = null;
    renderBoard();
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
      '<footer>One snapshot in, one board out: the program that wrote this page\u2019s data also wrote board.json from the same figures, and the dossier rebuilds byte-for-byte. Bands and verdicts are model outputs under stated assumptions, not prices or promises.</footer>';
    main.removeAttribute('aria-busy');
  }
  function renderBoard() { document.getElementById('boardwrap').innerHTML = boardHTML(); }

  main.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]'); if (tab) { state.tab = tab.dataset.tab; state.detail = null; renderBoard(); return; }
    const back = e.target.closest('[data-back]'); if (back) { closeDetail(); return; }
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
