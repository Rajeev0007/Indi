// Offline (solo) play: runs the real game engine inside the page, connected through an in-memory
// "socket" that behaves like the WebSocket to the server. Progress is saved in this device's storage.
import { Game } from './shared/engine/game.js';

const PREFIX = 'bharat.offline.';

class DeviceStorage {
  read(name) {
    try { return localStorage.getItem(PREFIX + name); } catch { return null; }
  }

  write(name, text) {
    try { localStorage.setItem(PREFIX + name, text); } catch (err) { console.warn('Could not save offline progress', err); }
  }
}

let game = null;
function engine() {
  if (!game) game = new Game({ storage: new DeviceStorage() });
  return game;
}

// Messages are delivered asynchronously, like over a network, so the game code runs the same way.
const later = (fn) => setTimeout(fn, 0);

// The server-side end of the connection (what the engine sees).
class EngineEnd {
  constructor() {
    this.handlers = { message: [], close: [] };
    this.open = true;
    this.lastSeen = Date.now();
    this.bufferedAmount = 0;
    this.ip = 'local';
    this.peer = null;
  }

  on(event, fn) { (this.handlers[event] ||= []).push(fn); }
  emit(event, arg) { for (const fn of this.handlers[event] || []) fn(arg); }
  send(text) { if (this.open) later(() => this.peer._receive(text)); }
  ping() { this.lastSeen = Date.now(); } // always alive
  close() { this.terminate(); }
  terminate() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
    later(() => this.peer._closed());
  }
}

// The client-side end (looks like a WebSocket to network.js).
export class LocalSocket {
  constructor() {
    this.readyState = 0;
    this.onopen = this.onmessage = this.onclose = null;
    this.end = new EngineEnd();
    this.end.peer = this;
    later(() => {
      engine().addConnection(this.end, 'local');
      this.readyState = 1;
      this.onopen?.();
    });
  }

  send(text) {
    if (this.readyState !== 1) return;
    this.end.lastSeen = Date.now();
    later(() => this.end.emit('message', text));
  }

  close() {
    this.end.terminate();
  }

  _receive(text) { if (this.readyState === 1) this.onmessage?.({ data: text }); }
  _closed() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.();
  }
}

// Saves progress straight away (the engine normally waits a moment), e.g. when the app is closed.
export function flushOffline() {
  if (game) game.profiles.flush();
}
