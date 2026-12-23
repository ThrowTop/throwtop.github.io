import "../styles.css";
import "./ja11.css";
import * as c from "./core.js";
import { Device, supported } from "./device.js";
import * as m from "./measure.js";
import { setupRidges } from "./ridges.js";

const $ = (id) => document.getElementById(id);
const clone = structuredClone;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let device = null, preset = c.USER, version = "", rate = "", restarting = false;
let curve = loadDraft();      // what the editor shows
let baseline = null;          // the active preset before this page changed it
let baselines = new Map();    // the same for every preset visited since connecting
let loading = false, attaching = false, restartTimer = 0;
let edited = new Set();       // presets changed on the DAC since the last save
let startPreset = null;
let selected = 0;
let flat = false;             // A/B: the DAC plays the flat version while the editor keeps the curve
let measurement = null, like = null; // { name, source, path, points }: your headphone, and one to sound like
let away = null;              // [frequency, dB] your headphone is from its goal
const shapeRidges = setupRidges($("ridges"));

// ---- Storage ----

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function loadDraft() {
  try { return c.cleanCurve(readJson("ja11-draft", {})); } catch { return c.cleanCurve({}); }
}
const loadLibrary = () => {
  const list = readJson("ja11-library", []);
  return Array.isArray(list) ? list.filter((x) => typeof x?.name === "string" && x.curve) : [];
};
function storeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const message = (text) => { $("message").textContent = text; };
const notice = (text) => { $("notice").textContent = text; $("notice").hidden = !text; };

// ---- Sending edits: one pass at a time, always with the newest values ----

let sent = null, sending = null;
let quiet = false;            // bands go through the EQ registers, without the clicks of command 15
let stale = new Set();        // bands the DAC plays but would not save yet
function push() {
  if (!device || preset === c.OFF) return;
  sending ??= flush().catch(fail).finally(() => { sending = null; });
}
const wanted = () => (flat ? c.flatVersion(curve) : curve);
async function flush() {
  const writePreamp = async (value) => { await device.writePreamp(value); sent.preamp = value; };
  let unchecked = new Set();
  for (let busy = true; busy;) {
    busy = false;
    // Lower the level before the bands change and raise it after them, so nothing jumps up in between.
    if (wanted().preamp < sent.preamp) { await writePreamp(wanted().preamp); busy = true; }
    const changed = clone(wanted().bands).map((band, i) => [i, band]).filter(([i, band]) => !same(sent.bands[i], band));
    if (quiet && changed.length) {
      await device.loadBands(changed);
      for (const [i, band] of changed) { sent.bands[i] = band; stale.add(i); unchecked.add(i); }
      busy = true;
    } else for (const [i, band] of changed) {
      const got = await device.writeBand(i, band);
      if (!same(c.cleanBand(got), band)) throw new Error(`The DAC did not take band ${i + 1}.`);
      sent.bands[i] = band;
      busy = true;
    }
    if (!busy && wanted().preamp > sent.preamp) { await writePreamp(wanted().preamp); busy = true; }
    if (!busy && unchecked.size) {
      const regs = [...unchecked].flatMap((i) => c.bandRegs(i, sent.bands[i]));
      const got = await device.readRegisters(regs.map(([index]) => index));
      if (regs.some(([, value], i) => value !== got[i])) throw new Error("The DAC did not take the change.");
      unchecked = new Set();
      busy = true;
    }
  }
}
async function settle() {
  if (flat) { flat = false; push(); }
  while (sending) await sending;
}
// Gives the DAC its own copy of the bands, for saving and for switching presets.
async function store() {
  await settle();
  for (const i of [...stale]) {
    if (!device) return;
    await device.writeBand(i, sent.bands[i]);
    stale.delete(i);
  }
}

function fail(error) {
  if (!device || restarting) return;
  notice(`${error.message} Unplug the DAC and plug it back in, then connect again.`);
  disconnect();
}

// ---- Connection ----

