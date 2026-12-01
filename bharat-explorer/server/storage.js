// Saves game data as files in DATA_DIR. Writes go to a temporary file first, then rename,
// so a crash never leaves a half-written file.
import fs from 'node:fs';
import path from 'node:path';

export class FileStorage {
  constructor(dir) {
    this.dir = dir;
  }

  read(name) {
    try {
      return fs.readFileSync(path.join(this.dir, name), 'utf8');
    } catch {
      return null;
    }
  }

  write(name, text) {
    fs.mkdirSync(this.dir, { recursive: true });
    const file = path.join(this.dir, name);
    fs.writeFileSync(file + '.tmp', text);
    fs.renameSync(file + '.tmp', file);
  }
}
