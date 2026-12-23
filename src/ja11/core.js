// JadeAudio JA11 (firmware 2.20) protocol and EQ maths, from its firmware. No DOM access here.

export const VENDOR = 0x2972;
export const PRODUCTS = [0x0101, 0x0102];
export const REPORT = 2;
export const REPORT_SIZE = 20;
export const BANDS = 5;
export const SAMPLE_RATE = 192000; // the rate the firmware computes its filters at

export const CMD = { volume: 0x02, rate: 0x09, version: 0x0b, remote: 0x12, band: 0x15, preset: 0x16, preamp: 0x17, save: 0x19 };
export const OFF = 4;
export const USER = 3;
export const PRESETS = ["Vocal", "Classic", "Bass", "User", "EQ off"];
export const RATES = ["32", "44.1", "48", "88.2", "96", "176.4", "192", "352.8", "384", "705.6", "768"].map((r) => `${r} kHz`)
  .concat("DSD64", "DSD128", "DSD256", "DSD512");

// Codes 3 and 6 exist on other FiiO devices; the JA11 would run them as shelves.
export const TYPES = {
  PK: { code: 0, label: "Peak", gain: true },
  LS: { code: 1, label: "Low shelf", gain: true },
  HS: { code: 2, label: "High shelf", gain: true },
  LP: { code: 4, label: "Low-pass", gain: false },
  HP: { code: 5, label: "High-pass", gain: false },
};
const typeOf = (code) => Object.keys(TYPES).find((t) => TYPES[t].code === code) ?? "PK";

export const LIMITS = {
  freq: { min: 20, max: 20000, scale: 1 },
  gain: { min: -12, max: 12, scale: 10 },
  q: { min: 0.1, max: 10, scale: 100 },
  preamp: { min: -12, max: 12, scale: 2 }, // the firmware works in 0.5 dB steps
};

export function snap(field, value) {
  const { min, max, scale } = LIMITS[field];
  if (!Number.isFinite(value)) return null;
  return Math.round(Math.min(max, Math.max(min, value)) * scale) / scale + 0;
}

export function cleanBand(b) {
  const type = Object.hasOwn(TYPES, b?.type) ? b.type : "PK";
  const band = { type, freq: snap("freq", Number(b?.freq)), gain: snap("gain", Number(b?.gain ?? 0)), q: snap("q", Number(b?.q)) };
  if (band.freq === null || band.gain === null || band.q === null) throw new Error("A filter has a value that is not a number.");
  if (!TYPES[type].gain) band.gain = 0;
  return band;
}

export const flatBand = (i) => ({ type: "PK", freq: [60, 250, 1000, 4000, 10000][i], gain: 0, q: 1 });

export function cleanCurve(curve) {
  const bands = (curve?.bands ?? []).slice(0, BANDS).map(cleanBand);
  while (bands.length < BANDS) bands.push(flatBand(bands.length));
  return { preamp: snap("preamp", Number(curve?.preamp ?? 0)) ?? 0, bands };
}

const pk = (gain, freq, q) => ({ type: "PK", freq, gain, q });
// The presets stored in the V2.2 firmware image.
export const FACTORY = [
  [pk(-1.9, 40, 1), pk(-4.9, 180, 0.6), pk(5, 600, 0.7), pk(6, 2200, 0.6), pk(-2.9, 7000, 1)],
  [pk(-4.9, 230, 1), pk(2.5, 80, 1), pk(2.5, 2500, 1), pk(-2.9, 6000, 1), pk(0, 8000, 1.5)],
  [pk(3, 32, 1), pk(3.5, 64, 1), pk(2.5, 100, 1), pk(2.5, 2500, 1), pk(-2.9, 6000, 1)],
];

// ---- Packets (report 2, without the report id) ----

const frame = (head, cmd, data) => {
  const out = new Uint8Array(REPORT_SIZE);
  out.set([...head, 0, 0, cmd, data.length, ...data, 0, 0xee]);
  return out;
};
const be16 = (v) => [(v >> 8) & 0xff, v & 0xff];

export const readPacket = (cmd, data = []) => frame([0xbb, 0x0b], cmd, data);
export const writePacket = (cmd, data) => frame([0xaa, 0x0a], cmd, data);
export const bandData = (i, b) => [i, ...be16(Math.round(b.gain * 10)), ...be16(b.freq), ...be16(Math.round(b.q * 100)), TYPES[b.type].code];
export const preampData = (db) => be16(Math.round(db * 10));

const s16 = (hi, lo) => ((hi << 8 | lo) << 16) >> 16;

