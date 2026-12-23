import { expect, test } from "bun:test";
import * as c from "./core.js";

const pk = (gain, freq, q, type = "PK") => ({ type, freq, gain, q });
const mine = [pk(3.9, 35, 0.7), pk(2.7, 84, 0.72), pk(3.1, 1537, 1), pk(3.4, 4150, 1), pk(-7, 10961, 0.53, "HS")];
const hex = (s) => Uint8Array.from(s.split(" ").map((x) => parseInt(x, 16)));

test("replies captured from a JA11", () => {
  expect(c.parseBand(c.parseReply(hex("bb 0b 00 00 15 08 04 ff ba 2a d1 00 35 02 b2 ee")).data)).toEqual(mine[4]);
  expect(c.parsePreamp(c.parseReply(hex("bb 0b 00 00 17 02 ff d7 a4 ee")).data)).toBe(-4.1);
  expect(c.parseReply(hex("bb 0b 00 00 15 08 04"))).toBeNull();
});

test("bands survive the wire format", () => {
  for (const type of Object.keys(c.TYPES)) for (const gain of [-12, -0.1, 0, 12]) {
    const b = c.cleanBand({ type, freq: 19999, gain, q: 0.53 });
    expect(c.parseBand(c.bandData(3, b).map((x) => x & 0xff))).toEqual(b);
  }
  expect(c.writePacket(c.CMD.band, c.bandData(4, mine[4])).length).toBe(20);
});

test("response", () => {
  const at = (b, f) => c.response([b], [f])[0];
  expect(at(pk(6, 1000, 1), 1000)).toBeCloseTo(6, 6);
  expect(at(pk(6, 1000, 0.7, "LS"), 1)).toBeCloseTo(6, 2);
  expect(at(pk(6, 1000, 0.7, "LS"), 60000)).toBeCloseTo(0, 2);
  expect(at(pk(-6, 1000, 0.7, "HS"), 60000)).toBeCloseTo(-6, 2);
  expect(at(pk(-6, 1000, 0.7, "HS"), 1)).toBeCloseTo(0, 2);
  expect(at(pk(0, 1000, Math.SQRT1_2, "LP"), 1000)).toBeCloseTo(-3.01, 1);
  expect(at(pk(0, 1000, Math.SQRT1_2, "LP"), 10000)).toBeLessThan(-39);
  expect(at(pk(0, 1000, Math.SQRT1_2, "HP"), 100)).toBeLessThan(-39);
  expect(c.peakGain(mine)).toBeCloseTo(4.91, 1);
});

// The firmware computes passes from tan(); check that the cookbook form is the same filter.
test("passes match the firmware's formula", () => {
  for (const type of ["LP", "HP"]) {
    const { n, d } = c.design(pk(0, 3000, 0.9, type)), K = Math.tan(Math.PI * 3000 / c.SAMPLE_RATE), N = K * K * 0.9 + K + 0.9;
    const b0 = (type === "LP" ? K * K * 0.9 : 0.9) / N;
    expect(n[0] / d[0]).toBeCloseTo(b0, 10);
    expect(d[1] / d[0]).toBeCloseTo(2 * 0.9 * (K * K - 1) / N, 10);
    expect(d[2] / d[0]).toBeCloseTo((K * K * 0.9 - K + 0.9) / N, 10);
  }
});

test("EQ registers", () => {
  // Read from a DAC.
  const regs = [0x5, 0x9b0020, 0x154, 0x16c001a, 0x30258, 0x8350039, 0x8a2, 0x111c0030, 0xbb8, 0x12160030, 0xbb8];
  const bands = [pk(3.2, 155, 0.34), pk(2.6, 364, 0.6, "LS"), pk(5.7, 2101, 2.21), pk(4.8, 4380, 3), pk(4.8, 4630, 3)];
  expect(c.eqEnabled(regs)).toBe(true);
  expect(c.parseRegs(regs)).toEqual(bands);
  expect(bands.flatMap((b, i) => c.bandRegs(i, b))).toEqual(regs.slice(1).map((v, i) => [0x26 + i, v]));
  const odd = [pk(-12, 20000, 10, "HS"), pk(0, 20, 0.1, "LP"), pk(0, 60, 1, "HP"), pk(-0.1, 40000 / 2, 1), pk(12, 20, 1)];
  expect(c.parseRegs([5, ...odd.flatMap((b, i) => c.bandRegs(i, b)).map(([, v]) => v)])).toEqual(odd);
  expect([...c.regPacket("W", 0x26 + c.HOLD, 0x9b001f)]).toEqual([0x26, 0, 0, 0x40, 0x57, 0, 0x1f, 0, 0x9b, 0]);
});

test("level", () => {
  expect(c.presetCut(c.USER, -4.1)).toBe(15.5);
  expect(c.presetCut(c.USER, 0)).toBe(11.5);
  expect(c.presetCut(c.USER, 12)).toBe(0);
  expect(c.autoPreamp(mine)).toBe(6.5);
  for (const gain of [0, 1, 5.3, 12]) {
    const bands = [pk(gain, 100, 1), pk(gain, 110, 1)], auto = c.autoPreamp(bands);
    if (c.peakGain(bands) <= 23.5) expect(c.presetCut(c.USER, auto)).toBeGreaterThanOrEqual(c.peakGain(bands) - 1e-6);
  }
});

test("text and links", () => {
  const curve = c.cleanCurve({ preamp: 6.5, bands: [...mine.slice(0, 4), pk(0, 18000, 0.71, "LP")] });
  expect(c.parseText(c.toText(curve)).bands).toEqual(curve.bands);
  expect(c.decodeLink(c.encodeLink("IE 200 ~ é", curve))).toEqual({ name: "IE 200 ~ é", curve });
  expect(() => c.decodeLink("2~x")).toThrow();
  expect(() => c.decodeLink("1~x~0~PK,abc,1,1~PK,1,1,1~PK,1,1,1~PK,1,1,1~PK,1,1,1")).toThrow();
  const auto = c.parseText("Preamp: -6.1 dB\nFilter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70\nFilter 2: OFF PK Fc 1 Hz Gain 1 dB Q 1\nFilter 3: ON NO Fc 60 Hz");
  expect(auto.bands).toEqual([pk(5.5, 105, 0.7, "LS")]);
  expect(auto.skipped.length).toBe(1);
  const many = Array.from({ length: 10 }, (_, i) => pk(i, 100 * (i + 1), 1));
  expect(c.strongest(many).map((b) => b.gain)).toEqual([5, 6, 7, 8, 9]);
});
