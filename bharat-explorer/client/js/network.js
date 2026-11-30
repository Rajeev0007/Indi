// WebSocket connection to the game server, with automatic reconnect.
export class Network {
  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.ws = null;
    this.getJoinInfo = () => ({});
    this.retry = 0;
    this.closedByUser = false;
  }

  get url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  // getJoinInfo is called on every (re)connect so the player can resume where they were.
  connect(getJoinInfo) {
    this.getJoinInfo = getJoinInfo;
    this._open();
  }

  _open() {
    const ws = new WebSocket(this.url);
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
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
}
