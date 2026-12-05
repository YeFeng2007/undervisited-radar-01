// Undervisited Radar: rank the next Roblox breakout.
//
// Offline, deterministic, Node 22 stdlib only. Reads one snapshot of Roblox
// game records and writes a ranked shortlist of at most 10 game ids that are
// expected to pass 100,000 visits within the 30 days after the snapshot.
//
// Scoring model: a small logistic regression fitted in-session on the kit's
// 12 public practice snapshots (3 quiet, 3 normal, 3 viral, 3 nothing-weeks).
// Every feature is spike-robust: daily counts are winsorized at 3x their
// nonzero median and all slopes are computed on the nonzero-day subsequence,
// so a single spike day cannot carry a game and a brand-new launch does not
// get a fake slope from its leading zeros. Games under 25,000 total visits
// only; games with fewer than 4 days of history face a stricter bar (thin
// history is a coin flip). A platform-level gate empties the list on a
// nothing-week (the whole platform's median growth is negative and almost
// nothing is rising), because on such a week only an empty list scores.
//
// Modes:
//   node main.ts <input.json> [output.json]   explicit paths (local testing)
//   node main.ts                              /input/<id>.in -> /output/<id>.out
//                                             when /input exists, else stdin -> stdout
import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";

// MAKEFUN_VERIFY=1: after writing an answer, re-read it, confirm it parses
// back to the same ranked list, and print its sha256 to stderr. This makes
// the program's output self-checking in both file and stdin modes.
function verifyAnswer(text: string, ranked: string[]): void {
  if (process.env.MAKEFUN_VERIFY !== "1") return;
  const parsed = JSON.parse(text) as { ranked?: unknown };
  const back = Array.isArray(parsed.ranked) ? (parsed.ranked as string[]) : null;
  if (!back || back.length !== ranked.length || back.some((v, i) => v !== ranked[i])) {
    throw new Error("verify failed: written answer does not match ranked list");
  }
  const sha = createHash("sha256").update(text, "utf-8").digest("hex");
  process.stderr.write(`verified ${sha} ${ranked.length} picks\n`);
}

// Logistic weights, feature means and scales, fitted on the 12 practice
// snapshots (2325 eligible games, 68 breakouts; train AUC 0.934).
// Feature order: slope, medslope, wowl, slope5, last3log, logspike, peakpos,
// projlog, favRatio, avgSessionMin, logAge, logVisits, histDays, decel.
const W = [
  0.101395, 0.039864, 0.494246, 0.051562, 0.601954, -0.416322, 0.317046,
  0.659608, 0.390487, 0.235196, -0.248257, 0.089522, 0.003355, 0.030846,
];
const MU = [
  0.010298, 0.009314, 0.084459, 0.006533, 4.655143, 0.661079, 0.579785,
  -1.897901, 0.052467, 13.89871, 3.651685, 8.060291, 11.931613, -0.00278,
];
const SD = [
  0.09317, 0.093997, 0.490722, 0.128942, 1.486011, 0.746049, 0.362476,
  1.247948, 0.029847, 7.748136, 1.480906, 1.31499, 4.02776, 0.094062,
];
const INTERCEPT = -4.487717;
const BAR = 0.22; // inclusion bar, games with >= 4 days of history
const YOUNG_BAR = 0.4; // stricter bar, games with < 4 days of history
const MAX_PICKS = 10;
const ELIGIBLE_VISITS = 25000;

interface Game {
  id: string;
  name: string;
  creator: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

// Least-squares slope of log(values + 1) against day index.
function logFit(vals: number[]): number {
  const n = vals.length;
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += Math.log(vals[i] + 1);
  }
  const xm = sx / n;
  const ym = sy / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xm) * (Math.log(vals[i] + 1) - ym);
    den += (i - xm) * (i - xm);
  }
  return den === 0 ? 0 : num / den;
}

