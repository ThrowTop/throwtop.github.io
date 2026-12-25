import "../styles.css";
import "./beam.css";
import { filesText, parseCode, randomToken, readFileList, sizeText, Speed, timeText } from "./core.js";
import { Receive, Share } from "./link.js";
import { canPickFolder, pickPlace, removeOldCopies } from "./save.js";

const $ = (id) => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
const MAX_LISTED = 200;
const WRITE = 1024 * 1024;

let share = null;
let receive = null;
let job = null; // The download: see startDownload
let wakeLock = null;

// ---- Both sides ----

let drawing = 0;
function draw() {
  drawing ||= setTimeout(drawNow, 100);
}
function drawNow() {
  clearTimeout(drawing);
  drawing = 0;
  if (receive) drawReceive();
  else drawShare();
  keepAwake(busy());
}

const sending = () => [...(share?.guests.values() ?? [])].filter((guest) => guest.state === "sending");
const busy = () => sending().length > 0 || Boolean(job && !job.ended);

async function keepAwake(wanted) {
  if (!wanted) return wakeLock?.release(), (wakeLock = null);
  if (wakeLock && !wakeLock.released) return;
  if (document.visibilityState !== "visible") return;
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
}

function drawFiles(files) {
  show("contents", files.length > 0);
  $("contents-title").textContent = filesText(files);
  const rows = files.slice(0, MAX_LISTED).map(({ path, size }) => row(path, sizeText(size)));
  if (files.length > MAX_LISTED) rows.push(row(`and ${files.length - MAX_LISTED} more`, ""));
  $("file-list").replaceChildren(...rows);
}

function row(text, small) {
  const item = document.createElement("li");
  const name = document.createElement("span");
  const detail = document.createElement("small");
  name.textContent = text;
  detail.textContent = small;
  item.append(name, " ", detail);
  return item;
}

function progressText(done, total, speed) {
  const rate = speed.value();
  const parts = [`${sizeText(done)} of ${sizeText(total)}`];
  if (rate > 0) parts.push(`${sizeText(rate)}/s`, timeText((total - done) / rate));
  return parts.join(", ");
}

const fraction = (done, total) => (total ? Math.min(1, done / total) : 1);

// ---- Sending ----

function addFiles(files) {
  if (!files.length) return;
  if (!share) {
    share = new Share(randomToken(), draw);
    $("link").value = `${location.origin}/beam/#${share.code}`;
    $("copy").textContent = "Copy link";
    share.start();
  }
  share.add(files);
  drawFiles(share.files.map(({ path, file }) => ({ path, size: file.size })));
}

function drawShare() {
  show("choose", true);
  show("open", !share);
  show("share", Boolean(share));
  show("receive", false);
  $("drop").classList.toggle("small", Boolean(share));
  $("drop").firstElementChild.textContent = share ? "Add more files" : "Drop files or folders here";
  if (!share) return void (document.title = "beam - ThrowTop");

  const guests = [...share.guests.values()];
  $("share-state").textContent =
    share.state === "refused" ? "This link is already being shared somewhere else. Stop sharing and start again."
    : share.state === "connecting" ? "Connecting..."
    : guests.length ? "" : "Waiting for someone to open the link...";
  $("guests").replaceChildren(...guests.map((guest, index) => {
    const name = `Receiver ${index + 1}`;
    if (guest.state !== "sending") return row(name, {
      connecting: "Connecting...",
      connected: "Looking at the files",
      done: "Has everything",
      left: guest.total ? "Disconnected before it was done" : "Left",
      failed: "Could not connect directly. See the explanation below.",
    }[guest.state]);
    guest.speed ??= new Speed();
    guest.speed.add(guest.written);
    const item = row(name, progressText(guest.written, guest.total, guest.speed));
    const bar = document.createElement("progress");
    bar.value = fraction(guest.written, guest.total);
    bar.ariaLabel = name;
    item.append(bar);
    return item;
  }));
  const active = sending();
  document.title = active.length ? `${Math.floor(fraction(active[0].written, active[0].total) * 100)}% - beam` : "Sharing - beam";
  if (active.length) draw(); // Speed and time left
}

function stopSharing() {
  share?.stop();
  share = null;
  drawFiles([]);
  draw();
}

const chosen = (list) => [...list].map((file) => ({ path: file.webkitRelativePath || file.name, file }));

