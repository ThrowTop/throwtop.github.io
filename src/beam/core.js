// What a /beam code is, and small helpers. No DOM, so `bun test src/beam` can run it.
//
// The code is a random 16-byte secret, base64url. The page keeps it after the # of a link, which
// browsers never send. Two values come from it: the room name the signalling server sees, and the
// key that encrypts everything passed through that server. The server can therefore neither read
// the setup nor swap in a connection of its own.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromBase64Url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const randomToken = () => toBase64Url(crypto.getRandomValues(new Uint8Array(16)));

// A code, or a link that ends in one.
export function parseCode(text) {
  const code = text.trim().split("#").pop();
  return /^[\w-]{21}[AQgw]$/.test(code) ? code : null;
}

export async function openCode(code) {
  const secret = await crypto.subtle.importKey("raw", fromBase64Url(code), "HKDF", false, ["deriveBits", "deriveKey"]);
  const derive = (info) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: encoder.encode(info) });
  const room = toBase64Url(new Uint8Array(await crypto.subtle.deriveBits(derive("beam room"), secret, 128)));
  const key = await crypto.subtle.deriveKey(derive("beam signal"), secret, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return {
    room,
    // `from` is "host" or "guest": a message cannot be played back to its own sender.
    async seal(from, value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(from) }, key, encoder.encode(JSON.stringify(value)));
      const bytes = new Uint8Array(12 + data.byteLength);
      bytes.set(iv);
      bytes.set(new Uint8Array(data), 12);
      return toBase64Url(bytes);
    },
    async open(from, text) {
      const bytes = fromBase64Url(text);
      const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: encoder.encode(from) }, key, bytes.subarray(12));
      return JSON.parse(decoder.decode(data));
    },
  };
}

// The file list as messages of about 48 KB: browsers do not take one of more than 256 KB.
export function listMessages(files, limit = 48 * 1024) {
  const messages = [];
  let part = [], size = 0;
  const flush = (more) => {
    messages.push(JSON.stringify(more ? { files: part, more } : { files: part }));
    part = [];
    size = 0;
  };
  for (const file of files) {
    const length = encoder.encode(JSON.stringify(file)).length + 1;
    if (size && size + length > limit) flush(true);
    part.push(file);
    size += length;
  }
  flush(false);
  return messages;
}

// The other side's file list, with names that are safe to show and to create.
export function readFileList(files) {
  if (!Array.isArray(files) || files.length > 100000) throw new Error("bad file list");
  return files.map((file) => {
    if (typeof file?.path !== "string" || !Number.isSafeInteger(file.size) || file.size < 0) throw new Error("bad file list");
    return { path: safePath(file.path), size: file.size };
  });
}

export function safePath(path) {
  const parts = path.split(/[\\/]/).map((part) =>
    part.replace(/[\x00-\x1f\x7f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"|?*]/g, "_").replace(/[. ]+$/, "").trim());
  return parts.filter((part) => part && part !== "." && part !== "..").join("/") || "file";
}

export function nextName(name, number) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)} (${number})${name.slice(dot)}` : `${name} (${number})`;
}

export function sizeText(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let unit = 0;
  while (bytes >= 999.5 && unit < units.length - 1) bytes /= 1000, unit++;
  return `${unit && bytes < 99.95 ? bytes.toFixed(1) : Math.round(bytes)} ${units[unit]}`;
}

export function timeText(seconds) {
  if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))} s left`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min left`;
  return `${Math.floor(seconds / 3600)} h ${Math.ceil((seconds % 3600) / 60)} min left`;
}

export function filesText(files) {
  const size = files.reduce((sum, file) => sum + file.size, 0);
  return `${files.length === 1 ? "1 file" : `${files.length} files`}, ${sizeText(size)}`;
}

// Bytes per second over the last few seconds.
export class Speed {
  #samples = [];
  add(bytes, now = performance.now()) {
    this.#samples.push([now, bytes]);
    while (this.#samples.length > 2 && now - this.#samples[0][0] > 4000) this.#samples.shift();
  }
  value() {
    const [first, last] = [this.#samples[0], this.#samples.at(-1)];
    return first && last[0] - first[0] > 300 ? Math.max(0, ((last[1] - first[1]) * 1000) / (last[0] - first[0])) : 0;
  }
}