async function attach(hid) {
  if (!hid || device || attaching) return;
  attaching = true;
  try {
    const next = await Device.open(hid);
    const [major, minor] = await next.read(c.CMD.version);
    const state = {
      preset: (await next.read(c.CMD.preset))[0], rate: (await next.read(c.CMD.rate))[0],
      volume: (await next.read(c.CMD.volume))[0], remote: (await next.read(c.CMD.remote))[0],
    };
    device = next;
    version = `${major}.${minor}`;
    rate = c.RATES[state.rate] ?? "";
    startPreset = state.preset;
    edited = new Set();
    baselines = new Map();
    $("volume").value = state.volume;
    $("volume-value").value = state.volume;
    $("remote").checked = state.remote === 1;
    await loadPreset(state.preset);
    notice(version === "2.20" ? "" : `This page was made for firmware 2.20. Your DAC has ${version}, so some things may not work.`);
  } catch (error) {
    await hid.close().catch(() => {});
    device = null;
    notice(`Could not talk to the DAC: ${error.message} Close other pages that use it, then try again.`);
  }
  attaching = restarting = false;
  clearTimeout(restartTimer);
  render();
}

function disconnect() {
  device?.close().catch(() => {});
  lost();
}
function lost() {
  device = null;
  baseline = null;
  flat = false;
  edited.clear();
  render();
}

async function loadPreset(id) {
  const stored = await device.readBands(), preamp = await device.readPreamp();
  const regs = version === "2.20" && id !== c.OFF ? await device.readRegisters() : null;
  quiet = !!regs && c.eqEnabled(regs);
  // The registers hold what is playing: edits made before a page reload are only there.
  const bands = quiet ? c.parseRegs(regs) : stored;
  stale = new Set(bands.keys().filter((i) => !same(c.cleanBand(bands[i]), c.cleanBand(stored[i]))));
  preset = id;
  curve = c.cleanCurve({ bands, preamp: Math.trunc(preamp * 2) / 2 }); // the firmware rounds towards zero
  sent = clone(curve);
  if (!baselines.has(id)) baselines.set(id, clone(curve));
  baseline = baselines.get(id);
}

async function choosePreset(id) {
  if (id === preset || !device || loading) return;
  loading = true;
  try {
    await store();
    if (device) {
      await device.write(c.CMD.preset, [id]);
      await loadPreset(id);
    }
  } catch (error) { fail(error); }
  loading = false;
  render();
}

// ---- Editing ----

function change(next) {
  if (loading || restarting || (device && preset === c.OFF)) return;
  curve = next;
  flat = false;
  if (device && !same(curve, baseline)) edited.add(preset);
  if (!device) storeJson("ja11-draft", curve);
  push();
  render();
}
function changeBand(i, patch) {
  const next = clone(curve);
  next.bands[i] = c.cleanBand({ ...next.bands[i], ...patch });
  selected = i;
  change(next);
}

// ---- Plot ----

const RANGE = 15, FREQS = c.logFreqs(200), plot = $("plot");
let size = { w: 800, h: 300 };
const X = (f) => size.w * Math.log10(f / 20) / 3;
const Y = (db) => size.h / 2 * (1 - Math.max(-RANGE, Math.min(RANGE, db)) / RANGE);
const line = (dbs) => dbs.map((db, i) => `${i ? "L" : "M"}${X(FREQS[i]).toFixed(1)} ${Y(db).toFixed(1)}`).join("");
const handleY = (b) => Y(c.TYPES[b.type].gain ? b.gain : 0);

