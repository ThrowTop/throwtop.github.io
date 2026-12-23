import { BANDS, LIMITS, cleanBand, logFreqs, response } from "./core.js";

// Measurements and their matching targets come from AutoEq (MIT), read straight from GitHub.
const ROOT = "https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/";

// AutoEq lists crinacle's measurements but does not publish their data.
export function parseIndex(text) {
  const list = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^- \[(.+)\]\(\.\/(.+)\) by (.+)$/.exec(line);
    if (m && !m[2].startsWith("crinacle/")) list.push({ name: m[1], path: m[2], source: m[3] });
  }
  return list;
}

// prefer: a source to list first.
export function search(list, query, prefer = "", limit = 40) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return list.filter(({ name, source }) => { const text = `${name} ${source}`.toLowerCase(); return words.every((w) => text.includes(w)); })
    .sort((a, b) => (b.source === prefer) - (a.source === prefer) || a.name.length - b.name.length).slice(0, limit);
}

// Returns [frequency, measured dB, target dB] rows.
export function parseCsv(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(","));
  const col = (name) => head.indexOf(name);
  const f = col("frequency"), level = col("smoothed") >= 0 ? col("smoothed") : col("raw"), target = col("target");
  if (f < 0 || level < 0 || target < 0) throw new Error("This measurement has no target to compare with.");
  const points = rows.map((r) => [f, level, target].map((c) => (r[c] ? Number(r[c]) : NaN))).filter((p) => p[0] > 0 && p.every(Number.isFinite));
  if (points.length < 20) throw new Error("This measurement is empty.");
  return points;
}

// [frequency, dB] pairs: how far a headphone is from its target, or from how another headphone measures.
export function gap(points, like) {
  if (!like) return points.map(([f, level, target]) => [f, level - target]);
  const other = resample(like, points.map(([f]) => f));
  return points.map(([f, level], i) => [f, level - other[i]]);
}

async function get(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}.`);
  return reply.text();
}
export const loadIndex = async () => parseIndex(await get(`${ROOT}INDEX.md`));
export const loadMeasurement = async ({ path }) => parseCsv(await get(`${ROOT}${path}/${path.split("/").pop()}.csv`));
export const pageUrl = ({ path }) => `https://github.com/jaakkopasanen/AutoEq/tree/master/results/${path}`;

export function resample(points, freqs) {
  let i = 0;
  return freqs.map((f) => {
    while (i < points.length - 2 && points[i + 1][0] < f) i++;
    const [x0, y0] = points[i], [x1, y1] = points[i + 1];
    const t = Math.min(1, Math.max(0, Math.log(f / x0) / Math.log(x1 / x0)));
    return y0 + (y1 - y0) * t;
  });
}

// ---- Fit ----

const GRID = logFreqs(150);
// Ear canals differ most in the treble, so it counts less and less above 8 kHz.
const WEIGHT = GRID.map((f) => (f <= 8000 ? 1 : Math.max(0, 1 - Math.log2(f / 8000) / 1.1)));
const TOTAL = WEIGHT.reduce((a, b) => a + b);
const mean = (v) => v.reduce((sum, x, i) => sum + x * WEIGHT[i], 0) / TOTAL;
const rms = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };

// How far a line sits from the target overall: overall level does not count as a difference.
export const level = (points, bands) => { const eq = response(bands, GRID); return mean(resample(points, GRID).map((x, i) => x + eq[i])); };
export const distance = (points, bands) => { const eq = response(bands, GRID); return rms(resample(points, GRID).map((x, i) => x + eq[i])); };

const LOW = [Math.log(20), -12, Math.log(0.3)], HIGH = [Math.log(12000), 6, Math.log(3)], STEP = [0.01, 0.05, 0.01];
const MAX_FILL = 6;
const PENALTY = 0.05; // keeps bands from fighting each other with large gains
const toBand = (type, p) => ({ type, freq: Math.exp(p[0]), gain: p[1], q: Math.exp(p[2]) });
const curveOf = (type, p) => response([toBand(type, p)], GRID);

