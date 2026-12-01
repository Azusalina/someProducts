const $ = id => document.getElementById(id);
import {LayoutEditor} from './layout-editor.js';
import {PagePreview} from './page-preview.js';
import { showTexPreview } from './tex-preview.js';
const headers = { 'Content-Type': 'application/json' };
let viewId;
let state = null, sourceView = false, opening = false, exporting = false, style = '';
let streamError = '', actionError = '', info;
let previousFilename;
let zenMode = false, focusBeforeZen;
let texPreviewUrl;
let layoutEditing = false, layoutReturnPages = false, layoutPending, layoutTimer;
let layoutSaving = Promise.resolve(), editSequence = 0;
const layoutEditor = new LayoutEditor($('preview'), value => {
  ++editSequence;
  layoutPending = value; clearTimeout(layoutTimer);
  $('layout-status').textContent = 'Applying layout…';
  layoutTimer = setTimeout(() => flushLayout().catch(error => { $('layout-status').textContent = error.message; }), 180);
});
const pages = new PagePreview($('markdown-pages'));
let pageMode = false, pageKey = '', pageTimer, pageRequest, pageGeneration = 0, pageFilename, pageScroll = 0;

async function flushLayout() {
  clearTimeout(layoutTimer);
  if (!layoutPending) return layoutSaving;
  const value = layoutPending, page = viewId, sequence = editSequence; layoutPending = null;
  layoutSaving = layoutSaving.catch(() => {}).then(async () => {
    const body = JSON.stringify(value);
    const response = await api('/api/layout', {method:'POST', body, keepalive:body.length < 60000});
    const next = await response.json();
    if (page !== viewId || value.revision !== state?.layoutRevision || sequence !== editSequence) return;
    draw(next); $('layout-status').textContent = next.layout ? 'Layout saved.' : 'Saved layout removed.';
  }).catch(error => {
    if (sequence === editSequence && page === viewId && value.revision === state?.layoutRevision) layoutPending = value;
    throw error;
  });
  return layoutSaving;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && layoutPending) flushLayout().catch(error => { $('layout-status').textContent = error.message; });
});
async function finishLayout() {
  await flushLayout(); layoutEditing = false;
  if (layoutReturnPages) pageMode = true;
  layoutEditor.setEnabled(false); schedulePages(); updateViews();
}
async function copyHeading(heading, button) {
  const value = `[${heading.label.replace(/[\[\]\\]/g, '\\$&')}](#${encodeURIComponent(heading.id)})`;
  try { await navigator.clipboard.writeText(value); button.textContent = 'Copied'; setTimeout(() => { button.textContent = 'Copy link'; }, 1200); }
  catch { const field = $('heading-link-value'); field.hidden = false; field.value = value; field.focus(); field.select(); }
}

function schedulePages() {
  const enabled = (pageMode || layoutEditing) && state?.module === 'markdown' && !state.error;
  const key = enabled ? JSON.stringify([viewId, state.filename, state.updatedAt, state.layoutVersion, $('paper').value, $('pdf-background').value]) : '';
  if (key === pageKey) return;
  pageKey = key;
  const generation = ++pageGeneration;
  clearTimeout(pageTimer); pageRequest?.abort();
  const changedFile = enabled && pageFilename !== state.filename;
  if (changedFile) { pageScroll = 0; pageFilename = state.filename; }
  else if (pages.items.length) pageScroll = $('markdown-pages').scrollTop;
  if (changedFile || !enabled) pages.clear().catch(() => {});
  if (!enabled) {
    if (pageMode) $('pages-status').textContent = state?.error || 'Open a Markdown file to preview pages.';
    return;
  }
  $('pages-status').textContent = 'Rendering pages…';
  const options = {paper:$('paper').value, background:$('pdf-background').value};
  pageTimer = setTimeout(async () => {
    const controller = pageRequest = new AbortController();
    try {
      const response = await api('/api/preview/pdf', {method:'POST', body:JSON.stringify(options), signal:controller.signal});
      const data = await response.arrayBuffer();
      if (generation !== pageGeneration) return;
      if (!changedFile && pages.items.length) pageScroll = $('markdown-pages').scrollTop;
      const count = await pages.show(data, options);
      if (generation !== pageGeneration) return;
      $('markdown-pages').scrollTop = pageScroll;
      $('pages-status').textContent = `${options.paper} · ${count} page${count === 1 ? '' : 's'}`;
    } catch (error) {
      if (generation !== pageGeneration || controller.signal.aborted) return;
      $('pages-status').textContent = `${error.message} Check the local PDF renderer and try again.`;
    }
  }, 350);
}