function drawFrame() {
  const grid = [];
  for (const db of [-12, -6, 0, 6, 12])
    grid.push(`<line class="grid${db ? "" : " zero"}" x1="0" x2="${size.w}" y1="${Y(db)}" y2="${Y(db)}"/><text x="4" y="${Y(db) - 4}">${db > 0 ? "+" : ""}${db}</text>`);
  for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000])
    grid.push(`<line class="grid" x1="${X(f)}" x2="${X(f)}" y1="0" y2="${size.h}"/><text x="${X(f) + 4}" y="${size.h - 6}">${f >= 1000 ? `${f / 1000}k` : f}</text>`);
  const handles = Array.from({ length: c.BANDS }, (_, i) =>
    `<g class="handle" data-band="${i}"><circle class="hit" r="22"/><circle class="dot" r="11"/><text y="4">${i + 1}</text></g>`);
  plot.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`);
  plot.innerHTML = `${grid.join("")}<path class="single"/><path class="without-eq"/><path class="stored"/><path class="curve"/><path class="with-eq"/><g class="handles">${handles.join("")}</g>`;
}

function drawCurve() {
  const off = device && preset === c.OFF, eq = off || flat ? FREQS.map(() => 0) : c.response(curve.bands, FREQS);
  const gap = away && m.resample(away, FREQS), playing = off || flat ? [] : curve.bands;
  const rawLevel = away && m.level(away, []), fixedLevel = away && m.level(away, playing);
  shapeRidges(eq);
  plot.querySelector(".without-eq").setAttribute("d", gap ? line(gap.map((v) => v - rawLevel)) : "");
  plot.querySelector(".with-eq").setAttribute("d", gap ? line(gap.map((v, i) => v + eq[i] - fixedLevel)) : "");
  plot.querySelector(".curve").setAttribute("d", line(eq));
  plot.querySelector(".stored").setAttribute("d", baseline && !off && !same(baseline.bands, curve.bands) ? line(c.response(baseline.bands, FREQS)) : "");
  plot.querySelector(".single").setAttribute("d", off ? "" : `${line(c.response([curve.bands[selected]], FREQS))}L${size.w} ${Y(0)}L0 ${Y(0)}Z`);
  plot.querySelector(".handles").classList.toggle("locked", !!off);
  plot.querySelectorAll(".handle").forEach((g, i) => {
    const b = curve.bands[i];
    g.setAttribute("transform", `translate(${X(b.freq)} ${handleY(b)})`);
    g.classList.toggle("selected", i === selected);
  });
}

let drag = null;
plot.addEventListener("pointerdown", (e) => {
  const g = e.target.closest(".handle");
  if (!g || e.button) return;
  const i = Number(g.dataset.band), b = curve.bands[i];
  drag = { i, id: e.pointerId, dx: X(b.freq) - e.clientX, dy: handleY(b) - e.clientY };
  g.setPointerCapture(e.pointerId);
  selected = i;
  render();
});
plot.addEventListener("pointermove", (e) => {
  if (e.pointerId !== drag?.id) return;
  const freq = 20 * 1000 ** ((e.clientX + drag.dx) / size.w), gain = (1 - (e.clientY + drag.dy) / (size.h / 2)) * RANGE;
  changeBand(drag.i, { freq, gain });
});
for (const type of ["pointerup", "pointercancel"]) plot.addEventListener(type, (e) => { if (e.pointerId === drag?.id) drag = null; });
plot.addEventListener("wheel", (e) => {
  const g = e.target.closest(".handle");
  if (!g || !e.deltaY) return;
  e.preventDefault();
  const i = Number(g.dataset.band);
  changeBand(i, { q: curve.bands[i].q * (e.deltaY < 0 ? 1.1 : 1 / 1.1) });
}, { passive: false });
plot.addEventListener("dblclick", (e) => {
  const g = e.target.closest(".handle");
  if (g) changeBand(Number(g.dataset.band), { gain: 0 });
});
new ResizeObserver(([entry]) => {
  const { width: w, height: h } = entry.contentRect;
  if (!w || !h) return;
  size = { w, h };
  drawFrame();
  drawCurve();
}).observe(plot);

// ---- Band controls ----

const ICONS = {
  PK: "M1 13H6C9 13 9 3 12 3S15 13 18 13H23",
  LS: "M1 4H6C12 4 12 13 18 13H23",
  HS: "M1 13H6C12 13 12 4 18 4H23",
  LP: "M1 5H11C16 5 18 9 20 15",
  HP: "M4 15C6 9 8 5 13 5H23",
};
const FIELDS = [["freq", "Hz"], ["gain", "dB"], ["q", "Q"]];
$("bands").innerHTML = Array.from({ length: c.BANDS }, (_, i) => `<div class="ja-band" data-band="${i}">
  <div class="ja-types" role="group" aria-label="Band ${i + 1} type">${Object.entries(c.TYPES).map(([k, t]) =>
    `<button data-type="${k}" title="${t.label}" aria-label="${t.label}"><svg viewBox="0 0 24 18" aria-hidden="true"><path d="${ICONS[k]}"/></svg></button>`).join("")}</div>
  ${FIELDS.map(([f, unit]) => `<label>${unit}<input data-field="${f}" inputmode="${f === "gain" ? "text" : "decimal"}" autocomplete="off" aria-label="Band ${i + 1} ${f === "q" ? "Q" : f === "freq" ? "frequency" : "gain"}" /></label>`).join("")}
