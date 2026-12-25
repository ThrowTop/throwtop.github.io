// Introduces the two browsers of a /beam link to each other. It passes on a few KB of
// connection setup, encrypted with the key in the link, and never sees a file.
//
//   GET /beam/signal/<room>?host=<token>   the sender; the token lets only it reconnect as host
//   GET /beam/signal/<room>                a receiver
//
// To a receiver:   {"host": true|false} when the sender comes or goes, {"data": ...} from it
// From a receiver: {"data": ...}
// To the sender:   {"from": id, "data": ...}, {"left": id}
// From the sender: {"to": id, "data": ...}
// To either:       {"refused": reason}, and nothing after it. A close code would not do: one sent
//                  while the connection is still being accepted does not reach the browser.

import { DurableObject } from "cloudflare:workers";

const MAX_MESSAGE = 32 * 1024;
const MAX_RECEIVERS = 16;
const MAX_MESSAGES = 200; // From one receiver
const ORIGIN = /^https?:\/\/throwtop\.dev$|^http:\/\/localhost:\d+$/;

export default {
  fetch(request, env) {
    const room = new URL(request.url).pathname.match(/^\/beam\/signal\/([\w-]{22})$/)?.[1];
    if (!room) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const origin = request.headers.get("Origin"); // Programs send none.
    if (origin && !ORIGIN.test(origin)) return new Response("Forbidden", { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  fetch(request) {
    const { 0: client, 1: server } = new WebSocketPair();
    const token = new URL(request.url).searchParams.get("host")?.slice(0, 64);
    this.ctx.acceptWebSocket(server);
    if (token) this.addHost(server, token);
    else this.addReceiver(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  addHost(socket, token) {
    const current = this.host();
    if (current && current.deserializeAttachment().token !== token) return this.refuse(socket, "taken");
    if (current) this.refuse(current, "replaced");
    socket.serializeAttachment({ token });
    for (const receiver of this.receivers()) send(receiver, { host: true });
  }

  addReceiver(socket) {
    if (this.receivers().length >= MAX_RECEIVERS) return this.refuse(socket, "full");
    socket.serializeAttachment({ id: crypto.randomUUID(), count: 0 });
    send(socket, { host: Boolean(this.host()) });
  }

  webSocketMessage(socket, text) {
    const self = socket.deserializeAttachment();
    if (!self) return;
    let message;
    try {
      if (typeof text === "string" && text.length <= MAX_MESSAGE) message = JSON.parse(text);
    } catch {}
    if (typeof message?.data !== "string") return this.leave(socket, "bad message");
    if (self.token) {
      const receiver = this.receivers().find((other) => other.deserializeAttachment().id === message.to);
      if (receiver) send(receiver, { data: message.data });
      return;
    }
    if (++self.count > MAX_MESSAGES) return this.leave(socket, "too many messages");
    socket.serializeAttachment(self);
    const host = this.host();
    if (host) send(host, { from: self.id, data: message.data });
  }

  webSocketClose(socket) {
    this.leave(socket);
  }

  webSocketError(socket) {
    this.leave(socket);
  }

  leave(socket, reason) {
    const self = socket.deserializeAttachment();
    this.refuse(socket, reason);
    if (self?.token) for (const receiver of this.receivers()) send(receiver, { host: false });
    else if (self) {
      const host = this.host();
      if (host) send(host, { left: self.id });
    }
  }

  // A closing socket is still listed for a while; without its attachment it is nobody.
  refuse(socket, reason) {
    socket.serializeAttachment(null);
    if (reason) send(socket, { refused: reason });
    try { socket.close(1000); } catch {}
  }

  host() {
    return this.ctx.getWebSockets().find((socket) => socket.deserializeAttachment()?.token);
  }

  receivers() {
    return this.ctx.getWebSockets().filter((socket) => socket.deserializeAttachment()?.id);
  }
}

function send(socket, message) {
  try { socket.send(JSON.stringify(message)); } catch {}
}
