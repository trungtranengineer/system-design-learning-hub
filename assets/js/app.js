/*
 * System Design Field Guide: single-page app with hash routing.
 *   #/                     home + learning path
 *   #/t/{track}            track overview
 *   #/t/{track}/{topic}    topic (concepts) or problem walkthrough (topic.design)
 */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const LEVELS = ['', 'Beginner', 'Intermediate', 'Advanced', 'Expert'];
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SITE = 'System Design Field Guide';

  /* ---------- storage (browser-only, never required to render) ---------- */
  // Prefix "sd." keeps this site's keys apart from other field guides on the same origin.
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem('sd.' + key);
        return v == null ? fallback : JSON.parse(v);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('sd.' + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    }
  };

  const S = {
    learned: new Set(store.get('learned', [])),
    last: store.get('last', null),
    open: new Set(store.get('open', [])),
    examples: store.get('examples', true),
    practice: store.get('practice', false),
    trace: 'miss',
    level: 0,
    levelTrack: null
  };
  function persist() {
    store.set('learned', [...S.learned]);
    store.set('open', [...S.open]);
  }

  /* ---------- data ---------- */
  const tracks = window.DN.tracks;
  const topics = [];
  const byId = new Map();
  for (const t of tracks) {
    for (const p of t.topics) {
      p.track = t;
      if (!p.links && window.DN.links) p.links = window.DN.links[p.id];
      const deep = (window.DN.deep || {})[p.id] || {};
      if (!p.details && deep.details) p.details = deep.details;
      if (!p.examples && deep.examples) p.examples = deep.examples;
      if (p.examples) p.examples = p.examples.map((x) => (typeof x === 'string' ? { src: x } : x));
      p.pos = topics.length;
      topics.push(p);
      byId.set(p.id, p);
    }
  }
  const stages = [];
  for (const t of tracks) if (!stages.includes(t.stage)) stages.push(t.stage);
  const problemCount = topics.filter((p) => p.design).length;

  /* ---------- helpers ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const md = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const topicHref = (p) => `#/t/${p.track.id}/${p.id}`;
  const trackHref = (t) => `#/t/${t.id}`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const learnedIn = (t) => t.topics.reduce((n, p) => n + (S.learned.has(p.id) ? 1 : 0), 0);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const rxEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const level = (l) => `<span class="lvl" data-l="${l}" title="Level: ${LEVELS[l]}"><span class="m" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${LEVELS[l]}</span>`;
  function ring(done, total) {
    const r = 19;
    const C = 2 * Math.PI * r;
    const off = C * (1 - (total ? done / total : 0));
    return `<span class="ring-wrap" aria-hidden="true"><svg class="ring" viewBox="0 0 46 46"><circle class="bg" cx="23" cy="23" r="${r}"/><circle class="fg" cx="23" cy="23" r="${r}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/></svg><b>${pct(done, total)}%</b></span>`;
  }

  const ICON = {
    check: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 4l9 16H3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M12 10v4.5M12 17.3v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    server: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="4" y="4" width="16" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="4" y="13" width="16" height="7" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 7.5h.01M8 16.5h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>'
  };

  /* ---------- code panels ---------- */
  const codeStore = new Map();
  let codeSeq = 0;
  const DEFAULT_NAME = { py: 'pseudocode.py', http: 'API', sql: 'schema.sql', cql: 'schema.cql', redis: 'redis-cli', lua: 'script.lua', json: 'payload.json', yaml: 'config.yaml', sh: 'Terminal', js: 'client.js', calc: 'Estimate', text: 'Notes' };
  const LANG_NAME = { py: 'Pseudocode', http: 'HTTP', sql: 'SQL', cql: 'CQL', redis: 'Redis', lua: 'Lua', json: 'JSON', yaml: 'YAML', sh: 'Terminal', js: 'JavaScript', calc: 'Estimate', text: 'Notes' };
  function codePanel(code, mini = false) {
    const list = [].concat(code).map((s) => (typeof s === 'string' ? { src: s } : s));
    const id = 'cp' + ++codeSeq;
    codeStore.set(id, list.map((s) => HL.clean(s.src)));
    const tabs = list.map((s, i) => {
      const lang = s.lang || 'py';
      const name = s.name || (mini ? LANG_NAME[lang] : DEFAULT_NAME[lang]) || 'Code';
      return `<button class="code-tab" role="tab" id="${id}-t${i}" aria-selected="${i === 0}" aria-controls="${id}-p${i}" tabindex="${i === 0 ? 0 : -1}" data-act="tab" data-i="${i}"><span class="lang-dot ${lang}"></span>${esc(name)}</button>`;
    }).join('');
    const panes = list.map((s, i) =>
      `<pre id="${id}-p${i}" role="tabpanel" aria-labelledby="${id}-t${i}"${i ? ' hidden' : ''}><code>${HL.render(codeStore.get(id)[i], s.lang || 'py', true)}</code></pre>`
    ).join('');
    return `<figure class="code${mini ? ' mini' : ''}" data-code="${id}"><div class="code-bar" role="tablist">${tabs}<button class="code-copy" data-act="copy" aria-label="Copy code">${ICON.copy}<span>Copy</span></button></div>${panes}</figure>`;
  }

  /* ---------- home: one request, traced ---------- */
  // Illustrative server-side spans for a short-link redirect, on a shared 0-15 ms axis.
  const TRACE_AXIS = 15;
  const TRACES = {
    miss: {
      total: '14.0 ms',
      note: '<strong>Cold path.</strong> The database round trip dominates. The service writes the answer to Redis on the way out, so the next request for this link can skip Postgres.',
      rows: [
        ['GET /x7Kp2', '', 0, 0, 14, 'edge'],
        ['load balancer', '', 1, 0, 0.6, 'edge'],
        ['redirect-service', '', 1, 0.6, 13.6, 'svc'],
        ['redis GET', ' url:x7Kp2 → nil', 2, 1.0, 1.5, 'cache'],
        ['postgres SELECT', ' by primary key', 2, 1.8, 9.8, 'db'],
        ['redis SET', ' EX 86400', 2, 10.0, 10.5, 'cache'],
        ['302 Found', ' Location: …', 1, 13.6, 14, 'svc']
      ]
    },
    hit: {
      total: '2.6 ms',
      note: '<strong>Warm path.</strong> The same request with the link already cached: roughly 5× faster, and Postgres never sees it. Most reads in a read-heavy system should look like this.',
      rows: [
        ['GET /x7Kp2', '', 0, 0, 2.6, 'edge'],
        ['load balancer', '', 1, 0, 0.6, 'edge'],
        ['redirect-service', '', 1, 0.6, 2.4, 'svc'],
        ['redis GET', ' url:x7Kp2 → hit', 2, 1.0, 1.5, 'cache'],
        ['302 Found', ' Location: …', 1, 2.4, 2.6, 'svc']
      ]
    }
  };
  function traceHtml(name) {
    const tr = TRACES[name];
    const rows = tr.rows.map(([label, sub, depth, a, b, kind], i) => {
      const d = (0.12 + i * 0.16).toFixed(2);
      const style = `--l:${((a / TRACE_AXIS) * 100).toFixed(2)}%;--w:${(((b - a) / TRACE_AXIS) * 100).toFixed(2)}%;--d:${d}s;--c:var(--k-${kind})`;
      return `<li class="trace-row" style="--depth:${depth};--d:${d}s"><span class="lbl">${esc(label)}<small>${esc(sub)}</small></span><span class="lane"><span class="span" style="${style}"></span></span><span class="ms">${(b - a).toFixed(1)} ms</span></li>`;
    }).join('');
    const nd = (0.3 + tr.rows.length * 0.16).toFixed(2);
    return `<ol class="trace-rows" aria-label="Spans for the ${name === 'miss' ? 'cache miss' : 'cache hit'} request, total ${tr.total}">${rows}</ol>
      <div class="trace-axis" aria-hidden="true"><span></span><span class="ticks"><span>0</span><span>5</span><span>10</span><span>15 ms</span></span><span></span></div>
      <p class="trace-note" style="--nd:${nd}s">${tr.note}</p>`;
  }

  /* ---------- views ---------- */
  function viewHome() {
    const last = S.last && byId.get(S.last);
    const first = topics[0];
    const cta = last
      ? `<a class="btn btn-primary" href="${topicHref(last)}">Continue with ${esc(last.title)}</a>`
      : `<a class="btn btn-primary" href="${topicHref(first)}">Start with ${esc(first.title)}</a>`;
    const firstProblem = topics.find((p) => p.design);

    const path = stages.map((st) => {
      const ts = tracks.filter((t) => t.stage === st);
      const total = ts.reduce((n, t) => n + t.topics.length, 0);
      const done = ts.reduce((n, t) => n + learnedIn(t), 0);
      return `<li class="path-stage">
        <span class="path-num${total && done === total ? ' done' : ''}" aria-hidden="true"></span>
        <div class="path-body">
          <h3>${esc(st)}</h3>
          <p>${esc((window.DN.stages || {})[st] || '')}</p>
          <div class="stations">${ts.map((t) => {
            const d = learnedIn(t);
            return `<a class="station" href="${trackHref(t)}">${ring(d, t.topics.length)}<div><strong>${esc(t.title)}</strong><span>${plural(t.topics.length, t.problems ? 'problem' : 'topic')}${d ? `, ${d} learned` : ''}</span></div></a>`;
          }).join('')}</div>
        </div>
      </li>`;
    }).join('');

    return `
      <section class="hero">
        <div>
          <h1>Designs you can defend.</h1>
          <p class="hero-sub"><strong>${topics.length} topics</strong> across ${tracks.length} tracks: a playbook for the interview, the core concepts, the technologies interviewers expect you to know, the patterns that keep coming back, and <strong>${problemCount} problem walkthroughs</strong> from a URL shortener to a payment system. Your progress stays in this browser.</p>
          <div class="btn-row">${cta}${firstProblem && !last ? `<a class="btn" href="${topicHref(firstProblem)}">Jump to the first problem</a>` : ''}</div>
        </div>
        <div class="trace play" id="trace" role="group" aria-label="One request, traced">
          <div class="trace-cap">
            <p class="trace-req"><b>GET</b> /x7Kp2<small>One short-link redirect, traced through the backend. Timings are illustrative.</small></p>
            <div class="seg" role="group" aria-label="Cache state">
              <button data-act="trace" data-v="miss" aria-pressed="${S.trace === 'miss'}">Cache miss</button>
              <button data-act="trace" data-v="hit" aria-pressed="${S.trace === 'hit'}">Cache hit</button>
            </div>
          </div>
          <div id="trace-body">${traceHtml(S.trace)}</div>
        </div>
      </section>

      <section aria-labelledby="path-title">
        <div class="section-head">
          <h2 id="path-title">Learning path</h2>
          <p>Work top to bottom, or jump to what you need. Rings fill as you mark topics learned.</p>
        </div>
        <ol class="path">${path}</ol>
      </section>`;
  }

  function viewTrack(t) {
    if (S.levelTrack !== t.id) { S.level = 0; S.levelTrack = t.id; }
    const done = learnedIn(t);
    const total = t.topics.length;
    const levels = [1, 2, 3, 4].filter((l) => t.topics.some((p) => p.level === l));
    const list = t.topics.filter((p) => !S.level || p.level === S.level);
    const filters = `<div class="filters" role="group" aria-label="Filter by level">
      <button data-act="level" data-l="0" aria-pressed="${S.level === 0}">All ${total}</button>
      ${levels.map((l) => `<button data-act="level" data-l="${l}" aria-pressed="${S.level === l}">${LEVELS[l]} ${t.topics.filter((p) => p.level === l).length}</button>`).join('')}
    </div>`;
    return `
      <header class="track-head">
        <p class="ns">sd://<b>${esc(t.id)}</b></p>
        <h1>${esc(t.title)}</h1>
        <p class="blurb">${md(t.blurb || '')}</p>
        <div class="track-progress"><div class="bar"><i style="width:${pct(done, total)}%"></i></div><span><strong>${done}</strong> of ${total} learned</span></div>
        <div class="btn-row">
          <a class="btn btn-primary" href="${topicHref(t.topics.find((p) => !S.learned.has(p.id)) || t.topics[0])}">${done ? 'Next unlearned topic' : 'Start the track'}</a>
        </div>
      </header>
      ${filters}
      <ol class="topic-rows">${list.map((p) => topicRow(p)).join('')}</ol>`;
  }

  function topicRow(p) {
    return `<li><a href="${topicHref(p)}">
      <span class="tt">${esc(p.title)}</span>
      <span class="tm">${level(p.level)}${S.learned.has(p.id) ? `<span class="learned-tag">${ICON.check} Learned</span>` : ''}</span>
      <span class="ts">${md(p.summary)}</span>
    </a></li>`;
  }

  /* ---------- problem walkthrough pieces ---------- */
  const KIND = { client: 'client', edge: 'edge', svc: 'service', worker: 'worker', db: 'database', cache: 'cache', queue: 'queue', blob: 'object store', search: 'search', ext: 'external' };
  function parseNode(s) {
    const m = /^(\w+):(.+)$/.exec(s);
    const kind = m && KIND[m[1]] ? m[1] : 'svc';
    return { kind, name: m && KIND[m[1]] ? m[2] : s };
  }
  function archDiagram(layers) {
    const used = new Set();
    const rows = layers.map((layer) => `<div class="arch-layer">${layer.map((s) => {
      const n = parseNode(s);
      used.add(n.kind);
      return `<span class="node k-${n.kind}"><small>${KIND[n.kind]}</small>${esc(n.name)}</span>`;
    }).join('')}</div>`);
    const label = layers.map((l, i) => `Tier ${i + 1}: ${l.map((s) => parseNode(s).name).join(', ')}`).join('. ');
    const legend = Object.keys(KIND).filter((k) => used.has(k)).map((k) => `<span style="--kc:var(--k-${k})"><i></i>${KIND[k]}</span>`).join('');
    return `<figure class="arch" role="img" aria-label="${esc('Architecture, top to bottom. ' + label)}">${rows.join('<div class="arch-link" aria-hidden="true"></div>')}<figcaption class="arch-legend" aria-hidden="true">${legend}</figcaption></figure>`;
  }
  const VERDICT = { weak: 'Falls short', ok: 'Works', best: 'Recommended' };
  function deepDives(list) {
    const cards = list.map((d, i) => `<div class="dd">
      <h3><span class="q">Q${i + 1}</span><span>${md(d.q)}</span></h3>
      ${d.context ? `<p>${md(d.context)}</p>` : ''}
      <button class="btn reveal-btn" data-act="reveal">${ICON.eye}<span>Show the approaches</span></button>
      <ol class="opts">${d.options.map((o) => `<li class="opt v-${o.verdict}">
        <header><strong>${md(o.name)}</strong><span class="verdict">${VERDICT[o.verdict]}</span></header>
        <p>${md(o.text)}</p>
        ${o.code ? codePanel(o.code, true) : ''}
      </li>`).join('')}</ol>
    </div>`).join('');
    return `<div class="dds${S.practice ? ' practice' : ''}">${cards}</div>`;
  }

  function viewTopic(p) {
    const t = p.track;
    S.last = p.id;
    store.set('last', p.id);
    const toc = [];
    let body = '';
    const sec = (id, title, html, tools = '') => {
      toc.push([id, title]);
      body += `<section id="sec-${id}">${tools ? `<div class="sec-head"><h2>${title}</h2>${tools}</div>` : `<h2>${title}</h2>`}${html}</section>`;
    };
    const prose = (list) => `<div class="prose">${list.map((x) =>
      x.startsWith('### ') ? `<h3>${md(x.slice(4))}</h3>` : `<p>${md(x)}</p>`).join('')}</div>`;
    const bullets = (list) => `<ul>${list.map((x) => `<li>${md(x)}</li>`).join('')}</ul>`;
    const D = p.design;

    if (p.details && p.details.length) sec('details', D ? 'The problem' : 'In depth', prose(p.details));

    if (D) {
      sec('reqs', 'Requirements', `<div class="reqs">
        <div class="split">
          <div class="yes"><h3>Functional</h3>${bullets(D.functional)}</div>
          <div class="no"><h3>Non-functional</h3>${bullets(D.nonFunctional)}</div>
        </div>
        ${D.outOfScope && D.outOfScope.length ? `<p class="oos"><strong>Out of scope:</strong> ${D.outOfScope.map(md).join('; ')}.</p>` : ''}
        ${D.scale ? `<h3 class="sub">Scale</h3>${codePanel({ lang: 'calc', name: 'Back of the envelope', src: D.scale })}` : ''}
      </div>`);
      if (D.entities && D.entities.length) {
        sec('entities', 'Core entities', `<dl class="entities">${D.entities.map(([name, desc]) => `<div><dt>${esc(name)}</dt><dd>${md(desc)}</dd></div>`).join('')}</dl>`);
      }
      if (D.api) sec('api', 'API', codePanel({ lang: 'http', name: 'API', src: D.api }));
      if (D.hld) {
        sec('hld', 'High-level design', `${D.hld.layers ? archDiagram(D.hld.layers) : ''}${D.hld.steps ? `<ol class="steps">${D.hld.steps.map((x) => `<li>${md(x)}</li>`).join('')}</ol>` : ''}`);
      }
      if (D.deep && D.deep.length) {
        const tools = `<button class="switch" role="switch" aria-checked="${S.practice}" data-act="practice"><span class="knob" aria-hidden="true"></span>Practice mode</button>`;
        sec('deep', 'Deep dives', deepDives(D.deep), tools);
      }
    }

    if (p.points && p.points.length) {
      const ex = p.examples || [];
      const has = ex.some(Boolean);
      const items = p.points.map((x, i) => `<li><div class="pt">${md(x)}</div>${ex[i] ? codePanel(ex[i], true) : ''}</li>`).join('');
      const tools = has ? `<button class="switch" role="switch" aria-checked="${S.examples}" data-act="examples"><span class="knob" aria-hidden="true"></span>Examples</button>` : '';
      sec('points', D ? 'Key takeaways' : 'Key points', `<ul class="points${has ? ' with-ex' : ''}${S.examples ? '' : ' hide-ex'}">${items}</ul>`, tools);
    }
    if (p.use || p.avoid) {
      sec('fit', 'When to use it', `<div class="split">
        ${p.use ? `<div class="yes"><h3>${ICON.check} Use it when</h3>${bullets(p.use)}</div>` : ''}
        ${p.avoid ? `<div class="no"><h3>${ICON.x} Skip it when</h3>${bullets(p.avoid)}</div>` : ''}
      </div>`);
    }
    if (p.compare) {
      const c = p.compare;
      const rows = c.rows.map((r) => `<tr>${r.map((cell, j) => j ? `<td>${md(cell)}</td>` : `<th scope="row">${md(cell)}</th>`).join('')}</tr>`).join('');
      sec('compare', esc(c.title), `${c.intro ? `<div class="prose compare-intro"><p>${md(c.intro)}</p></div>` : ''}
        <div class="table-wrap compare-table"><table><thead><tr>${c.head.map((h) => `<th scope="col">${md(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
        ${c.code ? `<div class="compare-code">${c.code.map((x) => `<div>${x.label ? `<h3>${md(x.label)}</h3>` : ''}${codePanel(x)}</div>`).join('')}</div>` : ''}
        ${c.note ? `<div class="prose compare-note"><p>${md(c.note)}</p></div>` : ''}`);
    }
    if (p.code) sec('code', 'Example', codePanel(p.code));
    if (p.table) {
      sec('table', esc(p.table.title || 'Reference'), `<div class="table-wrap"><table><thead><tr>${p.table.head.map((h) => `<th>${md(h)}</th>`).join('')}</tr></thead><tbody>${p.table.rows.map((r) => `<tr>${r.map((cell) => `<td>${md(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    }
    if (p.tip || p.warn || p.real) {
      sec('notes', 'Notes', [
        p.real && `<div class="callout real">${ICON.server}<div><strong class="k">In production</strong>${md(p.real)}</div></div>`,
        p.tip && `<div class="callout tip">${ICON.bulb}<div><strong class="k">Interview tip</strong>${md(p.tip)}</div></div>`,
        p.warn && `<div class="callout warn">${ICON.warn}<div><strong class="k">Watch out</strong>${md(p.warn)}</div></div>`
      ].filter(Boolean).join(''));
    }
    if (p.links && p.links.length) {
      sec('links', 'Sources and further reading', `<ul class="sources">${p.links.map(([title, url]) =>
        `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span class="st">${esc(title)}</span><span class="sd">${esc(hostOf(url))}</span>${ICON.ext}</a></li>`).join('')}</ul>`);
    }
    const rel = (p.related || []).map((id) => byId.get(id)).filter(Boolean);
    if (rel.length) sec('related', 'Related topics', `<div class="related">${rel.map((r) => `<a href="${topicHref(r)}">${esc(r.title)}<small>${esc(r.track.title)}</small></a>`).join('')}</div>`);

    const prev = topics[p.pos - 1];
    const next = topics[p.pos + 1];
    const learned = S.learned.has(p.id);
    const tDone = learnedIn(t);

    return `<div class="topic-layout">
      <article class="topic">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="#/">Home</a><span aria-hidden="true">/</span><a href="${trackHref(t)}">${esc(t.title)}</a></nav>
        <p class="ns">sd://${esc(t.id)}<span class="sep">/</span><b>${esc(p.id)}</b></p>
        <h1>${esc(p.title)}</h1>
        <div class="topic-meta">${level(p.level)}${(p.tags || []).map((g) => `<span class="chip">${esc(g)}</span>`).join('')}</div>
        <p class="lead">${md(p.summary)}</p>
        <div class="topic-actions">
          <button class="btn${learned ? ' is-on' : ''}" data-act="learn" aria-pressed="${learned}">${ICON.check}<span>${learned ? 'Learned' : 'Mark as learned'}</span></button>
        </div>
        ${body}
        <nav class="pager" aria-label="Previous and next topic">
          ${prev ? `<a class="prev" href="${topicHref(prev)}"><small>Previous</small><strong>${esc(prev.title)}</strong></a>` : ''}
          ${next ? `<a class="next" href="${topicHref(next)}"><small>Next${next.track !== t ? ' track: ' + esc(next.track.title) : ''}</small><strong>${esc(next.title)}</strong></a>` : ''}
        </nav>
      </article>
      <aside class="toc" aria-label="On this page">
        <p>On this page</p>
        <ol>${toc.map(([id, title]) => `<li><a href="#" data-act="jump" data-to="sec-${id}">${title}</a></li>`).join('')}</ol>
        <div class="mini">
          <span>${esc(t.title)}: ${tDone} of ${t.topics.length} learned</span>
          <span><kbd>[</kbd> <kbd>]</kbd> previous, next</span>
          <span><kbd>L</kbd> mark as learned</span>
        </div>
      </aside>
    </div>`;
  }

  function viewMissing() {
    return `<div class="empty" style="max-width:var(--measure);margin:40px auto"><h2>That page does not exist</h2><p>The link may point to a topic that was renamed. Search for it, or go back to the learning path.</p><div class="btn-row"><button class="btn btn-primary" data-act="palette">Search topics</button><a class="btn" href="#/">Go to the learning path</a></div></div>`;
  }

  /* ---------- sidebar ---------- */
  function renderTree() {
    const tree = $('#tree');
    const scroll = tree.scrollTop;
    tree.innerHTML = stages.map((st) => `<p class="tree-stage">${esc(st)}</p>` + tracks.filter((t) => t.stage === st).map((t) => {
      const open = S.open.has(t.id);
      const done = learnedIn(t);
      return `<div class="tree-track">
        <button class="tree-head" data-act="tree" data-id="${t.id}" aria-expanded="${open}">${ICON.chev}<span class="t">${esc(t.title)}</span><span class="n${done === t.topics.length ? ' done' : ''}">${done}/${t.topics.length}</span></button>
        <ul class="tree-list"${open ? '' : ' hidden'}>
          <li><a class="tree-track-link" href="${trackHref(t)}" data-track="${t.id}">Track overview</a></li>
          ${t.topics.map((p) => `<li><a href="${topicHref(p)}" data-id="${p.id}"><span class="dot${S.learned.has(p.id) ? ' on' : ''}"></span>${esc(p.short || p.title)}</a></li>`).join('')}
        </ul>
      </div>`;
    }).join('')).join('');
    tree.scrollTop = scroll;
    markActive();
  }

  function markActive() {
    $$('.tree a.active, .tree-head.active').forEach((a) => a.classList.remove('active'));
    let t = null;
    if (CUR.kind === 'topic') {
      const a = $(`.tree a[data-id="${CUR.data.id}"]`);
      if (a) a.classList.add('active');
      t = CUR.data.track;
    } else if (CUR.kind === 'track') {
      t = CUR.data;
      const a = $(`.tree a[data-track="${t.id}"]`);
      if (a) a.classList.add('active');
    }
    if (t) {
      const head = $(`.tree-head[data-id="${t.id}"]`);
      if (head) head.classList.add('active');
    }
  }

  function revealInTree(t) {
    if (!S.open.has(t.id)) {
      S.open.add(t.id);
      persist();
      const head = $(`.tree-head[data-id="${t.id}"]`);
      if (head) { head.setAttribute('aria-expanded', 'true'); head.nextElementSibling.hidden = false; }
    }
    const active = $('.tree a.active') || $(`.tree-head[data-id="${t.id}"]`);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function updateChrome() {
    const n = S.learned.size;
    $('#overall').innerHTML = `<div class="overall-row"><span>Your progress</span><span><strong>${n}</strong> of ${topics.length} learned</span></div><div class="bar"><i style="width:${pct(n, topics.length)}%"></i></div>`;
  }

  /* ---------- router ---------- */
  let CUR = { kind: null, data: null };
  let spy = null;
  let firstRender = true;

  function show(html, kind, data, title) {
    CUR = { kind, data };
    const main = $('#main');
    main.innerHTML = `<div class="view">${html}</div>`;
    document.title = title ? `${title} | ${SITE}` : SITE;
    window.scrollTo(0, 0);
    markActive();
    if (data && kind === 'topic') revealInTree(data.track);
    if (data && kind === 'track') revealInTree(data);
    if (spy) { spy.disconnect(); spy = null; }
    if (kind === 'topic') setupSpy();
    if (!firstRender) main.focus({ preventScroll: true });
    firstRender = false;
    onScroll();
  }

  function route() {
    closeNav();
    closePalette();
    const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
    const [a, b, c] = parts;
    if (!a) return show(viewHome(), 'home', null);
    if (a === 't') {
      const t = tracks.find((x) => x.id === b);
      if (!t) return show(viewMissing(), 'missing');
      if (!c) return show(viewTrack(t), 'track', t, t.title);
      const p = byId.get(c);
      if (p && p.track === t) return show(viewTopic(p), 'topic', p, p.title);
      return show(viewMissing(), 'missing');
    }
    return show(viewMissing(), 'missing');
  }

  function setupSpy() {
    const links = $$('.toc a[data-to]');
    if (!links.length || !('IntersectionObserver' in window)) return;
    spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) links.forEach((l) => l.classList.toggle('on', l.dataset.to === e.target.id));
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    links.forEach((l) => { const s = document.getElementById(l.dataset.to); if (s) spy.observe(s); });
  }

  /* ---------- actions ---------- */
  function toggleLearn() {
    if (CUR.kind !== 'topic') return;
    const p = CUR.data;
    const on = !S.learned.has(p.id);
    if (on) S.learned.add(p.id); else S.learned.delete(p.id);
    persist();
    const btn = $('[data-act="learn"]');
    if (btn) {
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
      btn.querySelector('span').textContent = on ? 'Learned' : 'Mark as learned';
    }
    renderTree();
    updateChrome();
    const mini = $('.toc .mini span');
    if (mini) mini.textContent = `${p.track.title}: ${learnedIn(p.track)} of ${p.track.topics.length} learned`;
    if (on && learnedIn(p.track) === p.track.topics.length) {
      toast(`Track complete: ${p.track.title}`);
      confetti();
    } else toast(on ? 'Marked as learned' : 'Removed from learned');
  }

  function step(dir) {
    if (CUR.kind !== 'topic') return;
    const n = topics[CUR.data.pos + dir];
    if (n) location.hash = topicHref(n);
  }

  function currentTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr) return attr;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function toggleTheme() {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    store.set('theme', next);
  }

  function setTrace(name) {
    if (!TRACES[name]) return;
    S.trace = name;
    const box = $('#trace');
    if (!box) return;
    $$('.seg button', box).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === name)));
    $('#trace-body').innerHTML = traceHtml(name);
    box.classList.remove('play');
    void box.offsetWidth;
    box.classList.add('play');
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function confetti() {
    if (reducedMotion()) return;
    const cv = $('#confetti');
    const ctx = cv.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#0A7568', '#4FD1C1', '#FFB547', '#8EC7FF', '#F79BBE'];
    const bits = Array.from({ length: 150 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.3,
      vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 13 - 4,
      s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35,
      c: colors[(Math.random() * colors.length) | 0]
    }));
    let frame = 0;
    (function tick() {
      ctx.clearRect(0, 0, W, H);
      for (const b of bits) {
        b.vy += 0.36; b.vx *= 0.985; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
      }
      if (++frame < 170) requestAnimationFrame(tick); else ctx.clearRect(0, 0, W, H);
    })();
  }

  function copyCode(btn) {
    const fig = btn.closest('.code');
    const srcs = codeStore.get(fig.dataset.code) || [];
    const tabs = $$('.code-tab', fig);
    const i = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
    const text = srcs[i] || '';
    const done = () => {
      btn.classList.add('done');
      btn.querySelector('span').textContent = 'Copied';
      setTimeout(() => { btn.classList.remove('done'); btn.querySelector('span').textContent = 'Copy'; }, 1600);
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch { toast('Copy failed. Select the code and copy it manually.'); }
    ta.remove();
  }

  function selectTab(btn) {
    const fig = btn.closest('.code');
    const i = Number(btn.dataset.i);
    $$('.code-tab', fig).forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    $$('pre', fig).forEach((pre, k) => { pre.hidden = k !== i; });
  }

  function openNav() { document.body.classList.add('nav-open'); }
  function closeNav() { document.body.classList.remove('nav-open'); }

  function openHelp() { $('#help').hidden = false; $('#help .btn').focus(); }
  function closeHelp() { $('#help').hidden = true; }

  function resetProgress() {
    if (!window.confirm('Reset your learning progress in this browser?')) return;
    S.learned.clear();
    S.last = null;
    store.set('last', null);
    persist();
    renderTree();
    updateChrome();
    route();
    toast('Progress reset');
  }

  /* ---------- command palette ---------- */
  const P = { items: [], sel: 0, opener: null };

  function search(q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = [];
    for (const p of topics) {
      const title = p.title.toLowerCase();
      const tags = (p.tags || []).join(' ').toLowerCase();
      const trackT = p.track.title.toLowerCase();
      const summary = p.summary.toLowerCase();
      let score = 0;
      let ok = true;
      for (const term of terms) {
        if (title.startsWith(term)) score += 12;
        else if (new RegExp('\\b' + rxEsc(term)).test(title)) score += 9;
        else if (title.includes(term)) score += 6;
        else if (tags.includes(term)) score += 4;
        else if (trackT.includes(term)) score += 2;
        else if (summary.includes(term)) score += 1;
        else { ok = false; break; }
      }
      if (ok) out.push([score - p.level * 0.01, p]);
    }
    return out.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }

  function hilite(text, q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean).map((t) => rxEsc(esc(t)));
    const html = esc(text);
    if (!terms.length) return html;
    return html.replace(new RegExp('(' + terms.join('|') + ')', 'gi'), '<mark>$1</mark>');
  }

  function renderPalette() {
    const q = $('#palette-q').value.trim();
    const groups = [];
    if (!q) {
      const last = S.last && byId.get(S.last);
      const jump = [];
      if (last) jump.push({ href: topicHref(last), title: last.title, sub: 'Continue where you left off', right: level(last.level) });
      if (jump.length) groups.push(['Jump back in', jump]);
      groups.push(['Tracks', tracks.map((t) => ({ href: trackHref(t), title: t.title, sub: `${t.stage}, ${plural(t.topics.length, t.problems ? 'problem' : 'topic')}`, right: `<span class="chip">${learnedIn(t)}/${t.topics.length}</span>` }))]);
    } else {
      const ts = tracks.filter((t) => t.title.toLowerCase().includes(q.toLowerCase()));
      if (ts.length) groups.push(['Tracks', ts.map((t) => ({ href: trackHref(t), title: t.title, html: hilite(t.title, q), sub: plural(t.topics.length, t.problems ? 'problem' : 'topic') }))]);
      const hits = search(q).slice(0, 40);
      if (hits.length) groups.push(['Topics', hits.map((p) => ({ href: topicHref(p), title: p.title, html: hilite(p.title, q), sub: `${p.track.title}. ${p.summary.replace(/[`*]/g, '')}`, right: level(p.level) }))]);
    }
    P.items = groups.flatMap((g) => g[1]);
    P.sel = 0;
    let k = 0;
    const list = $('#palette-list');
    list.innerHTML = groups.length
      ? groups.map(([name, items]) => `<li class="grp" role="presentation">${esc(name)}</li>` + items.map((it) => {
        const i = k++;
        return `<li role="presentation"><a href="${it.href}" role="option" id="po-${i}" data-i="${i}" aria-selected="${i === 0}"><span class="pt">${it.html || esc(it.title)}</span>${it.sub ? `<span class="ps">${esc(it.sub)}</span>` : ''}${it.right ? `<span class="pr">${it.right}</span>` : ''}</a></li>`;
      }).join('')).join('')
      : `<li class="none">No topics match "${esc(q)}". Try a shorter word, a technology such as kafka or redis, or a tag such as sharding.</li>`;
    $('#palette-q').setAttribute('aria-activedescendant', P.items.length ? 'po-0' : '');
  }

  function movePalette(d) {
    if (!P.items.length) return;
    P.sel = (P.sel + d + P.items.length) % P.items.length;
    $$('#palette-list a').forEach((a) => a.setAttribute('aria-selected', String(Number(a.dataset.i) === P.sel)));
    const el = $(`#po-${P.sel}`);
    if (el) el.scrollIntoView({ block: 'nearest' });
    $('#palette-q').setAttribute('aria-activedescendant', 'po-' + P.sel);
  }

  function openPalette() {
    P.opener = document.activeElement;
    $('#palette').hidden = false;
    const input = $('#palette-q');
    input.value = '';
    renderPalette();
    input.focus();
  }
  function closePalette() {
    const pal = $('#palette');
    if (pal.hidden) return;
    pal.hidden = true;
    if (P.opener && document.contains(P.opener)) P.opener.focus({ preventScroll: true });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (e.target.closest('#palette-list a')) closePalette();
      return;
    }
    const act = el.dataset.act;
    switch (act) {
      case 'learn': toggleLearn(); break;
      case 'copy': copyCode(el); break;
      case 'examples': {
        S.examples = el.getAttribute('aria-checked') !== 'true';
        store.set('examples', S.examples);
        el.setAttribute('aria-checked', String(S.examples));
        const list = $('.points');
        if (list) list.classList.toggle('hide-ex', !S.examples);
        break;
      }
      case 'practice': {
        S.practice = el.getAttribute('aria-checked') !== 'true';
        store.set('practice', S.practice);
        el.setAttribute('aria-checked', String(S.practice));
        const box = $('.dds');
        if (box) {
          box.classList.toggle('practice', S.practice);
          $$('.dd.revealed', box).forEach((d) => d.classList.remove('revealed'));
        }
        toast(S.practice ? 'Practice mode: answer each question before you reveal it' : 'All approaches shown');
        break;
      }
      case 'reveal': {
        const card = el.closest('.dd');
        card.classList.add('revealed');
        const first = $('.opt', card);
        if (first) {
          first.setAttribute('tabindex', '-1');
          first.focus({ preventScroll: true });
        }
        break;
      }
      case 'trace': setTrace(el.dataset.v); break;
      case 'tab': selectTab(el); break;
      case 'tree': {
        const id = el.dataset.id;
        const open = el.getAttribute('aria-expanded') !== 'true';
        el.setAttribute('aria-expanded', String(open));
        el.nextElementSibling.hidden = !open;
        if (open) S.open.add(id); else S.open.delete(id);
        persist();
        break;
      }
      case 'level': S.level = Number(el.dataset.l); show(viewTrack(CUR.data), 'track', CUR.data, CUR.data.title); break;
      case 'jump': {
        e.preventDefault();
        const target = document.getElementById(el.dataset.to);
        if (target) target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        break;
      }
      case 'palette': openPalette(); break;
      case 'theme': toggleTheme(); break;
      case 'help': openHelp(); break;
      case 'close-help': closeHelp(); break;
      case 'open-nav': openNav(); break;
      case 'close-nav': closeNav(); break;
      case 'reset': resetProgress(); break;
      case 'skip': e.preventDefault(); $('#main').focus(); break;
      default: break;
    }
  });

  $('#palette').addEventListener('click', (e) => { if (e.target.id === 'palette') closePalette(); });
  $('#help').addEventListener('click', (e) => { if (e.target.id === 'help') closeHelp(); });
  $('#palette-q').addEventListener('input', renderPalette);

  document.addEventListener('keydown', (e) => {
    const key = e.key;
    if ((e.metaKey || e.ctrlKey) && key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('#palette').hidden) openPalette(); else closePalette();
      return;
    }
    if (!$('#palette').hidden) {
      if (key === 'Escape') { e.preventDefault(); closePalette(); }
      else if (key === 'ArrowDown') { e.preventDefault(); movePalette(1); }
      else if (key === 'ArrowUp') { e.preventDefault(); movePalette(-1); }
      else if (key === 'Enter') {
        e.preventDefault();
        const it = P.items[P.sel];
        if (it) { closePalette(); location.hash = it.href; }
      }
      return;
    }
    if (key === 'Escape') { closeHelp(); closeNav(); return; }
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('#help').hidden && key !== '?') return;

    // Arrow keys move between code tabs when a tab has focus.
    if ((key === 'ArrowRight' || key === 'ArrowLeft') && document.activeElement.classList.contains('code-tab')) {
      const tabs = $$('.code-tab', document.activeElement.closest('.code'));
      const i = tabs.indexOf(document.activeElement);
      const n = tabs[(i + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      selectTab(n);
      n.focus();
      e.preventDefault();
      return;
    }

    switch (key) {
      case '/': e.preventDefault(); openPalette(); break;
      case '?': if ($('#help').hidden) openHelp(); else closeHelp(); break;
      case 't': case 'T': toggleTheme(); break;
      case '[': step(-1); break;
      case ']': step(1); break;
      case 'l': case 'L': toggleLearn(); break;
      default: break;
    }
  });

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      $('#readbar').style.transform = `scaleX(${CUR.kind === 'topic' && max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('hashchange', route);

  /* ---------- boot ---------- */
  const skip = $('.skip');
  skip.dataset.act = 'skip';
  if (navigator.platform && !/Mac|iPhone|iPad/.test(navigator.platform)) $$('.kbd-hint').forEach((k) => { k.textContent = 'Ctrl K'; });
  $('.search-label').textContent = `Search ${topics.length} topics, technologies, problems`;
  if (!S.open.size && tracks[0]) S.open.add(tracks[0].id);
  renderTree();
  updateChrome();
  route();
})();
