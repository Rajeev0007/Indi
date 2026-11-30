// Minimal RFC 6455 WebSocket server (text frames only), so the server has no npm dependencies.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function acceptUpgrade(req, socket, { maxPayload = 16 * 1024 } = {}) {
  const key = req.headers['sec-websocket-key'];
  const upgrade = (req.headers.upgrade || '').toLowerCase();
  if (upgrade !== 'websocket' || !key || req.headers['sec-websocket-version'] !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  return new WSConnection(socket, maxPayload);
}

export class WSConnection extends EventEmitter {
  constructor(socket, maxPayload) {
    super();
    this.socket = socket;
    this.maxPayload = maxPayload;
    this.buf = Buffer.alloc(0);
    this.fragments = null;
    this.open = true;
    this.lastSeen = Date.now();
    socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._onClosed());
    socket.on('error', () => this._onClosed());
  }

  get bufferedAmount() {
    return this.socket.writableLength;
  }

  send(text) {
    if (!this.open) return;
    this._writeFrame(0x1, Buffer.from(text, 'utf8'));
  }

  ping() {
    if (this.open) this._writeFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (!this.open) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    this._writeFrame(0x8, payload);
    this.socket.end();
    this._onClosed();
  }

  terminate() {
    this.socket.destroy();
    this._onClosed();
  }

  _onClosed() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }

  _writeFrame(opcode, payload) {
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x80 | opcode, len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    this.socket.write(Buffer.concat([header, payload]));
  }

  _onData(chunk) {
    this.lastSeen = Date.now();
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    if (this.buf.length > this.maxPayload * 4) return this.close(1009);

    while (this.open && this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxPayload)) return this.close(1009);
        len = Number(big);
        offset = 10;
      }
      if (!masked) return this.close(1002); // clients must mask frames
      if (len > this.maxPayload) return this.close(1009);
      if (this.buf.length < offset + 4 + len) return;

      const mask = this.buf.subarray(offset, offset + 4);
      const payload = Buffer.from(this.buf.subarray(offset + 4, offset + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(offset + 4 + len);
      this._handleFrame(fin, opcode, payload);
    }
  }

  _handleFrame(fin, opcode, payload) {
    switch (opcode) {
      case 0x0: // continuation
        if (!this.fragments) return this.close(1002);
        this.fragments.push(payload);
        if (this.fragments.reduce((n, b) => n + b.length, 0) > this.maxPayload) return this.close(1009);
        if (fin) {
          const msg = Buffer.concat(this.fragments).toString('utf8');
          this.fragments = null;
          this.emit('message', msg);
        }
        break;
      case 0x1: // text
        if (fin) this.emit('message', payload.toString('utf8'));
        else this.fragments = [payload];
        break;
      case 0x2: // binary: not used by this game
        this.close(1003);
        break;
      case 0x8:
        this.close(1000);
        break;
      case 0x9:
        if (this.open) this._writeFrame(0xa, payload);
        break;
      case 0xa:
        break;
      default:
        this.close(1002);
    }
  }
}
