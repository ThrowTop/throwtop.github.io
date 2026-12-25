import { expect, test } from "bun:test";
import * as c from "./core.js";

test("a code survives a link, and other text is refused", () => {
  const code = c.randomToken();
  expect(c.parseCode(code)).toBe(code);
  expect(c.parseCode(` https://throwtop.dev/beam/#${code}\n`)).toBe(code);
  for (const bad of ["", "hello", code.slice(1), `${code}A`, "https://throwtop.dev/beam/"]) expect(c.parseCode(bad)).toBeNull();
});

test("both sides derive the same room and key, and the room is not the code", async () => {
  const code = c.randomToken();
  const [host, guest] = [await c.openCode(code), await c.openCode(code)];
  expect(host.room).toBe(guest.room);
  expect(host.room).toMatch(/^[\w-]{22}$/);
  expect(host.room).not.toBe(code);
  const sealed = await host.seal("host", { offer: "x" });
  expect(await guest.open("host", sealed)).toEqual({ offer: "x" });
  await expect(guest.open("guest", sealed)).rejects.toThrow();
  await expect((await c.openCode(c.randomToken())).open("host", sealed)).rejects.toThrow();
});

test("paths from the other side stay inside the chosen folder", () => {
  expect(c.safePath("photos/a.jpg")).toBe("photos/a.jpg");
  expect(c.safePath("../../etc/passwd")).toBe("etc/passwd");
  expect(c.safePath("C:\\Windows\\x.dll")).toBe("C_/Windows/x.dll");
  expect(c.safePath("a/./.. /b. ")).toBe("a/b");
  expect(c.safePath("photo\u202egpj.exe")).toBe("photo_gpj.exe");
  expect(c.safePath("..")).toBe("file");
});

test("a bad file list is refused", () => {
  expect(c.readFileList([{ path: "a", size: 1, extra: 1 }])).toEqual([{ path: "a", size: 1 }]);
  for (const bad of [null, [{}], [{ path: "a", size: -1 }], [{ path: "a", size: 1.5 }], [{ path: 1, size: 1 }]]) expect(() => c.readFileList(bad)).toThrow();
});

test("texts", () => {
  expect([0, 999, 1000, 99949, 999600, 1.5e9].map(c.sizeText)).toEqual(["0 B", "999 B", "1.0 KB", "99.9 KB", "1.0 MB", "1.5 GB"]);
  expect([0.2, 59, 61, 3700].map(c.timeText)).toEqual(["1 s left", "59 s left", "2 min left", "1 h 2 min left"]);
  expect(c.nextName("a.tar.gz", 2)).toBe("a.tar (2).gz");
  expect(c.nextName(".env", 2)).toBe(".env (2)");
});

test("speed follows the last seconds", () => {
  const speed = new c.Speed();
  expect(speed.value()).toBe(0);
  for (let i = 0; i <= 10; i++) speed.add(i * 1000, i * 1000);
  expect(speed.value()).toBe(1000);
});

test("a long file list is split into messages a browser takes", () => {
  const files = Array.from({ length: 5000 }, (_, i) => ({ path: `folder/\u00e5 ${i}.txt`, size: i }));
  const messages = c.listMessages(files);
  expect(messages.every((message) => new TextEncoder().encode(message).length < 50 * 1024)).toBe(true);
  const parts = messages.map((message) => JSON.parse(message));
  expect(parts.map((part) => Boolean(part.more))).toEqual(parts.map((_, i) => i < parts.length - 1));
  expect(parts.flatMap((part) => part.files)).toEqual(files);
  expect(c.listMessages([])).toEqual(['{"files":[]}']);
});