</div>`).join("");

const parseNumber = (text) => {
  const m = /^\s*([-+\u2212]?\d*[.,]?\d+)\s*(k?)/i.exec(text);
  return m ? Number(m[1].replace(",", ".").replace("\u2212", "-")) * (m[2] ? 1000 : 1) : NaN;
};
function numberInput(input, get, set, step) {
  const commit = () => {
    const value = parseNumber(input.value);
    input.setAttribute("aria-invalid", String(Number.isNaN(value)));
    if (!Number.isNaN(value) && value !== get()) set(value);
    else if (!Number.isNaN(value)) render();
  };
  input.addEventListener("change", commit);
  input.addEventListener("blur", () => { input.removeAttribute("aria-invalid"); render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") commit();
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    set(step(get(), e.key === "ArrowUp" ? 1 : -1));
    input.value = String(get());
  });
}
const steps = {
  freq: (v, d) => (d > 0 ? Math.max(v + 1, v * 1.02) : Math.min(v - 1, v / 1.02)),
  gain: (v, d) => v + d * 0.1,
  q: (v, d) => v + d * 0.05,
};
document.querySelectorAll(".ja-band").forEach((row, i) => {
  row.addEventListener("focusin", () => { if (selected !== i) { selected = i; render(); } });
  row.querySelector(".ja-types").addEventListener("click", (e) => {
    const type = e.target.closest("button")?.dataset.type;
    if (type) changeBand(i, { type });
  });
  row.querySelectorAll("input").forEach((input) => {
    const f = input.dataset.field;
    numberInput(input, () => curve.bands[i][f], (value) => changeBand(i, { [f]: value }), steps[f]);
  });
});
const setPreamp = (value) => change({ ...clone(curve), preamp: c.snap("preamp", value) });
numberInput($("preamp"), () => curve.preamp, setPreamp, (v, d) => v + d * 0.5);
$("auto").onclick = () => { setPreamp(c.autoPreamp(curve.bands)); message(""); measureMessage(""); };

// ---- DAC buttons ----

$("connect").onclick = async () => {
  try { await attach(await Device.request()); } catch (error) { notice(`Could not connect: ${error.message}`); }
};
async function restart(cmd, data) {
  try { await store(); } catch (error) { return fail(error); }
  if (!device) return;
  restarting = true;
  try { await device.write(cmd, data); } catch (error) { restarting = false; return fail(error); }
  render();
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (!restarting) return;
    restarting = false;
    disconnect();
    notice("The DAC has not come back yet. Unplug it, plug it in again and connect.");
  }, 12000);
}
// Browsers forget a device without a serial number, like this one, whenever it disconnects. A policy can grant it
// for good. Otherwise the click on Save still allows opening the picker for a few seconds.
async function rejoin() {
  const kept = readJson("ja11-kept", false);
  for (let i = 0; i < (kept ? 40 : 9); i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (device || !restarting) return;
    const hid = await Device.granted();
    if (hid) { storeJson("ja11-kept", true); return attach(hid); }
  }
  storeJson("ja11-kept", false);
  const ask = "Saved. The DAC restarted, and the browser forgets it each time. Pick it again to carry on.";
  notice(ask);
  try { await attach(await Device.request()); } catch { /* the click was too long ago: Connect stays on screen */ }
  if (!device) { restarting = false; clearTimeout(restartTimer); notice(ask); render(); }
}
$("save").onclick = () => restart(c.CMD.save, [preset]);
$("remote").onchange = (e) => restart(c.CMD.remote, [e.target.checked ? 1 : 0]);
$("revert").onclick = () => {
  change(clone(baseline));
  edited.delete(preset);
  render();
};
$("compare").onclick = () => { flat = !flat; push(); render(); };
$("factory").onclick = () => change({ ...clone(curve), bands: clone(c.FACTORY[preset]) });
$("volume").oninput = async (e) => {
  $("volume-value").value = e.target.value;
  try { await device?.write(c.CMD.volume, [Number(e.target.value)]); edited.add("volume"); render(); } catch (error) { fail(error); }
};
$("presets").innerHTML = c.PRESETS.map((name, i) => `<button data-preset="${i}">${name}</button>`).join("");
$("presets").onclick = (e) => { const id = e.target.dataset.preset; if (id) choosePreset(Number(id)); };

// ---- Library, import, share ----

function useCurve(next, name) {
  if (device && preset === c.OFF) return message("Pick a preset first: EQ off has no curve to edit.");
  change(clone(next));
  message(`Loaded ${name}.`);
}
function drawLibrary() {
  const list = loadLibrary();
  $("library").replaceChildren(...list.map((item, i) => {
    const li = document.createElement("li"), use = document.createElement("button"), remove = document.createElement("button");
    use.className = remove.className = "ja-button";
    use.textContent = item.name;
    use.onclick = () => { try { useCurve(c.cleanCurve(item.curve), item.name); } catch (error) { message(error.message); } };
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete ${item.name}`);
    remove.onclick = () => {
      if (!confirm(`Delete ${item.name}?`)) return;
      storeJson("ja11-library", loadLibrary().toSpliced(i, 1));
      drawLibrary();
    };
    li.append(use, remove);
    return li;
  }));
}
function addToLibrary(name, value) {
  const list = loadLibrary(), at = list.findIndex((x) => x.name === name);
  if (at >= 0 && !same(list[at].curve, value) && !confirm(`Replace ${name}?`)) return false;
  if (at >= 0) list[at] = { name, curve: value }; else list.push({ name, curve: value });
  if (!storeJson("ja11-library", list)) { message("This browser would not store the curve."); return false; }
  drawLibrary();
  return true;
}
$("store").onsubmit = (e) => {
  e.preventDefault();
  const name = $("name").value.trim();
  if (name && addToLibrary(name, clone(curve))) { $("name").value = ""; message(`Stored ${name} in this browser.`); }
};
function openLink(payload) {
  const { name, curve: value } = c.decodeLink(payload);
  if (addToLibrary(name, value)) message(`Added ${name} to the library. Click it to use it.`);
}
$("import").onclick = () => {
  const text = $("text").value.trim(), link = /#c=(\S+)/.exec(text);
  try {
    if (link) return openLink(link[1]);
    const { bands, skipped } = c.parseText(text);
    if (!bands.length) return message("No filters found. Paste Equalizer APO text, as AutoEq exports it.");
    const kept = c.strongest(bands), { value: next, held } = safeLevel(c.cleanCurve({ bands: kept }));
    useCurve(next, `${kept.length} filters`);
    if (device && preset === c.OFF) return;
    const dropped = bands.length - kept.length;
    message([`Loaded ${kept.length} filters.`, dropped && `The JA11 has ${c.BANDS}, so the ${dropped} weakest were left out.`,
      skipped.length && `${skipped.length} could not be read.`, held && "The preamp is unchanged so it does not get louder. Use Auto to raise it."].filter(Boolean).join(" "));
  } catch (error) { message(error.message); }
};
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); message(done); } catch { $("text").value = text; message("Copying was blocked, so the text is in the box."); }
}
$("share").onclick = async () => {
  const name = $("name").value.trim() || "Shared curve", url = `${location.origin}${location.pathname}#c=${c.encodeLink(name, curve)}`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { return await navigator.share({ title: name, url }); } catch (error) { if (error.name === "AbortError") return; }
  }
  await copy(url, "Link copied.");
};
$("export").onclick = () => copy(c.toText(curve), "Copied in Equalizer APO format.");

