import {parseDocument} from 'htmlparser2';
import {findAll, getOuterHTML} from 'domutils';

// Standard Markdown links (including optional tooltips) get first choice.
export function spacedHeadingLink(state, silent) {
  const {src, pos, posMax, md} = state;
  if (src[pos] !== '[') return false;
  const labelEnd = md.helpers.parseLinkLabel(state, pos, true);
  if (labelEnd < 0 || !src.startsWith('](#', labelEnd)) return false;

  const start = labelEnd + 2;
  let end = start + 1, depth = 0;
  for (; end < posMax; end++) {
    const char = src[end];
    if (char === '\n') return false;
    if (char === '\\' && md.utils.isMdAsciiPunct(src.charCodeAt(end + 1))) { end++; continue; }
    if (char === '(') depth++;
    if (char === ')') {
      if (!depth) break;
      depth--;
    }
  }
  const target = src.slice(start, end).trimEnd();
  if (end >= posMax || !/[ \t]/.test(target)) return false;
  if (!silent) {
    state.push('link_open', 'a', 1).attrSet('href', md.normalizeLink(md.utils.unescapeAll(target)));
    state.pos = pos + 1;
    state.posMax = labelEnd;
    state.linkLevel++;
    md.inline.tokenize(state);
    state.linkLevel--;
    state.posMax = posMax;
    state.push('link_close', 'a', -1);
  }
  state.pos = end + 1;
  return true;
}

export function resolveHeadingLinks(html, outline) {
  const document = parseDocument(html, {lowerCaseTags:false, lowerCaseAttributeNames:false});
  const ids = new Set(outline.map(heading => heading.id));
  for (const node of findAll(node => node.name === 'a' && node.attribs.href?.startsWith('#'), document.children)) {
    let target;
    try { target = decodeURIComponent(node.attribs.href.slice(1)); } catch { continue; }
    if (ids.has(target)) continue;
    const match = outline.find(heading => heading.label.trim().toLowerCase() === target.trim().toLowerCase());
    if (match) node.attribs.href = '#' + encodeURIComponent(match.id);
  }
  return document.children.map(node => getOuterHTML(node, {selfClosingTags:true})).join('');
}