function updatePreviewTheme() {
  $('preview').contentDocument?.body?.classList.toggle('document-theme-black', document.documentElement.dataset.theme !== 'light');
}
document.addEventListener('toolkit-theme-change', updatePreviewTheme);

function setZenMode(active) {
  if (active && state?.html === undefined) return;
  if (active === zenMode) return;
  if (active) focusBeforeZen = document.activeElement;
  zenMode = active;
  document.body.classList.toggle('zen-mode', active);
  $('zen-button').setAttribute('aria-pressed', String(active));
  updateViews();
  if (active) (state?.module === 'tex' ? $('tex-preview') : pageMode ? $('markdown-pages') : $('preview')).focus();
  else (focusBeforeZen?.isConnected ? focusBeforeZen : $('zen-button')).focus();
}
function exitZenOnEscape(event) {
  if (event.key === 'Escape' && zenMode) {
    event.preventDefault();
    setZenMode(false);
  }
}
document.addEventListener('keydown', exitZenOnEscape);

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'The local server did not respond.' }));
    const failure = new Error(error.error);
    failure.status = response.status;
    throw failure;
  }
  return response;
}
async function createView(options = {}) {
  const details = await (await api('/api/views', { method: 'POST', body: JSON.stringify(options) })).json();
  viewId = details.viewId;
  headers['X-Toolkit-View'] = viewId;
  // Only an opaque ID enters history; Markdown, paths and renders stay in memory.
  // Every load forks a fresh view, so duplicated tabs cannot share a watcher.
  history.replaceState({ ...history.state, toolkitView: viewId }, '');
  return details;
}
function message() {
  const items = [actionError, streamError, state?.error, ...(state?.warnings || [])].filter(Boolean);
  $('message').textContent = items.join('\n');
  $('message').hidden = items.length === 0;
}
function updateViews() {
  const showSource = sourceView && !zenMode;
  $('empty').hidden = Boolean(state?.html !== undefined);
  $('preview').hidden = !state || state.html === undefined || showSource;
  const tex = state?.module === 'tex';
  if (tex || pageMode) $('preview').hidden = true;
  const split = layoutEditing && !showSource && !tex && !zenMode;
  $('preview-area').classList.toggle('layout-split', split);
  $('markdown-pages').hidden = !(pageMode || split) || tex || !state || state.html === undefined || showSource;
  $('page-breaks').hidden = tex;
  $('edit-layout').hidden = tex;
  $('edit-layout').disabled = !layoutEditing && (!state?.layoutRevision || Boolean(state.error));
  $('edit-layout').setAttribute('aria-pressed', String(layoutEditing));
  $('edit-layout').textContent = layoutEditing ? 'Done' : 'Edit layout';
  $('layout-toolbar').hidden = !layoutEditing || tex || showSource || zenMode;
  layoutEditor.setEnabled(layoutEditing && Boolean(state?.layoutRevision) && !showSource && !tex);
  $('page-breaks').disabled = !pageMode && (!state || tex || Boolean(state.error));
  $('page-breaks').setAttribute('aria-pressed', String(pageMode));
  $('tex-preview').hidden = !tex || !state?.pdf || showSource;
  $('tex-open-preview').hidden = !tex || !texPreviewUrl || showSource || zenMode;
  $('paper').disabled = tex;
  $('pdf-background').disabled = tex;
  if (!exporting) $('export-button').textContent = tex ? 'Save PDF' : 'Export PDF';
  $('source').hidden = !state || state.html === undefined || !showSource;
  $('preview-tab').classList.toggle('selected', !sourceView);
  $('source-tab').classList.toggle('selected', sourceView);
  $('preview-tab').setAttribute('aria-pressed', String(!sourceView));
  $('source-tab').setAttribute('aria-pressed', String(sourceView));
  $('export-button').disabled = !state || Boolean(state.error) || exporting;
  $('zen-button').disabled = state?.html === undefined;
}
function draw(next) {
  if (state?.layoutRevision !== next?.layoutRevision) { clearTimeout(layoutTimer); layoutPending = null; layoutSaving = Promise.resolve(); $('layout-status').textContent = ''; }
  state = next;
  layoutEditor.setState(state);
  schedulePages();
  if (!state) { updateViews(); return; }
  if (previousFilename !== state.filename) {
    $('filepath').value = state.filename;
    previousFilename = state.filename;
  }
  $('filename').textContent = state.filename.split(/[\\/]/).pop();
  $('filename').title = state.filename;
  $('updated').textContent = state.error ? 'Waiting for a saved file' : `Saved · ${new Date(state.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
  $('source').textContent = state.source || '';
  // Keep reading position when a new save arrives.
  const frame = $('preview');
  if (state.module === 'tex' && state.pdf) {
    const bytes = Uint8Array.from(atob(state.pdf), c => c.charCodeAt(0));
    const previous = texPreviewUrl;
    texPreviewUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    $('tex-preview').dataset.source = texPreviewUrl;
    showTexPreview(state.pdf, { reset: frame.dataset.filename !== state.filename }).catch(error => {
      actionError = `PDF preview: ${error.message}. Use Open PDF preview in new tab.`; message();
    });
    $('tex-open-preview').href = texPreviewUrl;
    if (previous) URL.revokeObjectURL(previous);
  } else if (state.module !== 'tex' && texPreviewUrl) {
    URL.revokeObjectURL(texPreviewUrl); texPreviewUrl = null;
    delete $('tex-preview').dataset.source;
  }
  const sameFile = frame.dataset.filename === state.filename;
  const scroll = sameFile ? (frame.contentWindow?.scrollY || 0) : 0;
  frame.dataset.filename = state.filename;
  frame.onload = () => {
    updatePreviewTheme();
    layoutEditor.attach();
    frame.contentDocument?.addEventListener('click', event => {
      if (layoutEditing) return;
      const link = event.target.closest?.('a[href^="#"]');
      if (!link) return;
      let id; try { id = decodeURIComponent(link.getAttribute('href').slice(1)); } catch { return; }
      const target = frame.contentDocument.getElementById(id);
      if (target) { event.preventDefault(); target.scrollIntoView({behavior:'smooth'}); }
    });
    frame.contentWindow?.scrollTo(0, scroll);
    // Keyboard events inside a focused iframe do not bubble to the parent.
    // Reattach after each saved-file render without enabling preview scripts.
    frame.contentDocument?.addEventListener('keydown', exitZenOnEscape);
  };
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"><style>${style}</style></head><body class="${document.documentElement.dataset.theme === 'light' ? '' : 'document-theme-black'}"><article class="document">${state.html || ''}</article></body></html>`;
  const outline = $('outline');
  outline.replaceChildren();
  for (const heading of state.outline || []) {
    const link = document.createElement('a');
    link.textContent = heading.label;
    link.href = `#${heading.id}`;
    link.style.paddingLeft = `${5 + Math.min(heading.level - 1, 3) * 10}px`;
    link.addEventListener('click', event => {
      event.preventDefault(); sourceView = false; updateViews();
      if (pageMode && state?.module === 'markdown') pages.reveal(heading.label).catch(() => {});
      else frame.contentDocument?.getElementById(heading.id)?.scrollIntoView({ behavior: 'smooth' });
    });
    const row = document.createElement('div'); row.className = 'outline-item';
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy link';
    copy.setAttribute('aria-label', `Copy link to ${heading.label}`); copy.addEventListener('click', () => copyHeading(heading, copy));
    row.append(link, copy); outline.append(row);
  }
  if (!outline.childElementCount) outline.textContent = 'No headings in this document.';
  document.title = `${state.title || 'Markdown'} · Local Toolkit`;
  updateViews(); message();
}
const memoryDialog = $('layout-memory-dialog');
async function listMemories() {
  const {records, directory} = await (await api('/api/layout-memories')).json();
  $('memory-directory').textContent = directory;
  $('memory-status').textContent = records.length ? '' : 'No saved layouts.';
  $('memory-list').replaceChildren();
  for (const record of records) {
    const row = document.createElement('li'), details = document.createElement('div');
    const meta = document.createElement('small');
    details.textContent = record.filename || 'Unreadable layout';
    const version = record.revision.slice(0, 10);
    meta.textContent = [record.revision === state?.layoutRevision ? 'Current document' : '', version,
      record.updatedAt ? new Date(record.updatedAt).toLocaleString() : ''].filter(Boolean).join(' · ');
    details.append(meta); row.append(details);
    if (record.filename && record.filename !== state?.filename) {
      const open = document.createElement('button');
      open.textContent = 'Open file';
      open.onclick = () => { memoryDialog.close(); openFile(record.filename); };
      row.append(open);
    }
    const remove = document.createElement('button');
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', 'Delete layout ' + version);
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        const result = await (await api('/api/layout-memories', {method:'DELETE', body:JSON.stringify({revision:record.revision})})).json();
        if (state?.layoutRevision === record.revision && result.state?.layoutRevision === record.revision) {
          ++editSequence;
          clearTimeout(layoutTimer); layoutPending = null; layoutSaving = Promise.resolve();
          draw(result.state);
          $('layout-status').textContent = 'Saved layout removed.';
        }
        await listMemories();
      } catch (error) { $('memory-status').textContent = error.message; remove.disabled = false; }
    };
    row.append(remove); $('memory-list').append(row);
  }
}
$('layout-memories').addEventListener('click', async () => {
  memoryDialog.showModal();
  $('memory-list').replaceChildren();
  $('memory-status').textContent = 'Loading…';
  try { await flushLayout().catch(error => { $('layout-status').textContent = error.message; }); await listMemories(); }
  catch (error) { $('memory-status').textContent = error.message; }
});

