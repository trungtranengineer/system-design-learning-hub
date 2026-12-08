# System Design Field Guide

A static study site for system design interviews and real-world architecture: a delivery framework for the interview, the core concepts, the key technologies, recurring patterns, advanced topics, 32 full problem walkthroughs and real engineering case studies.

**83 topics · 10 tracks · 32 problem walkthroughs with 106 deep dives · 279 code samples · about 53,000 words · 233 sources (189 unique URLs, all checked)**, December 2026.

The topic outline follows the public system design curriculum at [hellointerview.com](https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction). Every explanation, example and walkthrough on this site is original writing, and each topic links to the matching Hello Interview article plus primary sources (official documentation, papers and engineering blogs). This is an independent project, not affiliated with Hello Interview.

## What's inside

| Stage | Tracks |
| --- | --- |
| Interview playbook | What the interview tests, levels, preparation, the delivery framework, requirements, estimation, entities and API, high-level design, deep dives |
| Core concepts | Networking, load balancing, API design, data modeling, indexing, caching, replication, sharding, consistent hashing, CAP, queues, numbers to know |
| Key technologies | Redis, PostgreSQL, DynamoDB, Cassandra, Elasticsearch, Kafka, object storage, CDNs, API gateways, Flink, Temporal, ZooKeeper |
| Patterns | Real-time updates, contention, multi-step processes, scaling reads, scaling writes, large blobs, long-running tasks |
| Advanced topics | Proximity search, vector databases, time-series databases, probabilistic data structures, change data capture |
| Practice problems | Classic (Bitly, rate limiter, Dropbox, LeetCode, web crawler, distributed cache, job scheduler, notifications), Social and media (news feed, Instagram, live comments, post search, YouTube, top-K, news aggregator, Tinder), Real-time and location (WhatsApp, Google Docs, chess, ChatGPT, Uber, Yelp, local delivery, Strava), Commerce, finance and data (Ticketmaster, auctions, flash sales, payments, Robinhood, price tracker, ad click aggregator, metrics monitoring) |
| In the wild | Discord message storage, Figma multiplayer, Slack's job queue, Shopify inventory reservations, Spotify data-lake point queries, Meta's ZippyDB gateway |

**Concept topics** have a level (Beginner to Expert), an **In depth** explanation, key points with an example under most of them (pseudocode, SQL, CQL, Redis commands, HTTP, config or capacity math), comparison tables where useful, interview tips, pitfalls, sources and related topics.

**Problem walkthroughs** follow the delivery framework: the problem, functional and non-functional requirements, a back-of-the-envelope estimate, core entities, the API, a tiered architecture diagram with numbered request flows, and deep dives. Each deep dive compares several approaches labelled *Falls short*, *Works* or *Recommended*, with the trade-offs explained.

## Features

- **Learning path** home page with progress rings per track and stage, and an interactive request trace (cache miss vs cache hit)
- **Practice mode** on problem pages hides each deep dive's approaches until you reveal them, so you can answer first
- **Command palette** (`⌘K`, `Ctrl K` or `/`) to search topics, technologies, problems and tags
- **Progress tracking**: mark topics learned (stored in your browser only, under `sd.*` keys)
- **Examples** switch on each topic to show or hide the example under every key point
- Architecture diagrams colour-coded by component kind (service, database, cache, queue, object store, search, edge, client, external)
- Code panels with tabs, line numbers, copy button and a built-in highlighter (pseudocode, HTTP, SQL, CQL, Redis, Lua, JSON, YAML, shell, JavaScript, capacity estimates)
- Dark and light themes, keyboard shortcuts, a mobile layout, reduced-motion support
- No build step and no dependencies apart from Google Fonts

## Run it

Open `index.html` in a browser. Everything loads from plain `<script>` tags, so no server is needed.

If your browser restricts local files, serve the folder instead:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `⌘K` / `Ctrl K` / `/` | Search |
| `[` `]` | Previous or next topic |
| `L` | Mark the open topic as learned |
| `T` | Toggle dark mode |
| `?` | Show all shortcuts |

## Project structure

```
index.html                    app shell; lists content files in roadmap order
assets/css/styles.css         design tokens, light and dark themes, layout, diagram and deep-dive styles
assets/js/highlight.js        tiny syntax highlighter
assets/js/app.js              router, views, problem walkthrough rendering, search, progress
content/_registry.js          DN registry, roadmap stages, topic and design schema docs
content/01-05-*.js            concept tracks (playbook, concepts, technologies, patterns, advanced)
content/06-09-problems-*.js   problem walkthroughs (each topic has a `design` block)
content/10-case-studies.js    engineering case studies
content/links.js              sources for every topic, keyed by topic id
tools/validate.mjs            content validator
tools/check-links.mjs         checks every source URL responds
```

## Adding or editing content

1. Edit a file in `content/` (or add one and list it in `index.html`). The topic schema, including the `design` block for problems, is documented at the top of `content/_registry.js`.
2. Every topic needs `details` (paragraphs; a line starting with `### ` becomes a subheading), key `points`, and at least one source in `content/links.js`. `examples` is optional; when present it needs one entry per key point, in order, with `null` where a point has no example.
3. Problems need functional and non-functional requirements, entities, an API, at least two diagram tiers (`kind:Name`, where kind is `client`, `edge`, `svc`, `worker`, `db`, `cache`, `queue`, `blob`, `search` or `ext`), flow steps, and at least two deep dives with `weak`, `ok` or `best` options.
4. Code samples use the `c` tag (`String.raw`), so backslashes stay literal. Do not put backticks or `${` inside samples.
5. Run the checks:

```sh
node tools/validate.mjs       # structure, IDs, related links, markdown, code languages, design blocks
node tools/check-links.mjs    # requests every source URL (takes a minute or two; throttled per host)
```

## Hosting

The site is published with GitHub Pages from the `main` branch root:
**https://trungtranengineer.github.io/system-design-learning-hub/**

It is static, so any static host works. The empty `.nojekyll` file stops Jekyll from skipping files that start with `_`, such as `content/_registry.js`.

## Accuracy notes

- Numbers such as per-node throughput and latency are order-of-magnitude anchors, not benchmarks; the topics say so where they appear. Check current documentation for limits that change, such as DynamoDB partition throughput or S3 request rates.
- Product facts reflect December 2026: for example, Kafka 4.0 runs on KRaft without ZooKeeper, Redis 8 added an AGPL licence option and Valkey is the Linux Foundation fork, and OpenSearch is the AWS-led Elasticsearch fork.
- Case-study figures were checked against the original engineering posts linked from each topic. The Spotify and Meta posts report no production latency or cost measurements, and Meta's connection-reduction figures come from a model; the topics say so.
- Code samples are short sketches that illustrate one idea each. They are not production code and are not meant to run as-is.