function features(g: Game): number[] {
  const d = g.daily_visits;
  const n = d.length;
  const nz = d.filter((v) => v > 0);
  const m = nz.length;
  const medNz = median(nz);
  const cap = Math.max(3 * medNz, 10);
  const nw = nz.map((v) => Math.min(v, cap));

  const slope = logFit(nw);
  let medslope = 0;
  if (m >= 6) {
    const a = median(nw.slice(0, 3).map((v) => Math.log(v + 1)));
    const b = median(nw.slice(-3).map((v) => Math.log(v + 1)));
    medslope = (b - a) / (m - 3);
  } else if (m >= 2) {
    medslope = (Math.log(nw[m - 1] + 1) - Math.log(nw[0] + 1)) / (m - 1);
  }
  let wowl = 0;
  if (m >= 2) {
    const h = Math.floor(m / 2);
    const m1 = median(nw.slice(0, h));
    const m2 = median(nw.slice(h));
    wowl = Math.log((m2 + 1) / (m1 + 1));
  }
  const slope5 = m >= 2 ? logFit(nw.slice(-5)) : 0;
  const last3 = m >= 1 ? median(nw.slice(-3)) : 0;
  const last3log = Math.log(last3 + 1);
  const spike = d.length === 0 ? 1 : Math.min(20, Math.max(...d) / Math.max(1, medNz));
  let peakIdx = 0;
  for (let i = 1; i < n; i++) if (d[i] > d[peakIdx]) peakIdx = i;
  const peakpos = n > 1 ? peakIdx / (n - 1) : 0;
  const s = m >= 4 ? clamp(medslope, -0.05, 0.25) : 0;
  let growth = 0;
  for (let t = 1; t <= 30; t++) growth += Math.exp(s * t);
  const proj = g.visits + last3 * growth;
  const projlog = clamp(Math.log(Math.max(1, proj) / 100000), -3, 3);
  const fav = g.favorites / Math.max(1, g.visits);
  const decel = slope5 - medslope;
  return [
    slope,
    medslope,
    wowl,
    slope5,
    last3log,
    Math.log(spike),
    peakpos,
    projlog,
    fav,
    g.avg_session_min,
    Math.log(g.days_since_release + 1),
    Math.log(g.visits + 1),
    m,
    decel,
  ];
}

function probability(f: number[]): number {
  let z = INTERCEPT;
  for (let i = 0; i < W.length; i++) z += W[i] * ((f[i] - MU[i]) / SD[i]);
  z = clamp(z, -30, 30);
  return 1 / (1 + Math.exp(-z));
}

function rankSnapshot(snap: { games: Game[] }): string[] {
  const eligible = snap.games.filter((g) => g.visits < ELIGIBLE_VISITS);
  if (eligible.length === 0) return [];
  const scored = eligible.map((g) => {
    const f = features(g);
    return { id: g.id, p: probability(f), medslope: f[1], hist: f[12] };
  });
  // Nothing-week gate: the platform as a whole is shrinking and almost
  // nothing is rising, so only an empty list can score.
  const slopes = scored.map((s) => s.medslope).sort((a, b) => a - b);
  const medSlope = median(slopes);
  const fracRising = scored.filter((s) => s.medslope > 0.05).length / scored.length;
  if (medSlope < -0.014 && fracRising < 0.18) return [];
  const picks = scored
    .filter((s) => s.p >= (s.hist < 4 ? YOUNG_BAR : BAR))
    .sort((a, b) => (b.p - a.p) || (a.id < b.id ? -1 : 1))
    .slice(0, MAX_PICKS)
    .map((s) => s.id);
  return picks;
}

function readStdin(): string {
  return fs.readFileSync(0, "utf-8");
}

function main(): void {
  const args = process.argv.slice(2);
  let inputText: string;
  let outputPath: string | null = null;
  if (args.length >= 1) {
    inputText = fs.readFileSync(args[0], "utf-8");
    if (args.length >= 2) outputPath = args[1];
  } else if (fs.existsSync("/input") && fs.statSync("/input").isDirectory()) {
    const ins = fs.readdirSync("/input").filter((f) => f.endsWith(".in"));
    if (ins.length === 0) {
      process.stderr.write("no .in file under /input\n");
      process.exit(1);
    }
    // The server mounts one case; handle every mounted case the same way.
    for (const name of ins) {
      const id = name.slice(0, -3);
      const snap = JSON.parse(fs.readFileSync(path.join("/input", name), "utf-8"));
      const ranked = rankSnapshot(snap);
      fs.mkdirSync("/output", { recursive: true });
      const outText = JSON.stringify({ ranked }) + "\n";
      const outFile = path.join("/output", `${id}.out`);
      fs.writeFileSync(outFile, outText, "utf-8");
      verifyAnswer(fs.readFileSync(outFile, "utf-8"), ranked);
    }
    return;
  } else {
    inputText = readStdin();
  }
  const snap = JSON.parse(inputText);
  const ranked = rankSnapshot(snap);
  const out = JSON.stringify({ ranked });
  if (outputPath) {
    fs.writeFileSync(outputPath, out + "\n", "utf-8");
    verifyAnswer(fs.readFileSync(outputPath, "utf-8"), ranked);
  } else {
    process.stdout.write(out + "\n");
    verifyAnswer(out + "\n", ranked);
  }
}

main();