// ---- Measurement ----

const measureMessage = (text) => { $("measure-message").textContent = text; };
let index = null, indexLoad = null;
function needIndex() {
  indexLoad ??= m.loadIndex().then((list) => { index = list; measureMessage(""); mineFinder.show(); likeFinder.show(); })
    .catch((error) => { indexLoad = null; measureMessage(`Could not load the measurement list: ${error.message}`); });
}
// A search box that turns into the chosen measurement.
function finder(id, { get, set, prefer = () => "" }) {
  const box = $(id), input = box.querySelector("input"), results = box.querySelector("ul"), chosen = box.querySelector(".ja-chosen");
  async function choose(item) {
    measureMessage("Loading...");
    try {
      const points = await m.loadMeasurement(item);
      input.value = "";
      show();
      measureMessage("");
      set({ ...item, points });
    } catch (error) { measureMessage(`Could not load it: ${error.message}`); }
  }
  function show() {
    const query = input.value.trim(), found = index && query ? m.search(index, query, prefer()) : [];
    results.hidden = !found.length;
    if (index && document.activeElement === input) measureMessage(query && !found.length ? "Nothing found." : "");
    results.replaceChildren(...found.map((item) => {
      const li = document.createElement("li"), button = document.createElement("button"), source = document.createElement("small");
      button.className = "ja-button";
      source.textContent = item.source;
      button.append(item.name, source);
      button.onclick = () => choose(item);
      li.append(button);
      return li;
    }));
  }
  input.onfocus = needIndex;
  input.oninput = () => { needIndex(); if (index) show(); else measureMessage("Loading the list..."); };
  chosen.querySelector("button").onclick = () => { set(null); measureMessage(""); };
  return { show, draw() {
    const item = get();
    chosen.hidden = !item;
    input.hidden = !!item;
    if (!item) return;
    chosen.querySelector("b").textContent = item.name;
    chosen.querySelector("a").textContent = item.source;
    chosen.querySelector("a").href = m.pageUrl(item);
  } };
}
function setMeasurement(mine, other) {
  measurement = mine;
  like = mine ? other : null;
  away = mine && m.gap(mine.points, like?.points);
  storeJson("ja11-measured", { mine, like });
  render();
}
const mineFinder = finder("mine", { get: () => measurement, set: (item) => setMeasurement(item, like) });
const likeFinder = finder("like", { get: () => like, set: (item) => setMeasurement(measurement, item), prefer: () => measurement?.source });
$("fit").onclick = () => {
  if (device && preset === c.OFF) return measureMessage("Pick a preset first: EQ off has no curve to edit.");
  const { value, held } = safeLevel(c.cleanCurve({ bands: m.fit(away) }));
  change(value);
  measureMessage(held ? "Done. The preamp is unchanged so it does not get louder. Use Auto to raise it." : "Done.");
};
// The best preamp for a new curve, but never louder than now without a click on Auto.
function safeLevel(value) {
  const auto = c.autoPreamp(value.bands), held = !!device && preset === c.USER && curve.preamp < auto;
  return { value: { ...value, preamp: held ? curve.preamp : auto }, held };
}
function restoreMeasurement() {
  const saved = readJson("ja11-measured", {});
  const valid = (x) => typeof x?.name === "string" && typeof x.path === "string" && typeof x.source === "string" && Array.isArray(x.points)
    && x.points.length > 20 && x.points.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
  if (!valid(saved.mine)) return;
  measurement = saved.mine;
  like = valid(saved.like) ? saved.like : null;
  away = m.gap(measurement.points, like?.points);
}

