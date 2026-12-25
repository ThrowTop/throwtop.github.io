// Where received files go. Chromium writes straight to a place the user picks. Other browsers
// collect a file in the site's private storage on disk, then hand it over as a download.

import { nextName } from "./core.js";

const KEEP = 24 * 60 * 60 * 1000;

export const canPickFolder = () => "showDirectoryPicker" in window;

// Has to run in a click. Returns null when the user changed their mind.
export async function pickPlace(files) {
  if (!canPickFolder()) return new Downloads();
  try {
    if (files.length === 1) return new OneFile(await showSaveFilePicker({ suggestedName: files[0].path.split("/").pop(), startIn: "downloads" }));
    return new Folder(await showDirectoryPicker({ id: "beam", mode: "readwrite", startIn: "downloads" }));
  } catch (error) {
    if (error.name === "AbortError") return null;
    throw error;
  }
}

// Each place: create(path) → { write(bytes), close(), abort() }

class OneFile {
  constructor(handle) { this.handle = handle; }
  create() { return this.handle.createWritable(); }
}

class Folder {
  constructor(root) { this.root = root; }
  async create(path) {
    const parts = path.split("/");
    let folder = this.root;
    for (const part of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(part, { create: true });
    let name = parts.at(-1);
    for (let i = 2; await exists(folder, name); i++) name = nextName(parts.at(-1), i);
    return (await folder.getFileHandle(name, { create: true })).createWritable();
  }
}

async function exists(folder, name) {
  try {
    await folder.getFileHandle(name);
    return true;
  } catch (error) {
    if (error.name === "NotFoundError") return false;
    if (error.name === "TypeMismatchError") return true; // A folder
    throw error;
  }
}

class Downloads {
  async create(path) {
    const name = path.split("/").pop();
    try {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("beam", { create: true });
      const handle = await root.getFileHandle(`${Date.now()}-${crypto.randomUUID()}`, { create: true });
      const stream = await handle.createWritable();
      return {
        write: (bytes) => stream.write(bytes),
        close: async () => { await stream.close(); download(await handle.getFile(), name); },
        abort: () => stream.abort(),
      };
    } catch (error) {
      console.warn("beam: no private storage, using memory", error);
      let parts = [];
      return {
        write: (bytes) => { parts.push(bytes); },
        close: () => download(new Blob(parts), name),
        abort: () => { parts = []; },
      };
    }
  }
}

function download(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
}

// The copies in private storage are only needed until the browser has saved them.
export async function removeOldCopies() {
  try {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("beam");
    for await (const name of root.keys()) if (Date.now() - parseInt(name) > KEEP) await root.removeEntry(name);
  } catch {}
}
