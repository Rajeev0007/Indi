// Chat safety: a word filter (English and romanised Hindi), link blocking, reports and bans.
import fs from 'node:fs';
import path from 'node:path';

// Kept short and to the point. Extend it with BLOCKED_WORDS=word1,word2 in the environment.
// Words are matched as whole words after removing repeated letters and common look-alike symbols,
// so "f*ck", "fuuuck" and "fck" are caught but normal words containing the letters are not.
const BASE_WORDS = [
  // English
  'fuck', 'fck', 'fuk', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'cunt', 'whore', 'slut', 'retard', 'nigger', 'nigga', 'faggot', 'rape', 'rapist', 'porn',
  // Romanised Hindi / Hinglish
  'chutiya', 'chutia', 'chootiya', 'madarchod', 'mc', 'bc', 'behenchod', 'bhenchod', 'bhosdike', 'bhosdi', 'bhosda', 'gandu', 'gaandu', 'lund', 'lauda', 'loda', 'lodu',
  'randi', 'haramkhor', 'chodu', 'jhant', 'raand', 'chinal',
];

const LEET = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '*': '' };

function normalise(word) {
  let w = word.toLowerCase();
  w = w.replace(/[0134578@$!*]/g, (c) => LEET[c] ?? c);
  w = w.replace(/[^a-z\u0900-\u097f]/g, '');
  return w.replace(/(.)\1+/g, '$1'); // "fuuuck" -> "fuck"
}

export class Moderation {
  constructor(dataDir) {
    const extra = (process.env.BLOCKED_WORDS || '').split(',').map((w) => w.trim()).filter(Boolean);
    this.words = new Set([...BASE_WORDS, ...extra].map(normalise));
    this.bansFile = path.join(dataDir, 'bans.json');
    this.reportsFile = path.join(dataDir, 'reports.jsonl');
    this.bans = { tokens: [], ips: [] };
    try {
      const b = JSON.parse(fs.readFileSync(this.bansFile, 'utf8'));
      this.bans = { tokens: b.tokens || [], ips: b.ips || [] };
    } catch { /* none yet */ }
    this._pruneReports();
  }

  // Reports are kept for 90 days (see the privacy policy).
  _pruneReports() {
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    try {
      const lines = fs.readFileSync(this.reportsFile, 'utf8').split('\n').filter(Boolean);
      const keep = lines.filter((l) => { try { return Date.parse(JSON.parse(l).at) >= cutoff; } catch { return false; } });
      if (keep.length !== lines.length) fs.writeFileSync(this.reportsFile, keep.map((l) => l + '\n').join(''));
    } catch { /* no reports yet */ }
  }

  isBlockedWord(word) {
    // Check the word as typed and without surrounding punctuation ("f*ck" vs "fuck!").
    const trimmed = word.replace(/^[^a-z0-9\u0900-\u097f]+|[^a-z0-9\u0900-\u097f*]+$/gi, '');
    return [word, trimmed].some((w) => {
      const n = normalise(w);
      return n.length > 0 && this.words.has(n);
    });
  }

  // Returns the text with bad words replaced by stars and links removed.
  cleanText(text) {
    let out = text.replace(/\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|in|net|org|io|xyz|gg|me|co|ly|tk)\b\S*/gi, '[link removed]');
    out = out.replace(/[^\s]+/g, (w) => (this.isBlockedWord(w) ? '*'.repeat(Math.min(w.length, 6)) : w));
    return out;
  }

  // Names with bad words are not allowed. Whole words only, so real names such as
  // "Kshitij" or "Dickson" are not blocked by accident.
  isNameAllowed(name) {
    return !name.split(/[\s_.-]+/).some((w) => this.isBlockedWord(w));
  }

  isBanned(token, ip) {
    return this.bans.tokens.includes(token) || this.bans.ips.includes(ip);
  }

  ban({ token, ip }) {
    if (token && !this.bans.tokens.includes(token)) this.bans.tokens.push(token);
    if (ip && !this.bans.ips.includes(ip)) this.bans.ips.push(ip);
    this._saveBans();
  }

  unban({ token, ip }) {
    this.bans.tokens = this.bans.tokens.filter((t) => t !== token);
    this.bans.ips = this.bans.ips.filter((i) => i !== ip);
    this._saveBans();
  }

  _saveBans() {
    try {
      fs.mkdirSync(path.dirname(this.bansFile), { recursive: true });
      fs.writeFileSync(this.bansFile + '.tmp', JSON.stringify(this.bans, null, 2));
      fs.renameSync(this.bansFile + '.tmp', this.bansFile);
    } catch (err) {
      console.error('Could not save bans:', err.message);
    }
  }

  addReport(report) {
    try {
      fs.mkdirSync(path.dirname(this.reportsFile), { recursive: true });
      fs.appendFileSync(this.reportsFile, JSON.stringify({ ...report, at: new Date().toISOString() }) + '\n');
    } catch (err) {
      console.error('Could not save report:', err.message);
    }
  }

  recentReports(limit = 200) {
    try {
      const lines = fs.readFileSync(this.reportsFile, 'utf8').trim().split('\n').filter(Boolean);
      return lines.slice(-limit).map((l) => JSON.parse(l)).reverse();
    } catch {
      return [];
    }
  }
}