// ---- Rendering ----

const signed = (v) => `${v > 0 ? "+" : ""}${v}`;
function setText(input, value) { if (document.activeElement !== input) input.value = value; }

function render() {
  const off = !!device && preset === c.OFF, user = !device || preset === c.USER, on = !!device && !restarting;
  $("status").textContent = restarting ? "The DAC is restarting..." : device ? ["Connected", `firmware ${version}`, rate].filter(Boolean).join(", ")
    : supported ? "Not connected. You can still edit curves." : "";
  $("connect").hidden = !supported || !!device;
  $("presets").hidden = $("dac").hidden = $("commit").hidden = !device;
  $("presets").querySelectorAll("button").forEach((b, i) => { b.setAttribute("aria-pressed", String(i === preset)); b.disabled = !on; });
  $("editor").disabled = off || restarting;

  document.querySelectorAll(".ja-band").forEach((row, i) => {
    const b = curve.bands[i];
    row.classList.toggle("selected", i === selected && !off);
    row.querySelectorAll("[data-type]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.type === b.type)));
    row.querySelectorAll("input").forEach((input) => setText(input, b[input.dataset.field]));
    row.querySelector("[data-field=gain]").disabled = !c.TYPES[b.type].gain;
  });

  const auto = c.autoPreamp(curve.bands), louder = c.presetCut(c.USER, curve.preamp) - c.presetCut(c.USER, auto);
  setText($("preamp"), curve.preamp);
  $("preamp").disabled = !user;
  $("auto").hidden = !user;
  $("auto").disabled = !louder;
  $("auto").textContent = louder ? `Auto: ${signed(auto)} dB (${Math.abs(louder)} dB ${louder > 0 ? "louder" : "quieter"})` : "Preamp is at the best level";
  const top = off ? 0 : c.peakGain(curve.bands) - c.presetCut(device ? preset : c.USER, curve.preamp);
  $("level").classList.toggle("over", top > 0.05);
  $("level").textContent = off ? "EQ is off." : top > 0.05 ? `Loudest point is ${top.toFixed(1)} dB over full scale and can distort.`
    : `Loudest point is ${Math.abs(top).toFixed(1)} dB below full scale.${user ? "" : " Preamp only works in the User preset."}`;

  $("measured").hidden = $("like").hidden = !measurement;
  mineFinder.draw();
  likeFinder.draw();
  if (measurement) {
    $("goal").textContent = like ? `The 0 dB line is how the ${like.name} measures.${like.source === measurement.source ? "" : " The two come from different reviewers, whose rigs differ, so expect a rougher match."}`
      : "The 0 dB line is AutoEq's target for this measurement.";
    $("fit").textContent = like ? `Match the ${like.name}` : "Fit EQ to target";
    $("distance").textContent = `Average difference: ${m.distance(away, []).toFixed(1)} dB without, ${m.distance(away, off || flat ? [] : curve.bands).toFixed(1)} dB with.`;
    $("fit").disabled = off || restarting;
  }
  $("compare").hidden = preset !== c.USER;
  $("compare").disabled = !on;
  $("compare").setAttribute("aria-pressed", String(flat));
  $("compare").textContent = flat ? "Playing flat, same loudness" : "A/B: compare with flat";

  if (device) {
    const changed = !same(curve, baseline), names = [...edited].map((id) => c.PRESETS[id] ?? "volume");
    $("revert").disabled = !on || !changed;
    $("factory").hidden = preset >= c.USER;
    $("factory").disabled = !on || (preset < c.USER && same(curve.bands, c.FACTORY[preset]));
    $("save").disabled = !on || (!edited.size && preset === startPreset);
    $("dirty").textContent = edited.size ? `Not saved: ${names.join(", ")}. Unplugging undoes it. Saving restarts the DAC.`
      : preset !== startPreset ? `Save to start with ${c.PRESETS[preset]}.` : "";
    for (const id of ["volume", "remote"]) $(id).disabled = !on;
  }
  drawCurve();
}

// ---- Start ----

restoreMeasurement();
drawFrame();
drawLibrary();
render();
if (!supported)
  notice("This browser cannot reach the DAC. Edit here, tap Share link, and open the link on a computer in Chrome, Edge or Brave. The DAC keeps the saved EQ when you move it to your phone.");
function readHash() {
  const link = /^#c=(.+)$/.exec(location.hash);
  if (!link) return;
  history.replaceState(null, "", location.pathname);
  try { openLink(link[1]); } catch (error) { message(error.message); }
}
readHash();
addEventListener("hashchange", readHash);

if (supported) {
  navigator.hid.addEventListener("connect", async () => attach(await Device.granted()));
  navigator.hid.addEventListener("disconnect", ({ device: hid }) => {
    if (!device?.is(hid)) return;
    lost();
    if (restarting) rejoin();
  });
  Device.granted().then(attach);
}
addEventListener("beforeunload", (e) => { if (device && (edited.size || flat)) e.preventDefault(); });
