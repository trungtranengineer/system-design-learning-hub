#!/usr/bin/env node
/*
 * Validates every content file listed in index.html:
 *   - the file parses and registers a track
 *   - required fields, levels and stages are valid
 *   - topic ids are unique across all tracks and `related` links resolve
 *   - inline markdown (`code`, **bold**) is balanced
 *   - code samples use a known language and highlight without errors
 *   - every topic has an "In depth" explanation and at least one https source
 *   - `examples`, when present, has one entry (or null) per key point
 *   - problem walkthroughs (topic.design) have requirements, a diagram, steps and deep dives
 *
 * Usage: node tools/validate.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(content\/[^"]+)"/g)].map((m) => m[1]);

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);

const errors = [];
const warnings = [];

for (const f of files) {
  const full = path.join(root, f);
  if (!existsSync(full)) { errors.push(`${f}: file is missing`); continue; }
  const src = readFileSync(full, 'utf8');
  const before = ctx.DN ? ctx.DN.tracks.length : 0;
  try {
    vm.runInContext(src, ctx, { filename: f });
  } catch (e) {
    errors.push(`${f}: ${e.message}`);
    continue;
  }
  const isTrack = !['content/_registry.js', 'content/links.js'].includes(f) && !f.startsWith('content/deep-dive/');
  if (isTrack && ctx.DN.tracks.length !== before + 1) errors.push(`${f}: must call DN.track() exactly once`);
  src.split('\n').forEach((line, i) => {
    if (/\$\{/.test(line) && f !== 'content/_registry.js') warnings.push(`${f}:${i + 1}: contains "\${" which JavaScript will interpolate`);
  });
}

vm.runInContext(readFileSync(path.join(root, 'assets/js/highlight.js'), 'utf8'), ctx, { filename: 'highlight.js' });
const HL = ctx.HL;
const DN = ctx.DN;
const ids = new Map();
const LEVELS = [1, 2, 3, 4];
const KINDS = ['client', 'edge', 'svc', 'worker', 'db', 'cache', 'queue', 'blob', 'search', 'ext'];
const VERDICTS = ['weak', 'ok', 'best'];
let codeCount = 0;
let linkCount = 0;
let words = 0;
let problems = 0;
let deepDives = 0;

const countWords = (s) => { if (typeof s === 'string') words += s.split(/\s+/).filter(Boolean).length; };

const checkCode = (where, s, fallbackLang = 'py') => {
  if (typeof s === 'string') s = { src: s };
  if (!s || typeof s !== 'object') { errors.push(`${where}: must be a code string or { lang, src }`); return; }
  codeCount++;
  const lang = s.lang || fallbackLang;
  if (!HL.languages.includes(lang)) errors.push(`${where}: unknown lang "${lang}"`);
  if (typeof s.src !== 'string' || !s.src.trim()) errors.push(`${where}: empty src`);
  else {
    try { HL.render(s.src, lang); } catch (e) { errors.push(`${where}: highlight failed: ${e.message}`); }
    if (s.src.includes('`')) errors.push(`${where}: contains a backtick`);
  }
};

const checkMd = (where, text) => {
  if (typeof text !== 'string' || !text.trim()) { errors.push(`${where}: empty text`); return; }
  if ((text.match(/`/g) || []).length % 2) errors.push(`${where}: unbalanced backtick in "${text.slice(0, 60)}..."`);
  if ((text.match(/\*\*/g) || []).length % 2) errors.push(`${where}: unbalanced ** in "${text.slice(0, 60)}..."`);
  countWords(text);
};
const checkList = (where, list, min = 1) => {
  if (!Array.isArray(list) || list.length < min) { errors.push(`${where}: needs at least ${min} item(s)`); return; }
  list.forEach((x, i) => checkMd(`${where}[${i}]`, x));
};

function checkDesign(w, D) {
  problems++;
  checkList(`${w} design.functional`, D.functional, 2);
  checkList(`${w} design.nonFunctional`, D.nonFunctional, 2);
  if (D.outOfScope) checkList(`${w} design.outOfScope`, D.outOfScope);
  if (D.scale) checkCode(`${w} design.scale`, { lang: 'calc', src: D.scale });
  if (!Array.isArray(D.entities) || !D.entities.length) errors.push(`${w} design.entities: needs at least one entity`);
  else D.entities.forEach((e, i) => {
    if (!Array.isArray(e) || e.length !== 2) errors.push(`${w} design.entities[${i}]: must be [name, description]`);
    else checkMd(`${w} design.entities[${i}]`, e[1]);
  });
  if (!D.api) errors.push(`${w} design.api: missing`);
  else checkCode(`${w} design.api`, { lang: 'http', src: D.api });
  const h = D.hld || {};
  if (!Array.isArray(h.layers) || h.layers.length < 2) errors.push(`${w} design.hld.layers: needs at least two tiers`);
  else h.layers.forEach((layer, i) => {
    if (!Array.isArray(layer) || !layer.length) errors.push(`${w} design.hld.layers[${i}]: empty tier`);
    else layer.forEach((n) => {
      const m = /^(\w+):(.+)$/.exec(n);
      if (m && !KINDS.includes(m[1])) errors.push(`${w} design.hld: unknown node kind "${m[1]}" in "${n}"`);
    });
  });
  checkList(`${w} design.hld.steps`, h.steps, 2);
  if (!Array.isArray(D.deep) || D.deep.length < 2) errors.push(`${w} design.deep: needs at least two deep dives`);
  else D.deep.forEach((d, i) => {
    deepDives++;
    const dw = `${w} design.deep[${i}]`;
    checkMd(`${dw}.q`, d.q);
    if (d.context) checkMd(`${dw}.context`, d.context);
    if (!Array.isArray(d.options) || d.options.length < 2) { errors.push(`${dw}: needs at least two options`); return; }
    if (!d.options.some((o) => o.verdict === 'best')) warnings.push(`${dw}: no option is marked "best"`);
    d.options.forEach((o, j) => {
      if (!VERDICTS.includes(o.verdict)) errors.push(`${dw}.options[${j}]: verdict must be weak, ok or best`);
      checkMd(`${dw}.options[${j}].name`, o.name);
      checkMd(`${dw}.options[${j}].text`, o.text);
      if (o.code) checkCode(`${dw}.options[${j}].code`, o.code);
    });
  });
}

