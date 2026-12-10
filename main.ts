// Token Radar — the radar-9 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores every
// pre-token protocol with the model in lib/model.ts, writes the ranked board to /output/board.json, and
// copies this repository's dashboard/ and screenshots/ to /output. Last, it writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// The settled model in one paragraph. The value half is unchanged since radar-7; radar-9
// rebuilds the judged page around the model and re-priors one odds coefficient (below). It is a
// plain least-squares log-log size curve on the snapshot's 94 hygienic priced peers (bridge,
// exchange, wrapped and liquid-staking regimes excluded) — the Huber-robust fit is gone, because
// a robust loss wrecks the band calibration the bands are priced from. Candidate terms — a
// shrunk category multiple, growth, age, chain count, a size bend, ridge penalties at λ=4 and
// λ=64, a placebo — face a sterner admission rule: a term is kept only if it improves both of
// two deterministic 5-fold cross-validations and worsens neither walk-forward. Only the size
// curve survives it: log10 cap = 3.91 + 0.405 (±0.12) × log10 TVL, ×0.14 of TVL at $100M, pooled
// walk-forward miss ×2.05 (single split ×2.62, against ×4.17 for the kit starter's unfitted
// 0.25×TVL rule on the same split and ×4.46 across all peers). The bands are normalized
// conformal with split Student-t tails: leave-one-out residuals scaled by a fitted per-protocol
// scale model, conformal quantiles on the scaled residuals, each tail widened by its own t fit
// (df 15 below the fit, 5.5 above) — pooled walk-forward coverage 54% / 74% against the stated
// 50 / 80, at a mean P10–P90 width of 2.16 dex. The odds half is the launch-age record of the
// 518 dated peers — the share recording a token rises with tokenless age — repriced by six
// multipliers admitted under the fold discipline (size +0.41, growth −1.00, category share
// +0.67, an off-list parent step-down −2.35, brand size +0.24, a tokened sibling +1.96; folds
// AUC 0.864 / 0.874, Brier 0.144 / 0.140). The category-share coefficient is fitted under a
// stronger prior than the rest (ridge 32 against 1.0): its feature is itself an estimate from
// thin per-category cells, and a forensic study of the field's leading entry put the
// unpenalised coefficient on trial across the penalty path 1 / 8 / 16 / 32 / 64 — the
// penalised fit beats it on both folds, leave-one-out, both 5-fold cross-validations and
// every walk-forward shape, with 16 and 32 on a plateau (REPORT §15). The odds half faced the recipe's governance question
// head-on: the snapshot's ten fields carry no governance signal beyond a name/category marker
// covering 3 of the 518 peers, tried under the same discipline and not kept — pooled
// walk-forward stands at Brier 0.179, AUC 0.813, the newest fifth at 0.128 / 0.914. The board's
// implied value is still fitted value × odds. Every row carries its conformal band, the rank
// range that band implies, and a farm verdict whose T-bill carry is charged to the priced
// position — the expected drop itself — not to the deposit and not to the protocol's whole TVL,
// costed in eight steps per row: 16 rows read FARM NOW at the stated assumptions. The odds
// model is additionally fitted with the category-share term struck from its candidate list, the
// selection rerun from scratch, and both variants' validation scores and board top-tens are
// carried in the dashboard's data: the variant loses on both folds and both walk-forwards to
// the shipped, penalised fit, so the shipped model keeps the term, and the dashboard names
// the row it still costs — Steakhouse Financial, #4 at 32% where the record and the other
// multipliers alone would read 69% (under the unpenalised fit it sat at #20 on 17%). The
// board holds 198 rows — every pre-token protocol that is not a wrapped, staked, bridged or
// exchange product — so the 40-protocol watchlist is the floor of the board, not its ceiling.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which this program writes from the same board, so the
// page and board.json carry the same numbers by construction.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.accounting.tokened} record a token, ${radar.accounting.set_aside} pre-token set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