export function parseReply(bytes) {
  if (bytes[0] !== 0xbb || bytes[1] !== 0x0b || bytes.length < 6 + bytes[5]) return null;
  return { cmd: bytes[4], data: bytes.slice(6, 6 + bytes[5]) };
}
export const parseBand = (d) => ({ type: typeOf(d[7]), gain: s16(d[1], d[2]) / 10, freq: d[3] << 8 | d[4], q: (d[5] << 8 | d[6]) / 100 });
export const parsePreamp = (d) => s16(d[0], d[1]) / 10;

// ---- EQ registers (report 4b) ----

// Command 15 writes a band as two registers, and each one makes the firmware reload all five filters, which is heard
// as a burst of clicks. A register index with HOLD added reaches the same memory but skips the reload.
export const REG_REPORT = 0x4b;
export const HOLD = 0x40000000;
const REG_EQ = 0x24, REG_BANDS = 0x26, REG_TYPES = { PK: 0, LP: 1, HP: 2, LS: 3, HS: 4 };
export const EQ_REGS = [REG_EQ, ...Array.from({ length: BANDS * 2 }, (_, i) => REG_BANDS + i)];
export const eqEnabled = (regs) => (regs[0] & 1) === 1;

export function regPacket(op, index, value = 0) {
  const out = new Uint8Array(10), view = new DataView(out.buffer);
  view.setUint32(0, index, true);
  out[4] = op.charCodeAt(0);
  view.setUint32(6, value, true);
  return out;
}
export const parseReg = (view) => ({ op: String.fromCharCode(view.getUint8(4)), index: view.getUint32(0, true), value: view.getUint32(6, true) });
export const bandRegs = (i, b) => [
  [REG_BANDS + i * 2, ((b.freq << 16) | (Math.round(b.gain * 10) & 0xffff)) >>> 0],
  [REG_BANDS + i * 2 + 1, ((REG_TYPES[b.type] << 16) | Math.round(b.q * 1000)) >>> 0],
];
export const parseRegs = (regs) => Array.from({ length: BANDS }, (_, i) => {
  const [a, b] = regs.slice(1 + i * 2);
  return { type: Object.keys(REG_TYPES).find((t) => REG_TYPES[t] === b >>> 16) ?? "PK", gain: (a << 16 >> 16) / 10, freq: a >>> 16, q: (b & 0xffff) / 1000 };
});

// ---- Response ----

export function design(b, fs = SAMPLE_RATE) {
  const w = 2 * Math.PI * b.freq / fs, cos = Math.cos(w), alpha = Math.sin(w) / (2 * b.q), A = 10 ** (b.gain / 40);
  let n, d;
  if (b.type === "PK") {
    n = [1 + alpha * A, -2 * cos, 1 - alpha * A];
    d = [1 + alpha / A, -2 * cos, 1 - alpha / A];
  } else if (b.type === "LP" || b.type === "HP") {
    const s = b.type === "LP" ? 1 : -1, k = 1 - s * cos;
    n = [k / 2, s * k, k / 2];
    d = [1 + alpha, -2 * cos, 1 - alpha];
  } else {
    const s = b.type === "LS" ? 1 : -1, r = 2 * Math.sqrt(A) * alpha, p = A + 1, m = A - 1;
    n = [A * (p - s * m * cos + r), s * 2 * A * (m - s * p * cos), A * (p - s * m * cos - r)];
    d = [p + s * m * cos + r, -s * 2 * (m + s * p * cos), p + s * m * cos - r];
  }
  return { n, d };
}

const power = ([a, b, c], cw, c2w) => a * a + b * b + c * c + 2 * (a * b + b * c) * cw + 2 * a * c * c2w;

export function response(bands, freqs, fs = SAMPLE_RATE) {
  const filters = bands.map((b) => design(b, fs));
  return freqs.map((f) => {
    const w = 2 * Math.PI * f / fs, cw = Math.cos(w), c2w = Math.cos(2 * w);
    return filters.reduce((db, { n, d }) => db + 10 * Math.log10(Math.max(power(n, cw, c2w), 1e-14) / Math.max(power(d, cw, c2w), 1e-14)), 0);
  });
}

export const logFreqs = (points) => Array.from({ length: points + 1 }, (_, i) => 20 * 1000 ** (i / points));
const PEAK_FREQS = logFreqs(480);
export const peakGain = (bands) => Math.max(0, ...response(bands, PEAK_FREQS));

// ---- Level ----

// dB the firmware takes off each preset's level, relative to EQ off. Only User follows the preamp.
const FIXED_CUT = [6, 0.5, 4.5];
export function presetCut(preset, preamp) {
  if (preset === OFF) return 0;
  if (preset !== USER) return FIXED_CUT[preset];
  return Math.max(0, 23 + Math.trunc(Math.round(preamp * 10) / -5)) / 2;
}