for (const t of DN.tracks) {
  const tw = `track ${t.id}`;
  for (const k of ['id', 'title', 'stage', 'blurb']) if (!t[k]) errors.push(`${tw}: missing ${k}`);
  if (!DN.stages[t.stage]) errors.push(`${tw}: unknown stage "${t.stage}"`);
  if (!Array.isArray(t.topics) || !t.topics.length) { errors.push(`${tw}: no topics`); continue; }
  for (const p of t.topics) {
    const w = `${t.id}/${p.id}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id || '')) errors.push(`${w}: id must be kebab-case`);
    if (ids.has(p.id)) errors.push(`${w}: duplicate id (also in ${ids.get(p.id)})`);
    ids.set(p.id, t.id);
    if (!p.title) errors.push(`${w}: missing title`);
    if (!LEVELS.includes(p.level)) errors.push(`${w}: level must be 1-4`);
    checkMd(`${w} summary`, p.summary);
    const details = p.details || ((DN.deep || {})[p.id] || {}).details;
    if (!Array.isArray(details) || !details.length) errors.push(`${w}: no details ("In depth" text)`);
    else details.forEach((x, i) => checkMd(`${w} details[${i}]`, x));
    for (const key of ['points', 'use', 'avoid']) (p[key] || []).forEach((x, i) => checkMd(`${w} ${key}[${i}]`, x));
    if (!p.points || !p.points.length) errors.push(`${w}: no key points`);
    for (const key of ['tip', 'warn', 'real']) if (p[key] !== undefined) checkMd(`${w} ${key}`, p[key]);
    const ex = p.examples || ((DN.deep || {})[p.id] || {}).examples;
    if (ex) {
      if (ex.length !== (p.points || []).length) errors.push(`${w}: ${ex.length} examples for ${(p.points || []).length} key points (one entry or null per point)`);
      ex.forEach((x, i) => { if (x !== null) checkCode(`${w} examples[${i}]`, x); });
    }
    const links = p.links || (DN.links || {})[p.id];
    if (!links || !links.length) errors.push(`${w}: no sources (add links in content/links.js)`);
    linkCount += (links || []).length;
    (links || []).forEach((l, i) => {
      if (!Array.isArray(l) || l.length !== 2 || typeof l[0] !== 'string' || !l[0].trim()) { errors.push(`${w} links[${i}]: must be [title, url]`); return; }
      try { if (new URL(l[1]).protocol !== 'https:') errors.push(`${w} links[${i}]: use https`); }
      catch { errors.push(`${w} links[${i}]: invalid URL "${l[1]}"`); }
    });
    [].concat(p.code || []).forEach((s, i) => checkCode(`${w} code[${i}]`, s));
    if (p.compare) {
      const c = p.compare;
      if (!c.title || !Array.isArray(c.head) || !Array.isArray(c.rows)) errors.push(`${w} compare: needs title, head and rows`);
      else {
        const cols = c.head.length;
        c.rows.forEach((r, i) => { if (r.length !== cols) errors.push(`${w} compare row ${i}: ${r.length} cells, expected ${cols}`); r.forEach((cell, j) => checkMd(`${w} compare[${i}][${j}]`, cell)); });
      }
      [c.intro, c.note].filter(Boolean).forEach((x) => checkMd(`${w} compare text`, x));
    }
    if (p.table) {
      const cols = p.table.head.length;
      p.table.rows.forEach((r, i) => { if (r.length !== cols) errors.push(`${w} table row ${i}: ${r.length} cells, expected ${cols}`); r.forEach((cell, j) => checkMd(`${w} table[${i}][${j}]`, cell)); });
    }
    if (p.design) checkDesign(w, p.design);
    else if (t.problems) errors.push(`${w}: topics in a problems track need a design block`);
  }
}
for (const id of Object.keys(DN.links || {})) if (!ids.has(id)) errors.push(`content/links.js: "${id}" is not a topic id`);
for (const id of Object.keys(DN.deep || {})) if (!ids.has(id)) errors.push(`content/deep-dive: "${id}" is not a topic id`);
for (const t of DN.tracks) for (const p of t.topics) for (const r of p.related || []) {
  if (!ids.has(r)) errors.push(`${t.id}/${p.id}: related "${r}" does not exist`);
  if (r === p.id) errors.push(`${t.id}/${p.id}: related links to itself`);
}

const topics = DN.tracks.reduce((n, t) => n + t.topics.length, 0);
console.log(`Tracks: ${DN.tracks.length}  Topics: ${topics} (${problems} problems, ${deepDives} deep dives)  Code samples: ${codeCount}  Sources: ${linkCount}  Words: ${words}`);
for (const t of DN.tracks) console.log(`  ${t.stage.padEnd(20)} ${t.title.padEnd(34)} ${t.topics.length}`);
if (warnings.length) { console.log(`\nWarnings (${warnings.length}):`); warnings.forEach((x) => console.log('  - ' + x)); }
if (errors.length) { console.log(`\nErrors (${errors.length}):`); errors.forEach((x) => console.log('  x ' + x)); process.exit(1); }
console.log('\nAll content is valid.');
