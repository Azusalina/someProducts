import path from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {mkdir, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {normalizeLayout} from './layout.js';

function defaultDirectory() {
  const root = process.platform === 'win32'
    ? process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local')
    : process.env.XDG_DATA_HOME || path.join(homedir(), '.local', 'share');
  return path.join(root, 'toolkit', 'layouts');
}

export class LayoutMemories {
  constructor(directory = defaultDirectory()) {
    this.directory = directory;
    this.pending = Promise.resolve();
  }
  file(revision) {
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) throw new Error('Invalid layout revision.');
    return path.join(this.directory, revision + '.json');
  }
  async restore(state) {
    await this.pending;
    try {
      const record = JSON.parse(await readFile(this.file(state.layoutRevision), 'utf8'));
      return normalizeLayout(record.layout, state);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }
  save(revision, filename, layout) {
    const target = this.file(revision);
    const operation = this.pending.then(async () => {
      if (!layout) return rm(target, {force:true});
      await mkdir(this.directory, {recursive:true, mode:0o700});
      const temp = target + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(temp, JSON.stringify({filename, updatedAt:new Date().toISOString(), layout}), {mode:0o600, flag:'wx'});
        await rename(temp, target);
      } finally {
        await rm(temp, {force:true});
      }
    });
    this.pending = operation.catch(() => {});
    return operation;
  }
  async list() {
    await this.pending;
    let files;
    try { files = await readdir(this.directory); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const records = [];
    for (const name of files.filter(name => /^[a-f0-9]{64}\.json$/.test(name))) {
      const revision = name.slice(0, -5);
      try {
        const {filename, updatedAt} = JSON.parse(await readFile(this.file(revision), 'utf8'));
        records.push({revision, filename, updatedAt});
      } catch (error) {
        if (error.code !== 'ENOENT') records.push({revision, filename:null, updatedAt:null});
      }
    }
    return records.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }
}
