// Saves each player's progress (coins, shop items, finished missions, visited states) to a JSON file.
// Players are recognised by a random token their browser keeps, so progress survives reconnects
// and server restarts without needing accounts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

export function newProfile() {
  return { coins: 0, owned: [], equipped: {}, done: [], visited: [] };
}

export class ProfileStore {
  constructor(file) {
    this.file = file;
    this.profiles = new Map();
    this._timer = null;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const [token, prof] of Object.entries(saved)) {
        if (TOKEN.test(token)) this.profiles.set(token, { ...newProfile(), ...prof });
      }
    } catch { /* first run */ }
  }

  // Returns [token, profile]. Unknown or missing tokens get a fresh profile.
  open(token) {
    if (typeof token !== 'string' || !TOKEN.test(token)) token = crypto.randomBytes(18).toString('base64url');
    let prof = this.profiles.get(token);
    if (!prof) {
      prof = newProfile();
      this.profiles.set(token, prof);
      this.save();
    }
    return [token, prof];
  }

  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 1500);
  }

  // Write to a temporary file first, then rename, so a crash never leaves a half-written file.
  flush() {
    clearTimeout(this._timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.profiles)));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('Could not save profiles:', err.message);
    }
  }
}
