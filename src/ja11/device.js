import { BANDS, CMD, PRODUCTS, REPORT, VENDOR, bandData, parseBand, parsePreamp, parseReply, preampData, readPacket, writePacket } from "./core.js";

export const supported = "hid" in navigator;
const filters = PRODUCTS.map((productId) => ({ vendorId: VENDOR, productId }));
const matches = (d) => d.vendorId === VENDOR && PRODUCTS.includes(d.productId);
const hasReport = (d) => d.collections.some((c) => c.outputReports?.some((r) => r.reportId === REPORT));

// One request at a time: the firmware holds a single pending reply.
export class Device {
  #hid; #queue = Promise.resolve(); #waiting = null;

  constructor(hid) {
    this.#hid = hid;
    hid.oninputreport = ({ reportId, data }) => {
      if (reportId !== REPORT || !this.#waiting) return;
      const reply = parseReply(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      if (reply && this.#waiting.accept(reply)) this.#waiting.resolve(reply.data);
    };
  }

  static async granted() {
    return (await navigator.hid.getDevices()).find((d) => matches(d) && hasReport(d));
  }
  static async request() {
    return (await navigator.hid.requestDevice({ filters })).find(hasReport);
  }
  static async open(hid) {
    if (!hid.opened) await hid.open();
    return new Device(hid);
  }

  is(hid) { return this.#hid === hid; }
  async close() { this.#hid.oninputreport = null; if (this.#hid.opened) await this.#hid.close(); }

  #run(job) {
    const result = this.#queue.then(job);
    this.#queue = result.catch(() => {});
    return result;
  }
  #send(packet) { return this.#hid.sendReport(REPORT, packet); }

  async #ask(cmd, data, accept = () => true) {
    for (let attempt = 0; ; attempt++) {
      let timer;
      const reply = new Promise((resolve, reject) => {
        this.#waiting = { resolve, accept: (r) => r.cmd === cmd && accept(r.data) };
        timer = setTimeout(() => reject(new Error("The DAC did not answer.")), 600);
      });
      reply.catch(() => {});
      try {
        await this.#send(readPacket(cmd, data));
        return await reply;
      } catch (error) {
        if (attempt === 2 || !this.#hid.opened) throw error;
      } finally {
        clearTimeout(timer);
        this.#waiting = null;
      }
    }
  }

  read(cmd, data = []) { return this.#run(() => this.#ask(cmd, data)); }
  write(cmd, data) { return this.#run(() => this.#send(writePacket(cmd, data))); }

  readBand(i) { return this.#run(async () => parseBand(await this.#ask(CMD.band, [i], (d) => d[0] === i))); }
  // Writes, then reads back. The read also paces a drag to what the DAC can take.
  writeBand(i, band) {
    return this.#run(async () => {
      await this.#send(writePacket(CMD.band, bandData(i, band)));
      return parseBand(await this.#ask(CMD.band, [i], (d) => d[0] === i));
    });
  }
  async readBands() {
    const bands = [];
    for (let i = 0; i < BANDS; i++) bands.push(await this.readBand(i));
    return bands;
  }
  async readPreamp() { return parsePreamp(await this.read(CMD.preamp)); }
  writePreamp(db) { return this.write(CMD.preamp, preampData(db)); }
}
