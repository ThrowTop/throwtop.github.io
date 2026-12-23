import { expect, test } from "bun:test";
import * as c from "./core.js";
import * as m from "./measure.js";

const pk = (gain, freq, q, type = "PK") => ({ type, freq, gain, q });

test("index and search", () => {
  const list = m.parseIndex("# Index\n- [IEM (a) [b]](./X/in-ear/IEM%20(a)%20[b]) by X on 711\n- [Other](./Y/Other) by Y\nnoise");
  expect(list[0]).toEqual({ name: "IEM (a) [b]", path: "X/in-ear/IEM%20(a)%20[b]", source: "X on 711" });
  expect(m.search(list, "iem 711").length).toBe(1);
  expect(m.search(list, " ")).toEqual([]);
});

test("csv", () => {
  const rows = Array.from({ length: 30 }, (_, i) => `${20 * (i + 1)},3,1`).join("\n");
  expect(m.parseCsv(`frequency,raw,target\n${rows}`)[1]).toEqual([40, 3, 1]);
  expect(() => m.parseCsv("frequency,raw\n20,1")).toThrow();
});

test("the fit undoes a known set of filters", () => {
  const wrong = [pk(5, 90, 0.7, "LS"), pk(-4, 400, 1), pk(4, 1500, 1.5), pk(-5, 3500, 2), pk(3, 7000, 0.7, "HS")];
  const freqs = c.logFreqs(400), points = c.response(wrong, freqs).map((y, i) => [freqs[i], y + 7]);
  const before = m.distance(points, []), bands = m.fit(points);
  expect(bands.length).toBe(5);
  expect(before).toBeGreaterThan(2);
  expect(m.distance(points, bands)).toBeLessThan(0.3);
});

test("the flat version is as loud and never needs more than full scale", () => {
  expect(c.loudness([pk(0, 1000, 1)])).toBeCloseTo(0, 6);
  expect(c.loudness([pk(6, 20, 0.7, "HS")])).toBeCloseTo(6, 0);
  const curve = c.cleanCurve({ bands: [pk(8, 200, 0.7, "LS"), pk(0, 15000, 0.7, "LP")] });
  curve.preamp = c.autoPreamp(curve.bands);
  const flat = c.flatVersion(curve);
  expect(c.peakGain(flat.bands)).toBeCloseTo(0, 6);
  expect(flat.preamp).toBeGreaterThan(curve.preamp);
  expect(flat.preamp).toBeLessThan(12);
});

test("a deep notch is not filled with a spike", () => {
  const freqs = c.logFreqs(400), points = c.response([pk(-12, 4000, 4), pk(-12, 4000, 4)], freqs).map((y, i) => [freqs[i], y]);
  expect(c.peakGain(m.fit(points))).toBeLessThan(8);
});

test("gap to the target and to another headphone", () => {
  const mine = [[20, 5, 1], [200, 3, 1], [2000, 1, 1]], other = [[20, 2, 9], [2000, 4, 9]];
  expect(m.gap(mine)).toEqual([[20, 4], [200, 2], [2000, 0]]);
  expect(m.gap(mine, other).map(([, y]) => Math.round(y * 1e6) / 1e6)).toEqual([3, 0, -3]);
  const list = [{ name: "A", path: "a", source: "X" }, { name: "A long", path: "b", source: "Y" }];
  expect(m.search(list, "a", "Y")[0].source).toBe("Y");
});
