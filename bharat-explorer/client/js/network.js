// Connection to the game: a WebSocket to the server (online), or the built-in engine (offline).
import { LocalSocket } from './offline.js';

export class Network {
  constructor({ onMessage, onStatus }) {
    this.mode = 'online'; // 'online' | 'offline'
    this.serverUrl = ''; // online server, e.g. https://mygame.up.railway.app (default: this page's server)
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.ws = null;
    this.getJoinInfo = () => ({});
    this.retry = 0;
    this.closedByUser = false;
  }

  get url() {
    const base = new URL(this.serverUrl || location.href);
    return `${base.protocol === 'https:' ? 'wss:' : 'ws:'}//${base.host}/ws`;
  }

  // getJoinInfo is called on every (re)connect so the player can resume where they were.
  connect(getJoinInfo, mode = 'online') {
    this.getJoinInfo = getJoinInfo;
    this.mode = mode;
    this._open();
  }

  _open() {
    const ws = this.mode === 'offline' ? new LocalSocket() : new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus('online');
      ws.send(JSON.stringify({ t: 'join', ...this.getJoinInfo() }));
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      this.onMessage(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.closedByUser) return;
      this.onStatus('offline');
      const delay = Math.min(10000, 1000 * 2 ** this.retry++);
      setTimeout(() => this._open(), delay);
    };
  }

  send(msg) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
  }
}
