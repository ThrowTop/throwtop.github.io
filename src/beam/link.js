// The connection between the two browsers: a WebRTC data channel, set up through the signalling
// server. The sender ("host") makes one per receiver ("guest").
//
// On the channel, text is JSON and binary is file content:
//   host   {"files": [{path, size}]}       after opening, and again when files are added; a long list
//                                          comes in parts, all but the last with "more": true
//   guest  {"from", "to", "offset"}        send files from <= index < to, the first from that byte
//   host   {"file": index}, <bytes>..., {"end": index} for each, or {"failed": index}
//   guest  {"ack": bytes}                  written so far, counted from this request
//   guest  {"done": true}                  everything it asked for is stored
//
// The beam app is the same kind of host (src/web_link.cpp there), so change both together.

import { listMessages, openCode, randomToken } from "./core.js";

const ICE = { iceServers: [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }] };
const PIECE = 64 * 1024;
const READ = 1024 * 1024;
const MAX_BUFFERED = 4 * READ; // In the browser's send queue
const MAX_UNWRITTEN = 32 * READ; // On its way to the receiver's disk
const CONNECT_TIMEOUT = 25000;

// A signalling connection that comes back by itself.
class Signal {
  #socket; #retry = 1000; #closed = false; #ping; #timer; #sending = Promise.resolve(); #receiving = Promise.resolve();
  constructor(query, crypto, on) {
    this.query = query;
    this.crypto = crypto;
    this.on = on;
    this.me = query ? "host" : "guest";
    this.#connect();
  }
  #connect() {
    const base = location.origin.replace(/^http/, "ws");
    const socket = (this.#socket = new WebSocket(`${base}/beam/signal/${this.crypto.room}${this.query}`));
    socket.onopen = () => {
      this.#retry = 1000;
      this.#ping = setInterval(() => socket.send("ping"), 30000);
      this.on.open?.();
    };
    socket.onmessage = ({ data }) => {
      if (data === "pong") return;
      this.#receiving = this.#receiving.then(async () => {
        const message = JSON.parse(data);
        if (message.refused) return this.#refused();
        if (message.data) message.data = await this.crypto.open(this.me === "host" ? "guest" : "host", message.data);
        if (!this.#closed) await this.on.message(message);
      }).catch((error) => console.warn("beam: ignored a message", error));
    };
    socket.onclose = () => {
      clearInterval(this.#ping);
      if (this.#closed) return;
      this.on.lost?.();
      this.#timer = setTimeout(() => this.#connect(), this.#retry);
      this.#retry = Math.min(this.#retry * 2, 30000);
    };
  }
  #refused() {
    if (this.#closed) return;
    this.close();
    this.on.refused();
  }
  // In order, although sealing is asynchronous.
  send(value, to) {
    this.#sending = this.#sending.then(async () => {
      const data = await this.crypto.seal(this.me, value);
      if (this.#socket.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify({ to, data }));
    });
  }
  close() {
    this.#closed = true;
    clearTimeout(this.#timer);
    clearInterval(this.#ping);
    this.#socket.close();
  }
}

function trackState(peer, on) {
  const timer = setTimeout(() => peer.connectionState !== "connected" && on.failed(), CONNECT_TIMEOUT);
  peer.addEventListener("connectionstatechange", () => {
    if (peer.connectionState === "connected") clearTimeout(timer);
    if (peer.connectionState === "failed" || peer.connectionState === "closed") clearTimeout(timer), on.failed();
  });
}

// ---- Sender ----

export class Share {
  files = [];
  guests = new Map(); // id → { peer, channel, state, sent, total }
  #token = randomToken();
  constructor(code, onchange) {
    this.code = code;
    this.onchange = onchange;
    this.state = "connecting";
  }
  async start() {
    this.signal = new Signal(`?host=${this.#token}`, await openCode(this.code), {
      open: () => this.#set("ready"),
      lost: () => this.#set("connecting"),
      refused: () => this.#set("refused"),
      message: (message) => this.#signalled(message),
    });
  }
  add(files) {
    this.files.push(...files);
    for (const { channel } of this.guests.values()) if (channel.readyState === "open") this.#sendList(channel);
    this.onchange();
  }
  stop() {
    this.signal?.close();
    for (const { peer } of this.guests.values()) peer.close();
    this.guests.clear();
  }
  #set(state) { this.state = state; this.onchange(); }
  #sendList(channel) {
    for (const message of listMessages(this.files.map(({ path, file }) => ({ path, size: file.size })))) channel.send(message);
  }

  async #signalled({ from, data, left }) {
    if (left) {
      const guest = this.guests.get(left);
      // Connected ones no longer need the signalling server.
      if (guest && guest.state === "connecting") this.#end(left, guest, null);
      return;
    }
    if (data.hello) return this.#offer(from);
    const guest = this.guests.get(from);
    if (!guest) return;
    if (data.answer) await guest.peer.setRemoteDescription(data.answer);
    if (data.candidate) await guest.peer.addIceCandidate(data.candidate);
  }

