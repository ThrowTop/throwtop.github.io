import { runUntilIdle } from "../idle-loop.js";

const POINTS = 170;
const ROWS = 30;
const FAR = [96, 38, 92], NEAR = [255, 92, 46];

const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
function noise(x, seed) {
  const i = Math.floor(x), t = x - i, s = t * t * (3 - 2 * t);
  return hash(i + seed) * (1 - s) + hash(i + 1 + seed) * s;
}

// One height profile per row: a few tall peaks with rough detail, quiet towards the ends.
function profile(id) {
  const heights = new Float32Array(POINTS + 1), seed = (id % 4096) * 53.7;
  for (let i = 0; i <= POINTS; i++) {
    const u = i / POINTS, middle = Math.exp(-(((u - 0.5) / 0.4) ** 6));
    const peaks = noise(u * 11, seed) ** 3, detail = noise(u * 38, seed + 900), grit = noise(u * 95, seed + 1700) - 0.5;
    heights[i] = middle * (peaks * (0.75 + detail * 0.6) + detail * 0.1 + grit * 0.09) + grit * 0.02;
  }
  return heights;
}

// Ridge lines coming towards the viewer. The returned function takes the EQ in dB, bass on the left.
export function setupRidges(canvas) {
  const context = canvas.getContext("2d"), reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const current = new Float32Array(POINTS + 1).fill(1), target = new Float32Array(POINTS + 1).fill(1);
  const rows = new Map();
  let width = 0, height = 0, clock = 0;

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    width = innerWidth; height = innerHeight;
    canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    const horizon = height * 0.13, travel = clock * 0.00016, first = Math.floor(travel), part = travel - first;
    const haze = context.createRadialGradient(width / 2, horizon, 0, width / 2, horizon, Math.max(width * 0.5, 320));
    haze.addColorStop(0, "rgba(255, 92, 46, 0.13)");
    haze.addColorStop(0.5, "rgba(150, 45, 90, 0.05)");
    haze.addColorStop(1, "rgba(96, 38, 92, 0)");
    context.fillStyle = haze;
    context.fillRect(0, 0, width, height);
    for (const id of rows.keys()) if (id > first + ROWS || id < first) rows.delete(id);

    context.lineJoin = "round";
    for (let k = ROWS; k >= 0; k--) {
      const id = first + k, depth = 1 - (k - part) / ROWS; // 0 at the horizon, 1 nearest
      if (depth <= 0) continue;
      if (!rows.has(id)) rows.set(id, profile(id));
      const heights = rows.get(id), near = depth ** 2.1;
      const base = horizon + (height * 1.12 - horizon) * near, span = width * (0.55 + 0.95 * near), left = (width - span) / 2;
      const tall = Math.min(height * 0.34, 300) * (0.13 + 0.87 * near), breath = 0.85 + 0.15 * Math.sin(clock * 0.0007 + id * 1.9);
      const line = new Path2D();
      for (let i = 0; i <= POINTS; i++) {
        const x = left + span * i / POINTS, y = base - tall * heights[i] * breath * current[i];
        if (i) line.lineTo(x, y); else line.moveTo(x, y);
      }
      // Each ridge covers the ones behind it, as on the record sleeve.
      const body = new Path2D(line);
      body.lineTo(width, base); body.lineTo(width, height); body.lineTo(0, height); body.lineTo(0, base); body.closePath();
      context.fillStyle = "#0b0b0a";
      context.fill(body);

      const mix = Math.min(1, near * 1.5), rgb = FAR.map((v, i) => Math.round(v + (NEAR[i] - v) * mix)).join(",");
      const alpha = Math.min(1, depth * 5) * (0.3 + 0.4 * hash(id * 3.1)) * (1 - 0.25 * near);
      const stroke = (a) => {
        const fade = context.createLinearGradient(left, 0, left + span, 0);
        fade.addColorStop(0, `rgba(${rgb},0)`);
        fade.addColorStop(0.18, `rgba(${rgb},${a})`);
        fade.addColorStop(0.82, `rgba(${rgb},${a})`);
        fade.addColorStop(1, `rgba(${rgb},0)`);
        return fade;
      };
      context.strokeStyle = stroke(alpha * 0.16);
      context.lineWidth = 3 + 5 * near;
      context.stroke(line);
      context.strokeStyle = stroke(alpha);
      context.lineWidth = 0.7 + 0.8 * near;
      context.stroke(line);
    }
  }

  function frame(time, delta) {
    clock = time;
    const ease = 1 - Math.exp(-delta / 220);
    for (let i = 0; i <= POINTS; i++) current[i] += (target[i] - current[i]) * ease;
    draw();
  }

  resize();
  let wake = () => { current.set(target); draw(); };
  addEventListener("resize", () => { resize(); if (reduced) wake(); });
  if (reduced) wake(); else wake = runUntilIdle(frame);

  return (dbs) => {
    let changed = false;
    for (let i = 0; i <= POINTS; i++) {
      const v = 10 ** (dbs[Math.round(i / POINTS * (dbs.length - 1))] / 14);
      if (Math.abs(v - target[i]) > 1e-4) changed = true;
      target[i] = v;
    }
    if (changed) wake();
  };
}