async function openFile(path) {
  if (opening) return;
  opening = true; actionError = ''; message();
  $('open-button').disabled = true;
  try {
    await flushLayout();
    draw(await (await api('/api/open', { method: 'POST', body: JSON.stringify({ path }) })).json());
  } catch (error) { actionError = error.message; message(); }
  finally { opening = false; $('open-button').disabled = false; }
}
$('open-form').addEventListener('submit', event => { event.preventDefault(); openFile($('filepath').value); });
$('example-button').addEventListener('click', () => openFile(info.examplePath));
$('preview-tab').addEventListener('click', () => { sourceView = false; updateViews(); });
$('source-tab').addEventListener('click', () => { sourceView = true; updateViews(); });
$('edit-layout').addEventListener('click', async () => {
  try {
    if (layoutEditing) return await finishLayout();
    layoutReturnPages = pageMode; pageMode = false; sourceView = false; layoutEditing = true;
    schedulePages(); updateViews();
  } catch (error) { $('layout-status').textContent = error.message; }
});
$('page-breaks').addEventListener('click', async () => {
  try {
    if (layoutEditing) { await flushLayout(); layoutEditing = false; layoutEditor.setEnabled(false); }
    pageMode = !pageMode; schedulePages(); updateViews();
  } catch (error) { actionError = error.message; message(); }
});
for (const id of ['paper', 'pdf-background']) $(id).addEventListener('change', schedulePages);
$('zen-button').addEventListener('click', async () => { try { if (layoutEditing) await finishLayout(); setZenMode(true); } catch (error) { actionError = error.message; message(); } });
$('sidebar-toggle').addEventListener('click', () => {
  const collapsed = !$('sidebar').hidden;
  $('sidebar').hidden = collapsed;
  document.body.classList.toggle('sidebar-collapsed', collapsed);
  $('sidebar-toggle').setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? 'Show sidebar' : 'Hide sidebar';
  $('sidebar-toggle').setAttribute('aria-label', label);
  $('sidebar-toggle').textContent = label;
});
$('export-button').addEventListener('click', async () => {
  if (!state || exporting) return;
  const filename = state.filename.split(/[\\/]/).pop().replace(/\.(md|markdown|tex)$/i, '.pdf');
  exporting = true; actionError = ''; message(); updateViews();
  $('export-button').textContent = 'Exporting…';
  try {
    await flushLayout();
    const response = await api('/api/export/pdf', { method: 'POST', body: JSON.stringify({ paper: $('paper').value, background: $('pdf-background').value }) });
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (error) { actionError = error.message; message(); }
  finally { exporting = false; $('export-button').textContent = 'Export PDF'; updateViews(); }
});

async function connect() {
  while (true) {
    try {
      const response = await api('/api/events');
      $('connection').textContent = 'Watching'; streamError = ''; message();
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) throw new Error('Connection closed.');
        buffer += decoder.decode(value, { stream: true });
        let index;
        while ((index = buffer.indexOf('\n\n')) !== -1) {
          const event = buffer.slice(0, index); buffer = buffer.slice(index + 2);
          if (event.startsWith('data: ')) draw(JSON.parse(event.slice(6)));
        }
      }
    } catch (error) {
      if (error.status === 410) {
        try { info = await createView({ path: state?.filename }); draw(info.state); continue; } catch {}
      }
      $('connection').textContent = 'Reconnecting…';
      streamError = 'Connection lost. Keep the toolkit running in your terminal. Reconnecting…'; message();
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
}
try {
  const [css, details] = await Promise.all([fetch('/document.css').then(response => response.text()), createView({ previousView: history.state?.toolkitView })]);
  style = css; info = details;
  $('path-help').textContent = `Save changes to update the preview. Relative paths start at ${info.baseDir}.`;
  draw(info.state);
  connect();
} catch (error) {
  actionError = error.message; message(); $('connection').textContent = 'Disconnected'; $('example-button').disabled = true;
}