function solve(a, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) {
      const k = a[r][i] / a[i][i];
      for (let c = i; c < n; c++) a[r][c] -= k * a[i][c];
      b[r] -= k * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= a[i][c] * b[c];
    b[i] /= a[i][i];
  }
  return b;
}

// Damped least squares over every band's frequency, gain and Q together.
function refine(error, types, start, rounds) {
  let params = start.map((p) => [...p]), curves = params.map((p, i) => curveOf(types[i], p)), damping = 0.1;
  const residual = (cs) => {
    const sum = error.map((e, k) => cs.reduce((s, c) => s + c[k], e)), m = mean(sum);
    return sum.map((x, k) => (x - m) * Math.sqrt(WEIGHT[k]));
  };
  const cost = (r, ps) => r.reduce((s, x) => s + x * x, 0) + PENALTY * ps.reduce((s, p) => s + p[1] ** 2, 0);
  let r = residual(curves), best = cost(r, params);
  for (let round = 0; round < rounds; round++) {
    const columns = [];
    params.forEach((p, b) => p.forEach((_, j) => {
      const q = [...p]; q[j] += STEP[j];
      const d = curveOf(types[b], q).map((x, k) => (x - curves[b][k]) / STEP[j]), m = mean(d);
      columns.push(d.map((x, k) => (x - m) * Math.sqrt(WEIGHT[k])));
    }));
    const normal = columns.map((x) => columns.map((y) => x.reduce((s, v, k) => s + v * y[k], 0)));
    const slope = columns.map((x, i) => -x.reduce((s, v, k) => s + v * r[k], 0) - (i % 3 === 1 ? PENALTY * params[(i - 1) / 3][1] : 0));
    let improved = false;
    for (let attempt = 0; attempt < 6 && !improved; attempt++) {
      const step = solve(normal.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damping) + 0.02 : v))), [...slope]);
      const next = params.map((p, b) => p.map((v, j) => Math.min(HIGH[j], Math.max(LOW[j], v + step[b * 3 + j]))));
      const nextCurves = next.map((p, i) => curveOf(types[i], p)), nextR = residual(nextCurves), nextCost = cost(nextR, next);
      if (nextCost < best) {
        improved = true;
        if (best - nextCost < best * 1e-5) round = rounds;
        [params, curves, r, best] = [next, nextCurves, nextR, nextCost];
        damping = Math.max(1e-4, damping / 4);
      } else damping *= 5;
    }
    if (!improved) break;
  }
  return { types, params, cost: best };
}

// The five bands that bring a measurement closest to its target.
export function fit(points) {
  // Deep, narrow dips are usually cancellations that no boost can fill, so only part of them is corrected.
  const full = resample(points, GRID), floor = mean(full) - MAX_FILL, error = full.map((x) => Math.max(x, floor)), results = [];
  for (const shelves of [[], ["LS"], ["HS"], ["LS", "HS"]]) {
    const types = [...shelves], params = shelves.map((t) => [Math.log(t === "LS" ? 100 : 8000), 0, Math.log(0.7)]);
    let state = types.length ? refine(error, types, params, 12) : { types, params };
    while (state.types.length < BANDS) {
      // Put the next peak where the widest remaining bump is.
      const sum = error.map((e, k) => state.params.reduce((s, p, i) => s + response([toBand(state.types[i], p)], [GRID[k]])[0], e)), m = mean(sum);
      let at = 0, size = 0;
      for (let k = 4; k < GRID.length - 4; k++) {
        const v = sum.slice(k - 4, k + 5).reduce((s, x) => s + x - m, 0) / 9 * WEIGHT[k];
        if (Math.abs(v) > Math.abs(size)) { size = v; at = k; }
      }
      state = refine(error, [...state.types, "PK"], [...state.params, [Math.min(HIGH[0], Math.log(GRID[at])), Math.max(LOW[1], Math.min(HIGH[1], -size)), 0]], 12);
    }
    results.push(refine(error, state.types, state.params, 60));
  }
  const best = results.sort((a, b) => a.cost - b.cost)[0];
  return best.params.map((p, i) => toBand(best.types[i], p)).map((b) => cleanBand({ ...b, freq: Math.max(LIMITS.freq.min, b.freq) })).sort((a, b) => a.freq - b.freq);
}
