// Verifies the prebuilt Barcarolle site before Pages packaging.
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const site = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'site'));
const html = await readFile(path.join(site, 'index.html'), 'utf8');
const m = html.match(/const D = (\{.*?\});\n\(function\(\)\{/s);
assert.ok(m, 'data payload not found');
const D = JSON.parse(m[1]);
assert.equal(D.score, null, 'score data must not be published (copyrighted edition)');
assert.ok(!/assets\/score\//.test(html.replace("'assets/score/'+sys.file", '')), 'score image reference in the public page');
assert.ok(D.notes.length > 1500 && D.sounds.length > 1500, 'note data');
for (const n of D.notes) assert.ok(n[9] >= 1 && n[9] <= 5, `finger missing for note ${n[0]}`);
assert.ok(html.includes('class HandStage'), 'hands renderer not inlined');
const names = ['A0', 'C1', 'Ds1', 'Fs1', 'A1', 'C2', 'Ds2', 'Fs2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6', 'Ds6', 'Fs6', 'A6', 'C7', 'Ds7', 'Fs7', 'A7', 'C8'];
for (const n of names) assert.ok((await stat(path.join(site, 'samples', n + '.mp3'))).size > 1000, `sample ${n}`);
if (D.video && D.video.file) {
  assert.ok((await stat(path.join(site, D.video.file))).size > 1e6, 'video file');
  assert.ok(D.video.chapters.length > 5, 'video chapters');
}
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) await walk(f);
    else assert.ok(!/\.(png|jpe?g|pdf)$/i.test(e.name), `unexpected image/PDF in the public site: ${path.relative(site, f)}`);
  }
}
await walk(site);
console.log(`Barcarolle: ${D.notes.length} notes with fingers, ${names.length} samples${D.video && D.video.file ? ', video' : ''}; no score images`);