async function dropped(items) {
  // Has to be read before the first await.
  const entries = [...items].filter((item) => item.kind === "file").map((item) => item.webkitGetAsEntry?.() ?? item.getAsFile());
  const files = [];
  const walk = async (entry) => {
    if (!entry) return;
    if (entry instanceof File) return void files.push({ path: entry.name, file: entry });
    if (entry.isFile) return void files.push({ path: entry.fullPath.slice(1), file: await new Promise((resolve, reject) => entry.file(resolve, reject)) });
    const reader = entry.createReader();
    for (;;) {
      const children = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!children.length) return;
      for (const child of children) await walk(child);
    }
  };
  for (const entry of entries) await walk(entry);
  return files;
}

// ---- Receiving ----

function openLink(code) {
  receive?.stop();
  job?.sink?.abort();
  job = null;
  if (share) stopSharing();
  receive = new Receive(code, {
    change: draw,
    text: (message) => receivedText(message),
    bytes: (data) => receivedBytes(data),
  });
  receive.start();
  draw();
}

function closeLink() {
  receive?.stop();
  job?.sink?.abort();
  receive = job = null;
  drawFiles([]);
  draw();
}

// Everything is written in order, one step after another, also across a reconnect.
function step(work) {
  const mine = job;
  mine.steps = mine.steps.then(async () => {
    if (!mine.ended) await work(mine);
  }).catch((error) => {
    console.error(error);
    mine.sink?.abort();
    mine.ended = true;
    mine.error = error.name === "QuotaExceededError" ? "There is not enough free space." : `Could not save a file: ${error.message}`;
    receive?.stop();
    draw();
  });
  return mine.steps;
}

async function startDownload() {
  const { files } = receive;
  let place;
  try {
    place = await pickPlace(files);
  } catch (error) {
    $("receive-hint").textContent = `Could not use that place: ${error.message}`;
    return show("receive-hint", true);
  }
  if (!place || !receive) return;
  job = {
    place, files, next: 0, // files[next] is the one being written
    sink: null, inFile: 0, parts: [], waiting: 0,
    done: 0, total: files.reduce((sum, file) => sum + file.size, 0), acked: 0,
    failed: [], speed: new Speed(), steps: Promise.resolve(), ended: false, error: "",
  };
  askForRest();
  draw();
}

function askForRest() {
  step(async (job) => {
    await flush(job);
    job.acked = 0;
    receive.send({ get: job.files.slice(job.next).map((_, i) => job.next + i), offset: job.inFile });
  });
}

async function flush(job) {
  if (!job.waiting) return;
  const { parts, waiting } = job;
  job.parts = [];
  job.waiting = 0;
  await job.sink.write(new Blob(parts));
  job.inFile += waiting;
  job.done += waiting;
  acknowledge(job, waiting);
  draw();
}

// The sender only keeps a limited amount unacknowledged, so a slow disk slows it down.
function acknowledge(job, bytes) {
  job.acked += bytes;
  receive?.send({ ack: job.acked });
}

function receivedText(message) {
  if (message.files) {
    receive.files = readFileList(message.files);
    if (!job || job.ended) drawFiles(receive.files);
    if (job && !job.ended) askForRest();
    return draw();
  }
  if (!job) return;
  if (message.file !== undefined) step(async (job) => {
    if (message.file !== job.next) throw new Error("the sender sent the wrong file");
    job.sink ??= await job.place.create(job.files[job.next].path);
  });
  if (message.end !== undefined) step(async (job) => {
    await flush(job);
    if (job.inFile !== job.files[job.next].size) throw new Error(`${job.files[job.next].path} arrived incomplete`);
    await job.sink.close();
    nextFile(job);
  });
  if (message.failed !== undefined) step(async (job) => {
    const file = job.files[job.next];
    await job.sink?.abort();
    job.failed.push(file.path);
    job.total -= file.size;
    job.done -= job.inFile;
    acknowledge(job, job.waiting);
    job.parts = [];
    job.waiting = 0;
    nextFile(job);
  });
}

function receivedBytes(data) {
  if (job) step(async (job) => {
    job.parts.push(data);
    job.waiting += data.byteLength;
    if (job.inFile + job.waiting > job.files[job.next].size) throw new Error("the sender sent too much");
    if (job.waiting >= WRITE) await flush(job);
  });
}

