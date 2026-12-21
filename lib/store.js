import fs from 'node:fs';
import path from 'node:path';

export class AtomicJsonStore {
  constructor(filePath, defaultData) {
    this.filePath = filePath;
    this.defaultData = defaultData;
    this.data = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        if (raw.trim()) {
          return { ...structuredClone(this.defaultData), ...JSON.parse(raw) };
        }
      }
    } catch {}
    return structuredClone(this.defaultData);
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const payload = JSON.stringify(this.data, null, 2) + '\n';
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(tmp, payload, 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      try { fs.unlinkSync(tmp); } catch {}
      fs.writeFileSync(this.filePath, payload, 'utf8');
    }
  }
}
