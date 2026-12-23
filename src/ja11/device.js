import { BANDS, CMD, EQ_REGS, HOLD, PRODUCTS, REG_REPORT, REPORT, VENDOR, bandData, bandRegs, parseBand, parsePreamp, parseReg, parseReply, preampData, readPacket, regPacket, writePacket } from "./core.js";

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
      if (!this.#waiting || this.#waiting.report !== reportId) return;
      if (reportId === REG_REPORT) {
        const reply = data.byteLength >= 10 && parseReg(data);
        if (reply && this.#waiting.accept(reply)) this.#waiting.resolve(reply.value);
      } else if (reportId === REPORT) {
        const reply = parseReply(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
        if (reply && this.#waiting.accept(reply)) this.#waiting.resolve(reply.data);
      }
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

  async #exchange(report, packet, accept) {
    for (let attempt = 0; ; attempt++) {
      let timer;
      const reply = new Promise((resolve, reject) => {
        this.#waiting = { report, resolve, accept };
        timer = setTimeout(() => reject(new Error("The DAC did not answer.")), 600);
      });
      reply.catch(() => {});
      try {
        await this.#hid.sendReport(report, packet);
        return await reply;
      } catch (error) {
        if (attempt === 2 || !this.#hid.opened) throw error;
      } finally {
        clearTimeout(timer);
        this.#waiting = null;
      }
    }
  }

  #ask(cmd, data, accept = () => true) {
    return this.#exchange(REPORT, readPacket(cmd, data), (r) => r.cmd === cmd && accept(r.data));
  }
  #register(op, index, value) {
    return this.#exchange(REG_REPORT, regPacket(op, index, value), (r) => r.op === op && r.index === index);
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
  // Changes any number of bands with a single filter reload. The DAC's own copy, which saving uses, stays as it was.
  loadBands(changes) {
    return this.#run(async () => {
      const regs = changes.flatMap(([i, band]) => bandRegs(i, band)), last = regs.pop();
      for (const [index, value] of regs) await this.#hid.sendReport(REG_REPORT, regPacket("W", index + HOLD, value));
      await this.#register("W", ...last);
    });
  }
  readRegisters(list = EQ_REGS) {
    return this.#run(async () => {
      const values = [];
      for (const index of list) values.push(await this.#register("R", index));
      return values;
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