function nextFile(job) {
  job.sink = null;
  job.inFile = 0;
  if (++job.next === job.files.length) {
    job.ended = true;
    receive?.send({ done: true });
  }
  draw();
}

function drawReceive() {
  show("choose", false);
  show("share", false);
  show("open", false);
  show("receive", true);
  const { state, files } = receive;
  const finished = job?.ended && !job.error;
  const [title, detail] =
    job?.error ? ["The download stopped", job.error]
    : finished ? [job.failed.length ? "Done, but not everything" : "Done", job.failed.length ? `The sender could not read: ${job.failed.slice(0, 5).join(", ")}${job.failed.length > 5 ? "..." : ""}` : `${filesText(job.files)} received.`]
    : state === "refused" ? ["Too many people have this link open", "Try again in a while."]
    : state === "failed" ? ["Could not connect directly", "The two networks do not allow it. The explanation below may help."]
    : state === "waiting" ? ["The sender is not there", "Their tab has to be open. This page connects by itself when it is."]
    : state === "lost" || (state === "connecting" && job) ? ["Connection lost", "Reconnecting. The download continues where it stopped."]
    : state === "connecting" || !files ? ["Connecting...", ""]
    : job ? ["Downloading", "Keep this tab open."]
    : [filesText(files), "Ready to download, straight from the sender."];
  $("receive-title").textContent = title;
  $("receive-detail").textContent = detail;

  show("download", state === "connected" && Boolean(files?.length) && !job);
  $("download").textContent = files?.length > 1 ? "Download all" : "Download";
  show("retry", state === "failed" && !finished);
  if (state === "failed") $("why").open = true;
  if (!job) {
    const folder = files?.length > 1 && canPickFolder();
    show("receive-hint", Boolean(folder));
    if (folder) $("receive-hint").textContent = "You choose the folder. The browser does not allow Downloads itself, but a new folder inside it works.";
  } else show("receive-hint", false);

  const running = job && !job.ended;
  $("leave").textContent = running ? "Cancel" : "Send files instead";
  show("receive-progress", Boolean(running));
  if (running) {
    if (state === "connected") job.speed.add(job.done);
    else job.speed = new Speed();
    const [bar, text] = $("receive-progress").children;
    bar.value = fraction(job.done, job.total);
    text.textContent = progressText(job.done, job.total, job.speed);
    draw();
  }
  document.title = running ? `${Math.floor(fraction(job.done, job.total) * 100)}% - beam` : finished ? "Done - beam" : "beam - ThrowTop";
}

// ---- Page ----

$("pick-files").onclick = () => $("files").click();
$("pick-folder").onclick = () => $("folder").click();
for (const input of [$("files"), $("folder")]) {
  input.onchange = () => {
    addFiles(chosen(input.files));
    input.value = "";
  };
}
$("copy").onclick = async () => {
  $("link").select();
  try {
    await navigator.clipboard.writeText($("link").value);
    $("copy").textContent = "Copied";
    setTimeout(() => { $("copy").textContent = "Copy link"; }, 2000);
  } catch {} // The link is selected, ready for Ctrl+C.
};
$("stop").onclick = stopSharing;
$("download").onclick = startDownload;
$("retry").onclick = () => receive.retry();
$("leave").onclick = () => {
  history.pushState(null, "", location.pathname);
  closeLink();
};
$("open").onsubmit = (event) => {
  event.preventDefault();
  const code = parseCode($("code").value);
  $("open-error").textContent = code ? "" : "That is not a beam link or code.";
  if (code) location.hash = code;
};

addEventListener("dragover", (event) => {
  event.preventDefault();
  if (!receive) $("drop").classList.add("over");
});
addEventListener("dragleave", (event) => { if (!event.relatedTarget) $("drop").classList.remove("over"); });
addEventListener("drop", async (event) => {
  event.preventDefault();
  $("drop").classList.remove("over");
  if (!receive) addFiles(await dropped(event.dataTransfer.items));
});
addEventListener("beforeunload", (event) => { if (share || busy()) event.preventDefault(); });
document.addEventListener("visibilitychange", draw);

function readAddress() {
  const code = parseCode(location.hash);
  if (code) return openLink(code);
  if (receive) return closeLink();
  if (location.hash) $("open-error").textContent = "That link is not complete.";
  draw();
}
addEventListener("hashchange", readAddress);
readAddress();
drawNow();
removeOldCopies();