// The highest preamp that keeps the curve's peak at or below full scale.
export function autoPreamp(bands) {
  const steps = Math.ceil(peakGain(bands) * 2 - 1e-6);
  return snap("preamp", (23 - steps) / 2);
}

// Loudness change of a curve in dB, for pink noise with the K-weighting of ITU-R BS.1770 (approximated).
const LOUD_FREQS = logFreqs(120);
const LOUD_WEIGHT = LOUD_FREQS.map((f) => (f ** 4 / (f ** 2 + 38 ** 2) ** 2) * (1 + 1.5 * f ** 4 / (f ** 4 + 1500 ** 4)));
export function loudness(bands) {
  const eq = response(bands, LOUD_FREQS);
  const total = LOUD_WEIGHT.reduce((s, w) => s + w);
  return 10 * Math.log10(LOUD_WEIGHT.reduce((s, w, i) => s + w * 10 ** (eq[i] / 10), 0) / total);
}

// No EQ, at the loudness the curve has. For the User preset.
export const flatVersion = (curve) => ({
  preamp: snap("preamp", curve.preamp + loudness(curve.bands)),
  bands: curve.bands.map((b) => ({ ...b, type: TYPES[b.type].gain ? b.type : "PK", gain: 0 })),
});

// ---- Text and links ----

const EAPO = { PK: "PK", LS: "LSC", HS: "HSC", LP: "LPQ", HP: "HPQ" };
const EAPO_IN = { PK: "PK", PEQ: "PK", LS: "LS", LSC: "LS", LSQ: "LS", HS: "HS", HSC: "HS", HSQ: "HS", LP: "LP", LPQ: "LP", HP: "HP", HPQ: "HP" };

// Equalizer APO text, as AutoEq and squig.link export it. Returns every filter found and those it could not read.
export function parseText(text) {
  const bands = [], skipped = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*filter\s*\d*\s*:\s*(on|off)\s+([a-z]+)\b(.*)$/i.exec(line);
    if (!m || /off/i.test(m[1]) || /^none$/i.test(m[2])) continue;
    const num = (re) => { const v = re.exec(m[3]); return v ? Number(v[1]) : undefined; };
    const type = EAPO_IN[m[2].toUpperCase()], freq = num(/\bfc\s+([\d.]+)/i);
    if (!type || !freq) { skipped.push(line.trim()); continue; }
    bands.push(cleanBand({ type, freq, gain: num(/\bgain\s+([-+]?[\d.]+)/i) ?? 0, q: num(/\bq\s+([\d.]+)/i) ?? 0.71 }));
  }
  return { bands, skipped };
}

// Keeps the filters that change the sound the most: passes first, then by gain and width.
export function strongest(bands) {
  const weight = (b) => TYPES[b.type].gain ? Math.abs(b.gain) / (b.type === "PK" ? Math.sqrt(b.q) : 0.7) : Infinity;
  return bands.map((b, i) => ({ b, i, w: weight(b) })).sort((x, y) => (x.w === y.w ? x.i - y.i : y.w - x.w)).slice(0, BANDS)
    .sort((x, y) => x.b.freq - y.b.freq).map((x) => x.b);
}

export function toText(curve) {
  return [`Preamp: ${(-Math.ceil(peakGain(curve.bands) * 10 - 1e-6) / 10 + 0).toFixed(1)} dB`, ...curve.bands.map((b, i) =>
    `Filter ${i + 1}: ON ${EAPO[b.type]} Fc ${b.freq} Hz${TYPES[b.type].gain ? ` Gain ${b.gain.toFixed(1)} dB` : ""} Q ${b.q.toFixed(2)}`)].join("\n");
}

// Share link payload: 1~name~preamp~TYPE,freq,gain,q~...
export const encodeLink = (name, curve) =>
  ["1", encodeURIComponent(name).replaceAll("~", "%7E"), curve.preamp, ...curve.bands.map((b) => [b.type, b.freq, b.gain, b.q].join(","))].join("~");

export function decodeLink(payload) {
  const [version, name, preamp, ...bands] = payload.split("~");
  if (version !== "1") throw new Error("This link is from a different version of the page.");
  if (bands.length !== BANDS) throw new Error("This link is incomplete.");
  return {
    name: decodeURIComponent(name).slice(0, 60),
    curve: cleanCurve({ preamp: Number(preamp), bands: bands.map((s) => { const [type, freq, gain, q] = s.split(","); return { type, freq: Number(freq), gain: Number(gain), q: Number(q) }; }) }),
  };
}