  async #offer(id) {
    this.guests.get(id)?.peer.close();
    const peer = new RTCPeerConnection(ICE);
    const channel = peer.createDataChannel("beam");
    channel.binaryType = "arraybuffer";
    channel.bufferedAmountLowThreshold = MAX_BUFFERED / 2;
    const guest = { peer, channel, state: "connecting", written: 0, total: 0, run: 0, wake: null };
    this.guests.set(id, guest);
    trackState(peer, { failed: () => this.#end(id, guest, guest.state === "connecting" ? "failed" : "left") });
    peer.onicecandidate = ({ candidate }) => candidate && this.signal.send({ candidate }, id);
    const wake = () => guest.wake?.();
    channel.onbufferedamountlow = wake;
    channel.onclose = () => { wake(); this.#end(id, guest, "left"); };
    channel.onopen = () => {
      guest.state = "connected";
      this.#sendList(channel);
      this.onchange();
    };
    channel.onmessage = ({ data }) => {
      if (typeof data !== "string") return;
      const message = JSON.parse(data);
      if (message.from !== undefined) this.#send(guest, message.from, message.to, message.offset);
      if (Number.isSafeInteger(message.ack)) guest.written = message.ack, wake();
      if (message.done) guest.state = "done";
      this.onchange();
    };
    await peer.setLocalDescription();
    this.signal.send({ offer: peer.localDescription }, id);
    this.onchange();
  }

  // state null: it never got anywhere, so nothing to show.
  #end(id, guest, state) {
    if (this.guests.get(id) !== guest || guest.ended) return;
    guest.ended = true;
    if (guest.state !== "done") guest.state = state;
    guest.peer.close();
    if (!state) this.guests.delete(id);
    this.onchange();
  }

  async #send(guest, from, to, offset) {
    const run = ++guest.run; // A newer request replaces this one.
    if (![from, to].every(Number.isSafeInteger) || from < 0 || from >= to || to > this.files.length) return guest.peer.close();
    const files = this.files.slice(from, to).map(({ file }, i) => [from + i, file]);
    if (!Number.isSafeInteger(offset) || offset < 0) return guest.peer.close();
    const { channel } = guest;
    guest.state = "sending";
    guest.written = 0;
    guest.total = files.reduce((sum, [, file]) => sum + file.size, -offset);
    guest.count = files.length;
    let sent = 0;
    const active = () => channel.readyState === "open" && guest.run === run;
    for (const [index, file] of files) {
      if (!active()) return;
      channel.send(JSON.stringify({ file: index }));
      try {
        for (let at = offset; at < file.size; at += READ) {
          const block = await file.slice(at, at + READ).arrayBuffer();
          while (active() && (channel.bufferedAmount > MAX_BUFFERED || sent - guest.written > MAX_UNWRITTEN)) {
            await new Promise((resolve) => { guest.wake = resolve; });
          }
          if (!active()) return;
          for (let i = 0; i < block.byteLength; i += PIECE) channel.send(new Uint8Array(block, i, Math.min(PIECE, block.byteLength - i)));
          sent += block.byteLength;
        }
        channel.send(JSON.stringify({ end: index }));
      } catch (error) {
        console.warn("beam: could not read", file.name, error); // Changed or deleted since it was chosen
        if (active()) channel.send(JSON.stringify({ failed: index }));
      }
      offset = 0;
    }
  }
}

// ---- Receiver ----

export class Receive {
  state = "connecting"; // waiting: the sender is not there; connected; failed; refused
  files = null;
  #peer = null; #channel = null; #hostHere = false; #list = [];
  constructor(code, on) {
    this.code = code;
    this.on = on; // change(), text(message), bytes(data)
  }
  async start() {
    this.signal = new Signal("", await openCode(this.code), {
      refused: () => this.#set("refused"),
      message: (message) => this.#signalled(message),
    });
  }
  stop() {
    this.signal?.close();
    this.#drop();
  }
  send(message) {
    if (this.#channel?.readyState === "open") this.#channel.send(JSON.stringify(message));
  }
  retry() {
    this.#drop();
    this.#set(this.#hostHere ? "connecting" : "waiting");
    if (this.#hostHere) this.signal.send({ hello: true });
  }
  #set(state) { this.state = state; this.on.change(); }
  #drop() {
    const peer = this.#peer;
    this.#peer = this.#channel = null;
    peer?.close();
  }
  async #signalled({ host, data }) {
    if (host !== undefined) {
      this.#hostHere = host;
      if (this.state !== "connected") this.retry();
      return;
    }
    if (data.offer) return this.#answer(data.offer);
    if (data.candidate) await this.#peer?.addIceCandidate(data.candidate);
  }
  #text(message) {
    if (message.files) {
      this.#list = this.#list.concat(message.files);
      if (message.more && this.#list.length <= 100000) return;
      message = { files: this.#list };
      this.#list = [];
    }
    this.on.text(message);
  }
  async #answer(offer) {
    this.#drop();
    const peer = (this.#peer = new RTCPeerConnection(ICE));
    const lost = (state) => {
      if (this.#peer !== peer) return;
      this.#drop();
      this.#set(state);
      // A dropped connection comes back by itself; one that never worked would only fail again.
      if (state === "lost") setTimeout(() => this.state === "lost" && this.retry(), 1000);
    };
    trackState(peer, { failed: () => lost(this.state === "connected" ? "lost" : "failed") });
    peer.onicecandidate = ({ candidate }) => candidate && this.signal.send({ candidate });
    peer.ondatachannel = ({ channel }) => {
      this.#channel = channel;
      this.#list = [];
      channel.binaryType = "arraybuffer";
      channel.onclose = () => lost("lost");
      channel.onmessage = ({ data }) => {
        if (this.#peer !== peer) return;
        if (typeof data === "string") this.#text(JSON.parse(data));
        else this.on.bytes(data);
      };
      this.#set("connected");
    };
    await peer.setRemoteDescription(offer);
    await peer.setLocalDescription();
    this.signal.send({ answer: peer.localDescription });
  }
}
