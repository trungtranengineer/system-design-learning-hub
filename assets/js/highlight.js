/*
 * Tiny dependency-free syntax highlighter.
 * Each language is an ordered list of [tokenClass, RegExp]. Rules are merged
 * into one alternation; the first rule that matches at a position wins.
 * Rule sources must only use non-capturing groups.
 *
 * Languages: py (pseudocode), http, sql, cql, redis, lua, json, yaml, sh, js,
 * calc (capacity estimates) and text.
 */
(() => {
  'use strict';

  const words = (list) => new RegExp('\\b(?:' + list.trim().split(/\s+/).join('|') + ')\\b');

  const SQL = [
    ['c', /--[^\n]*/],
    ['s', /'(?:[^']|'')*'/],
    ['p', /\$\d+|:\w+|\?/],
    ['k', words(`SELECT FROM WHERE AND OR NOT INSERT INTO VALUES UPDATE SET DELETE JOIN INNER LEFT RIGHT
      OUTER ON GROUP BY ORDER HAVING AS CREATE TABLE INDEX PRIMARY KEY FOREIGN REFERENCES NULL IS
      IN EXISTS LIMIT OFFSET DISTINCT COUNT SUM AVG MIN MAX BEGIN COMMIT ROLLBACK TRANSACTION WITH
      UNION ALL CASE WHEN THEN ELSE END INT INTEGER BIGINT SMALLINT TEXT VARCHAR CHAR BOOLEAN BOOL
      NUMERIC DECIMAL REAL DOUBLE TIMESTAMP TIMESTAMPTZ DATE INTERVAL UUID JSONB BYTEA SERIAL
      BIGSERIAL DEFAULT UNIQUE CHECK CONSTRAINT RETURNING FOR SHARE NOWAIT SKIP LOCKED CONFLICT DO
      NOTHING USING GIN GIST BTREE HASH BRIN INCLUDE CONCURRENTLY ALTER ADD COLUMN DROP IF
      PARTITION RANGE LIST OF VIEW MATERIALIZED REFRESH EXPLAIN ANALYZE ISOLATION LEVEL
      SERIALIZABLE REPEATABLE READ COMMITTED NOW ASC DESC CLUSTERING KEYSPACE TTL TIMEUUID MAP
      FROZEN COUNTER ALLOW FILTERING APPLY BATCH LOGGED UNLOGGED USE TO GRANT INTERVAL EXTRACT
      EPOCH GENERATED ALWAYS STORED VECTOR`)],
    ['f', /\b[a-z_][\w]*(?=\s*\()/],
    ['n', /\b\d+(?:\.\d+)?\b/]
  ];

  const LANGS = {
    py: [
      ['c', /#[^\n]*/],
      ['s', /[rbf]?"""[\s\S]*?"""|[rbf]?'''[\s\S]*?'''|[rbf]?"(?:[^"\\\n]|\\.)*"|[rbf]?'(?:[^'\\\n]|\\.)*'/],
      ['p', /^[ \t]*@[\w.]+/],
      ['k', words(`def class return if elif else for while in not and or is None True False import from as
        with try except finally raise yield async await lambda pass break continue global nonlocal del assert match case`)],
      ['n', /\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b/],
      ['f', /\b[A-Za-z_]\w*(?=\()/],
      ['t', /\b[A-Z][A-Za-z0-9_]*\b/],
      ['o', /->|:=|==|!=|<=|>=/]
    ],
    http: [
      ['c', /^[ \t]*(?:#|\/\/)[^\n]*/],
      ['k', /^[ \t]*(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|CONNECT|WS|SSE)\b|\bHTTP\/\d(?:\.\d)?\b/],
      ['n', /(?<=(?:HTTP\/\d(?:\.\d)?|->|→)\s+)\d{3}\b[^\n]*/],
      ['f', /^[ \t]*[A-Za-z][\w-]*(?=:\s)|"(?:[^"\\]|\\.)*"(?=\s*:)/],
      ['s', /"(?:[^"\\]|\\.)*"/],
      ['p', /\{[\w.?]+\}|(?<=[?&])[\w.]+(?==)/],
      ['k', /\b(?:true|false|null)\b/],
      ['o', /->|→/],
      ['n', /-?\b\d+(?:\.\d+)?\b/]
    ],
    sql: SQL,
    cql: SQL,
    redis: [
      ['c', /(?:^|(?<=\s))#[^\n]*/],
      ['s', /"(?:[^"\\]|\\.)*"|'[^']*'/],
      ['k', /^[ \t]*[A-Z][A-Z.]+\b|\b(?:EX|PX|NX|XX|KEEPTTL|GET|WITHSCORES|LIMIT|BYSCORE|REV|COUNT|MATCH|BLOCK|STREAMS|GROUP|MAXLEN|ID|WITHDIST|WITHCOORD|ASC|DESC|FROMLONLAT|FROMMEMBER|BYRADIUS|BYBOX|STORE|M|KM)\b/],
      ['p', /\b[\w-]+:[\w:{}.*-]+/],
      ['n', /(?:^|(?<=\s))[-+]?\d+(?:\.\d+)?\b/]
    ],
    lua: [
      ['c', /--[^\n]*/],
      ['s', /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/],
      ['k', words('local if then else elseif end return function and or not nil true false for do while repeat until in break')],
      ['t', /\b(?:redis|KEYS|ARGV|tonumber|tostring)\b/],
      ['f', /\b[a-z_][\w.]*(?=\()/],
      ['n', /\b\d+(?:\.\d+)?\b/]
    ],
    json: [
      ['c', /\/\/[^\n]*/],
      ['f', /"(?:[^"\\]|\\.)*"(?=\s*:)/],
      ['s', /"(?:[^"\\]|\\.)*"/],
      ['k', /\b(?:true|false|null)\b/],
      ['n', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/]
    ],
    yaml: [
      ['c', /(?:^|(?<=\s))#[^\n]*/],
      ['s', /"(?:[^"\\]|\\.)*"|'[^']*'/],
      ['f', /(?<=^[ \t]*(?:- )?)[\w.\/-]+(?=:(?:\s|$))/],
      ['k', /\b(?:true|false|null|yes|no)\b/],
      ['n', /\b\d+(?:\.\d+)*\b/]
    ],
    sh: [
      ['c', /(?:^|(?<=\s))#[^\n]*/],
      ['s', /"(?:[^"\\]|\\.)*"|'[^']*'/],
      ['p', /\$\{[^}]*\}|\$\w+/],
      ['f', /^[ \t]*(?:curl|redis-cli|psql|cqlsh|nodetool|kafka-[\w-]+(?:\.sh)?|aws|kubectl|docker|dig|nslookup|openssl|wrk|ab|cd|echo|export|temporal|zkCli\.sh)\b/],
      ['k', /(?<=\s)--?[A-Za-z][\w-]*/],
      ['n', /\b\d+(?:\.\d+)*\b/]
    ],
    js: [
      ['c', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
      ['s', /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/],
      ['k', words(`const let var function return if else for while of in new class async await try catch
        finally throw true false null undefined this typeof import export from default break continue switch case`)],
      ['n', /\b\d+(?:\.\d+)?\b/],
      ['f', /\b[A-Za-z_$][\w$]*(?=\()/],
      ['t', /\b[A-Z]\w*\b/],
      ['o', /=>|===|!==/]
    ],
    calc: [
      ['c', /#[^\n]*/],
      ['f', /^[ \t]*[A-Za-z][\w ./()-]*?(?=:\s)/],
      ['n', /~?\b\d[\d,_]*(?:\.\d+)?(?:\s?(?:[KMGTP]i?B|[KMBT]\b|ms|µs|us|ns|s\b|min|h\b|QPS|RPS|TPS|req\/s|\/s|\/day|bytes|B\b|%|x\b))?/],
      ['o', /≈|=|×|÷|\*|\/|\+|→/],
      ['k', /\b(?:per|day|month|year|peak|avg|total|read|write|reads|writes)\b/]
    ],
    text: []
  };

  const compiled = {};
  function compile(lang) {
    if (compiled[lang]) return compiled[lang];
    const rules = LANGS[lang] || [];
    const re = rules.length
      ? new RegExp(rules.map(([, r]) => '(' + r.source + ')').join('|'), 'gm')
      : null;
    return (compiled[lang] = { re, classes: rules.map(([k]) => k) });
  }

  const esc = (s) => s.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));

  /** Remove the first/last blank lines and the common indentation. */
  function clean(src) {
    const lines = String(src).replace(/\t/g, '    ').replace(/^\s*\n/, '').replace(/\s+$/, '').split('\n');
    const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
    const cut = indents.length ? Math.min(...indents) : 0;
    return lines.map((l) => l.slice(cut)).join('\n');
  }

  function tokenize(src, lang) {
    const { re, classes } = compile(lang);
    if (!re) return [[null, src]];
    const out = [];
    let last = 0;
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(src))) {
      if (m[0] === '') { re.lastIndex++; continue; }
      if (m.index > last) out.push([null, src.slice(last, m.index)]);
      let cls = null;
      for (let i = 1; i < m.length; i++) {
        if (m[i] !== undefined) { cls = classes[i - 1]; break; }
      }
      out.push([cls, m[0]]);
      last = m.index + m[0].length;
    }
    if (last < src.length) out.push([null, src.slice(last)]);
    return out;
  }

  /** Returns HTML: one <span class="line"> per source line. */
  function render(src, lang = 'py', alreadyClean = false) {
    const text = alreadyClean ? src : clean(src);
    const lines = [[]];
    for (const [cls, chunk] of tokenize(text, lang)) {
      chunk.split('\n').forEach((part, i) => {
        if (i > 0) lines.push([]);
        if (part) lines[lines.length - 1].push(cls ? `<span class="tk-${cls}">${esc(part)}</span>` : esc(part));
      });
    }
    return lines.map((l) => `<span class="line">${l.join('') || ' '}</span>`).join('');
  }

  window.HL = { render, clean, tokenize, languages: Object.keys(LANGS) };
})();
