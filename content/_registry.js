/*
 * Content registry.
 *
 * Every track file in /content calls DN.track({...}) once. Tracks appear in
 * the order their <script> tags are listed in index.html. All topic text is
 * written for this site; Hello Interview's public curriculum supplies only
 * the topic outline, and each topic links to sources in content/links.js.
 *
 * Code samples use the global tag `c` (String.raw), so backslashes such as
 * "\n" stay literal. Avoid backticks and "${" inside samples.
 *
 * Track shape:
 *   { id, title, stage, blurb, problems?: true, topics: [...] }
 *
 * Topic shape (all fields except id, title, level, summary and details are optional):
 * {
 *   id: 'unique-kebab-id',          // unique across ALL tracks
 *   title: 'Readable title',
 *   short: 'Sidebar label',          // optional shorter title for the sidebar
 *   level: 1,                        // 1 Beginner, 2 Intermediate, 3 Advanced, 4 Expert
 *   tags: ['tag'],
 *   summary: 'One or two sentences. Supports `code` and **bold**.',
 *   details: ['Paragraph.', '### Subheading', 'Paragraph.'],   // "In depth" (or "The problem")
 *   points: ['Key point'],
 *   examples: [c`...`, null, { lang: 'sql', src: c`...` }],   // optional; one entry per point, null = none
 *   use: ['When to use it'], avoid: ['When to skip it'],
 *   compare: { title, intro, head: [...], rows: [[...]], note },
 *   table: { title, head: [...], rows: [[...]] },
 *   code: [{ name, lang, src }],
 *   tip: 'Interview tip', warn: 'Common pitfall', real: 'Where this shows up in production',
 *   related: ['other-topic-id'],
 *
 *   // Problem walkthroughs add a design block:
 *   design: {
 *     functional: ['Users can ...'], nonFunctional: ['...'], outOfScope: ['...'],
 *     scale: c`...`,                          // capacity estimate, rendered as lang "calc"
 *     entities: [['Name', 'What it holds']],
 *     api: c`...`,                            // rendered as lang "http"
 *     hld: {
 *       layers: [['client:Web / mobile'], ['edge:API gateway'], ['svc:Service', 'worker:Worker'],
 *                ['db:Postgres', 'cache:Redis', 'queue:Kafka', 'blob:S3', 'search:Elasticsearch', 'ext:Stripe']],
 *       steps: ['How a request flows ...']
 *     },
 *     deep: [{ q: 'Question', context: 'Why it is hard',
 *              options: [{ name, verdict: 'weak' | 'ok' | 'best', text, code? }] }]
 *   }
 * }
 *
 * Code languages: py (pseudocode, the default), http, sql, cql, redis, lua,
 * json, yaml, sh, js, calc, text.
 */
window.DN = {
  tracks: [],
  track(t) { this.tracks.push(t); },
  deep: {},
  deepDive(map) { Object.assign(this.deep, map); },

  /* Roadmap stages, in learning order. Each track names its stage. */
  stages: {
    'Interview playbook': 'What the interview tests and a repeatable way to run 45 minutes, from requirements to deep dives.',
    'Core concepts': 'Networking, APIs, data modeling, caching, sharding, replication and the trade-offs behind them.',
    'Key technologies': 'The databases, caches, queues and infrastructure you will reach for, and what each is good at.',
    'Patterns': 'Recurring problems with known solutions: real-time updates, contention, scaling reads and writes, and more.',
    'Advanced topics': 'Specialised techniques that turn up in harder problems: geo search, vectors, time series, sketches and CDC.',
    'Practice problems': 'Full walkthroughs: requirements, entities, API, high-level design and the deep dives that matter.',
    'In the wild': 'How real companies solved these problems in production, summarised from their engineering posts.'
  }
};
window.c = String.raw;
