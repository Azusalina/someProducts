import {resolveUserFile} from '../platform/runtime.js';
import path from 'node:path';
import {applyLayout} from './layout.js';
import { FileWatcher } from './watcher.js';
import { readSource } from './files.js';

// Each browser page owns its watcher, render revisions and event subscribers.
export class DocumentSession {
  constructor({ registry, baseDir, interval, memories, state = null }) {
    Object.assign(this, { registry, baseDir, interval, memories, state });
    this.clients = new Set();
    this.generation = 0;
    this.rendering = Promise.resolve();
    this.exporting = false;
    this.layout = state?.layout ?? null;
    this.layoutVersion = state?.layoutVersion || 0;
  }
  sendState() {
    for (const client of this.clients) client.write(`data: ${JSON.stringify(this.state)}\n\n`);
  }
  async openFile(input, { recover = false } = {}) {
    if (typeof input !== 'string' || !input.trim()) throw new Error('Enter a local Markdown or TeX file path.');
    const target = resolveUserFile(input,this.baseDir);
    const module = this.registry.forFile(target);
    if (!recover) await readSource(target); // Invalid paths preserve this page's document.
    const current = ++this.generation;
    this.renderController?.abort();
    let revision = 0, loadedRevision;
    this.watcher?.stop();
    this.watcher = new FileWatcher(target, this.interval);
    this.watcher.on('change', source => {
      const version = ++revision;
      this.renderController?.abort();
      this.rendering = this.rendering.catch(() => {}).then(async () => {
        if (current !== this.generation || version !== revision) return;
        try {
          this.renderController = new AbortController();
          const result = await module.render(source, { filename: target, signal: this.renderController.signal });
          if (current !== this.generation || version !== revision) return;
          await this.watcher.setDependencies(result.dependencies);
          if (current !== this.generation || version !== revision) return;
          if (result.layoutRevision && loadedRevision !== result.layoutRevision) {
            let saved = null;
            try { saved = await this.memories?.restore(result) ?? null; }
            catch (error) { result.warnings.push('Could not restore saved layout: ' + error.message); }
            if (current !== this.generation || version !== revision) return;
            this.layout = saved;
          } else if (!result.layoutRevision) this.layout = null;
          loadedRevision = result.layoutRevision;
          this.baseHtml = result.html;
          const html = result.layoutRevision ? applyLayout(result.html, this.layout) : result.html;
          this.state = { ...result, html, layout:this.layout, layoutVersion:++this.layoutVersion, source, filename: target, module: module.id, updatedAt: new Date().toISOString(), error: null };
        } catch (error) {
          if (current !== this.generation || version !== revision) return;
          this.state = { ...(this.state?.filename === target ? this.state : {}), source, module: module.id, filename: target, error: `Rendering failed: ${error.message}` };
        }
        this.sendState();
      });
    });
    this.watcher.on('unavailable', error => {
      if (current !== this.generation) return;
      revision++;
      this.renderController?.abort();
      this.state = { ...this.state, filename: target, error: error.code === 'ENOENT' ? 'File is missing. Waiting for it to return…' : error.message };
      this.sendState();
    });
    await this.watcher.start();
    await this.rendering;
    return this.state;
  }
  setLayout(layout) {
    this.layout = layout;
    this.state = {...this.state, html:applyLayout(this.baseHtml, layout), layout, layoutVersion:++this.layoutVersion};
  }
  close() {
    this.previewController?.abort();
    this.generation++;
    this.renderController?.abort();
    this.watcher?.stop();
    clearTimeout(this.expiry);
    for (const client of this.clients) client.end();
    this.clients.clear();
    this.state = null;
  }
}
