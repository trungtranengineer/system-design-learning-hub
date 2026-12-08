DN.track({
  id: 'concepts',
  title: 'Core Concepts',
  stage: 'Core concepts',
  blurb: 'The ideas behind every design decision: networking, load balancing, API design, data modeling, indexing, caching, replication, sharding, consistent hashing, CAP, queues and the numbers worth memorising.',
  topics: [
    {
      id: 'networking-essentials',
      title: 'Networking Essentials',
      short: 'Networking essentials',
      level: 1,
      tags: ['tcp', 'udp', 'http', 'dns', 'tls', 'websockets'],
      summary: 'Enough networking to make good design choices: the layers that matter (IP, TCP/UDP, HTTP), what a request costs in round trips, and the options for pushing data from server to client.',
      details: [
        'You rarely need deep networking knowledge in a design interview, but a few facts shape many decisions: how long a round trip takes, which protocol fits which traffic, and how a server can push updates to clients.',
        '### The layers that matter',
        'Of the OSI model, three layers come up. **Layer 3 (IP)** routes packets between machines by address. **Layer 4 (TCP or UDP)** carries data between processes. TCP gives you an ordered, reliable byte stream with congestion control, at the cost of a connection handshake and head-of-line blocking. UDP sends independent datagrams with no delivery guarantee, which suits real-time media, games and DNS, where a late packet is useless anyway. **Layer 7 (application)** is where HTTP, gRPC, WebSockets and DNS live, and it is where most design choices are made.',
        '### What a request costs',
        'A new HTTPS connection needs a DNS lookup (often cached), a TCP handshake (one round trip), and a TLS handshake (one round trip with TLS 1.3). Only then can the request go out. Within a data centre a round trip is about half a millisecond. Across a continent it is tens of milliseconds, and between continents it can be 100 to 200 ms. This is why connection reuse and keep-alive matter, why CDNs put content near users, and why chatty APIs that need many sequential calls feel slow on mobile networks.',
        '### HTTP versions',
        '**HTTP/1.1** sends one request at a time per connection, so browsers open several connections in parallel. **HTTP/2** multiplexes many concurrent requests over one TCP connection and compresses headers; gRPC is built on it. **HTTP/3** runs over **QUIC**, a protocol built on UDP that removes TCP head-of-line blocking and handles changing networks well, which helps on mobile.',
        '### Pushing data to clients',
        'Plain HTTP is request and response, so the client must ask. For real-time features there are four options. **Short polling** asks every few seconds: simple, but wasteful and laggy. **Long polling** holds the request open until there is data or a timeout. **Server-Sent Events (SSE)** keep one HTTP response open and stream events from server to client; it is one-way and reconnects automatically. **WebSockets** upgrade an HTTP connection to a full-duplex channel, which suits chat, games and collaborative editing. The Real-time Updates pattern covers the trade-offs in depth.',
        '### DNS',
        'DNS maps names to IP addresses through a hierarchy of resolvers and caches, each honouring a TTL. It is also a coarse load-balancing tool: a name can return several addresses, or different addresses depending on the client\'s location (GeoDNS). Because of caching, DNS changes take time to propagate, so it is not suited to fast failover by itself.'
      ],
      points: [
        'TCP gives reliable, ordered delivery with handshake cost; UDP trades reliability for low latency (media, games, DNS).',
        'A fresh HTTPS connection costs DNS + TCP + TLS round trips before the first byte; reuse connections and put content near users.',
        'HTTP/2 multiplexes requests over one connection; HTTP/3 runs on QUIC over UDP and avoids TCP head-of-line blocking.',
        'For server push, choose between long polling, Server-Sent Events (one-way) and WebSockets (bidirectional).',
        'DNS resolves names through caches with TTLs, and can spread load geographically, but it is slow for failover.'
      ],
      examples: [
        null,
        { lang: 'calc', name: 'First request cost', src: c`
Cross-continent RTT: ~80 ms
DNS (cache miss)   1 RTT  ≈ 80 ms
TCP handshake      1 RTT  ≈ 80 ms
TLS 1.3 handshake  1 RTT  ≈ 80 ms
HTTP request       1 RTT  ≈ 80 ms
Total ≈ 320 ms before any server work → reuse connections, use a CDN edge
` },
        null,
        { lang: 'js', name: 'SSE vs WebSocket (browser)', src: c`
// Server-Sent Events: server -> client only, auto-reconnects
const events = new EventSource('/live/scores?match=123');
events.onmessage = (e) => render(JSON.parse(e.data));

// WebSocket: full duplex
const ws = new WebSocket('wss://chat.example.com/ws');
ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room: 'r42' }));
ws.onmessage = (e) => appendMessage(JSON.parse(e.data));
` },
        { lang: 'sh', name: 'Inspect DNS', src: c`
dig +noall +answer api.example.com
# api.example.com.  60  IN  A  203.0.113.10
# api.example.com.  60  IN  A  203.0.113.11     <- two addresses, 60 s TTL
` }
      ],
      tip: 'When a design involves mobile clients, mention round trips explicitly. Collapsing three sequential calls into one aggregated endpoint can save hundreds of milliseconds on a poor network.',
      related: ['load-balancing', 'api-design', 'realtime-updates', 'cdn']
    },
    {
      id: 'load-balancing',
      title: 'Load Balancing',
      short: 'Load balancing',
      level: 2,
      tags: ['load balancer', 'l4', 'l7', 'health checks', 'horizontal scaling'],
      summary: 'A load balancer spreads requests across a pool of identical servers, removes unhealthy ones, and lets you scale horizontally. Layer 4 balancers route connections; layer 7 balancers understand HTTP and can route by path, header or cookie.',
      details: [
        'Horizontal scaling means running many copies of a stateless service and spreading traffic across them. A load balancer is the component that does the spreading. It also performs **health checks**, removing instances that stop responding, so a single crashed server does not cause errors for users.',
        '### Layer 4 vs layer 7',
        'A **layer 4** load balancer works at the TCP or UDP level. It picks a backend when a connection opens and forwards packets without looking inside them. It is very fast and protocol-agnostic, and it suits long-lived connections such as WebSockets. A **layer 7** load balancer terminates HTTP. It can route `/api/search` to one pool and `/api/orders` to another, inspect headers and cookies, terminate TLS, retry failed requests, and add rate limiting or authentication. It costs a little more CPU and latency per request.',
        '### Algorithms',
        '**Round robin** cycles through backends and works when requests cost about the same. **Least connections** or least outstanding requests sends work to the least busy server, which helps when request costs vary. **Weighted** variants account for servers of different sizes. **Hash-based** routing (on client IP, user ID or a key) sends the same client to the same backend, which is useful for caches or session affinity; consistent hashing keeps most assignments stable when servers are added or removed.',
        '### Statelessness',
        'Load balancing works best when any server can handle any request. Keep session state out of the application servers and put it in a shared store (Redis, a database) or in a signed token on the client. Sticky sessions are a crutch: they make scaling and deployments harder and concentrate load when a busy user sticks to one machine.',
        '### Where load balancers sit',
        'There are usually several tiers. **DNS or anycast** spreads users across regions. A managed or hardware **edge load balancer** receives traffic in each region. **Internal load balancers** or a service mesh spread calls between services. Clients can also balance load themselves using a service registry (client-side load balancing, as in gRPC). The load balancer itself must be redundant, typically an active-passive pair or a managed cloud service, so it is not a single point of failure.'
      ],
      points: [
        'Load balancers spread traffic across identical instances and remove unhealthy ones with health checks.',
        'Layer 4 routes TCP/UDP connections quickly and blindly; layer 7 understands HTTP and can route by path, header or cookie.',
        'Use round robin for uniform requests, least connections for variable cost, and consistent hashing when affinity matters.',
        'Keep services stateless (sessions in Redis or tokens) so any instance can serve any request.',
        'Load balancing happens at several tiers (DNS or anycast, edge, internal), and each tier must itself be redundant.'
      ],
      examples: [
        null,
        { lang: 'yaml', name: 'L7 path routing (illustrative)', src: c`
listeners:
  - port: 443
    tls: { certificate: api-example-com }
    rules:
      - match: { path: /api/search/* }
        forward: search-service      # read-heavy pool, many instances
      - match: { path: /api/orders/* }
        forward: order-service
    default: web-frontend
` },
        { lang: 'py', name: 'Least outstanding requests', src: c`
def pick_backend(backends):
    healthy = [b for b in backends if b.healthy]
    return min(healthy, key=lambda b: b.in_flight)   # fewest active requests wins
` },
        { lang: 'redis', name: 'Shared session store', src: c`
SET session:9f2c1a '{"userId":42,"cart":["sku-1","sku-7"]}' EX 1800
GET session:9f2c1a        # any app server can read it
` },
        null
      ],
      tip: 'In interviews, a single "load balancer" box in front of each horizontally scaled service is usually enough. Mention L4 vs L7 only when it matters, for example L4 for millions of persistent WebSocket connections.',
      related: ['networking-essentials', 'consistent-hashing', 'api-gateway', 'realtime-updates']
    },
    {
      id: 'api-design',
      title: 'API Design',
      short: 'API design',
      level: 1,
      tags: ['rest', 'graphql', 'grpc', 'pagination', 'idempotency'],
      summary: 'Choose a protocol (REST, GraphQL or gRPC), model resources clearly, paginate large lists with cursors, make unsafe operations idempotent, and secure every endpoint.',
      details: [
        'An API is the contract between clients and your system. In interviews it is also the checklist for the high-level design, so it pays to get its shape right quickly without over-polishing.',
        '### REST',
        'REST models the system as **resources** identified by URLs (`/users/42/posts`) and manipulated with HTTP methods: GET reads, POST creates, PUT replaces, PATCH updates partially, DELETE removes. GET, PUT and DELETE should be idempotent; POST usually is not. Status codes carry meaning: 200 OK, 201 Created, 400 bad input, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 429 too many requests, 5xx server errors. REST is the default for public and product APIs because every tool understands it and responses can be cached by HTTP intermediaries.',
        '### GraphQL',
        'GraphQL exposes one endpoint and a typed schema. Clients send a query naming exactly the fields they need, which avoids over-fetching and lets one request gather data that would take several REST calls. It suits products with many client types and rapidly changing screens. The costs: HTTP caching is harder, expensive queries need depth and complexity limits, and naive resolvers cause N+1 database queries unless you batch them (for example with DataLoader).',
        '### gRPC',
        'gRPC uses Protocol Buffers over HTTP/2: compact binary messages, generated clients in many languages, and streaming in both directions. It is a strong choice for internal service-to-service communication where latency and strict contracts matter. Browser support needs a proxy (gRPC-Web), so it is rarely used for public APIs.',
        '### Pagination',
        '**Offset pagination** (`?offset=40&limit=20`) is simple but slow for deep pages, because the database must skip all the earlier rows, and it shows duplicates or gaps when rows are inserted between requests. **Cursor pagination** returns an opaque `nextCursor` that encodes the position, such as the last item\'s timestamp and ID. The next query uses `WHERE (created_at, id) < (cursor values)` on an index, so every page costs the same and results stay stable while new items arrive.',
        '### Idempotency, versioning and security',
        'Networks fail after a request is processed but before the response arrives, so clients retry. For operations that must not happen twice (payments, bookings, sending a message), accept an **idempotency key**, store it with the result, and return the stored result on a retry. Version public APIs (`/v1/...` or a header) so you can evolve them without breaking clients. Authenticate every call (session cookies, JWTs, or API keys for server-to-server), authorize on the server for each resource, and rate limit by client.'
      ],
      points: [
        'REST models resources with HTTP methods and status codes, and is the default for public and product APIs.',
        'GraphQL lets clients request exactly the fields they need; watch HTTP caching, query cost limits and N+1 resolvers.',
        'gRPC (Protobuf over HTTP/2) is efficient and strongly typed, and fits internal service-to-service calls.',
        'Prefer cursor pagination over offsets for large or frequently changing lists.',
        'Make unsafe operations idempotent with client-supplied keys, version public APIs, and authenticate, authorize and rate limit every endpoint.'
      ],
      examples: [
        { lang: 'http', name: 'REST resources', src: c`
GET    /v1/users/42/posts?limit=20        -> 200 { items[], nextCursor }
POST   /v1/posts      { "text": "hi" }    -> 201 Location: /v1/posts/981
PATCH  /v1/posts/981  { "text": "edit" }  -> 200
DELETE /v1/posts/981                      -> 204
POST   /v1/bookings   (seat taken)        -> 409 Conflict
` },
        { lang: 'text', name: 'GraphQL query', src: c`
query HomeScreen {
  me { name avatarUrl }
  feed(first: 10) { edges { node { id text author { name } likeCount } } }
  notifications(unreadOnly: true) { totalCount }
}
` },
        { lang: 'text', name: 'feed.proto', src: c`
service FeedService {
  rpc GetFeed (GetFeedRequest) returns (GetFeedResponse);
  rpc StreamUpdates (StreamRequest) returns (stream FeedItem);   // server streaming
}
message GetFeedRequest { int64 user_id = 1; string cursor = 2; int32 limit = 3; }
` },
        { lang: 'sql', name: 'Cursor (keyset) pagination', src: c`
-- cursor = (created_at, id) of the last item on the previous page
SELECT id, text, created_at
FROM posts
WHERE author_id = $1
  AND (created_at, id) < ($2, $3)
ORDER BY created_at DESC, id DESC
LIMIT 20;
-- index: (author_id, created_at DESC, id DESC)
` },
        { lang: 'py', name: 'Idempotency key handling', src: c`
def create_payment(req, idem_key):
    saved = idempotency_store.get(idem_key)
    if saved:
        return saved                      # retry: same response, no second charge
    result = charge_card(req)
    idempotency_store.put(idem_key, result, ttl_hours=24)
    return result
` }
      ],
      compare: {
        title: 'REST vs GraphQL vs gRPC',
        head: ['', 'REST', 'GraphQL', 'gRPC'],
        rows: [
          ['Best for', 'Public and product APIs', 'Varied clients, aggregated screens', 'Internal service calls'],
          ['Payload', 'JSON, fixed per endpoint', 'JSON, shaped by the query', 'Binary Protobuf'],
          ['Caching', 'Easy with HTTP caches and CDNs', 'Harder; usually app-level', 'App-level'],
          ['Streaming', 'Via SSE or WebSockets', 'Subscriptions', 'Native, bidirectional'],
          ['Main risk', 'Over- or under-fetching', 'Expensive queries, N+1', 'Browser support needs a proxy']
        ]
      },
      tip: 'In interviews, use REST unless there is a reason not to. Mentioning gRPC for internal calls and explaining why shows judgment without spending much time.',
      related: ['entities-and-api', 'networking-essentials', 'api-gateway', 'design-payment-system']
    },
    {
      id: 'data-modeling',
      title: 'Data Modeling',
      short: 'Data modeling',
      level: 1,
      tags: ['schema', 'sql', 'nosql', 'normalization', 'access patterns'],
      summary: 'Pick a database type that fits your data and queries, design the schema around the access patterns, and decide deliberately where to normalise and where to denormalise.',
      details: [
        'Data modeling is about two decisions: which kind of database to use, and how to lay out the data inside it so the queries your API needs are cheap. In interviews, the second decision often matters more than the brand of database.',
        '### Database families',
        '**Relational** databases (PostgreSQL, MySQL) store rows in tables with a fixed schema, enforce constraints and foreign keys, support joins, and offer ACID transactions. They are the right default for most product data. **Document** databases (MongoDB) store nested JSON-like documents, which suits data that is read and written as one aggregate. **Key-value** stores (Redis, DynamoDB used simply) look up a value by key with very low latency. **Wide-column** stores (Cassandra, ScyllaDB, Bigtable) partition rows by key and sort within a partition, and handle enormous write volumes for known query shapes. **Graph** databases (Neo4j) model relationships as first-class edges for multi-hop traversals. **Search engines**, **time-series** and **vector** databases cover specialised queries.',
        '### Start from the access patterns',
        'List the queries the API needs and how often each runs: "get a user\'s 20 most recent posts", "get all tickets for an event", "find events by keyword and date". Then make sure each common query hits a primary key or an index, and touches as few partitions or rows as possible. For NoSQL stores this is mandatory: you design the partition and sort keys around the queries, because you cannot add arbitrary joins later.',
        '### Normalisation vs denormalisation',
        '**Normalising** stores each fact once (the author\'s name lives only in `users`), which avoids update anomalies and keeps writes simple. **Denormalising** copies data where it is read (the author\'s name stored on each post, or a precomputed feed), which makes reads cheaper at the cost of extra writes and possible inconsistency. A good default is to normalise in the source-of-truth database and denormalise into caches, search indexes or read models that can be rebuilt.',
        '### Keys and relationships',
        'Choose primary keys that are unique and stable: database sequences, UUIDs (prefer time-ordered ones such as UUIDv7 for index locality), or Snowflake-style IDs that embed a timestamp and sort by creation time. Model one-to-many relationships with a foreign key on the "many" side, and many-to-many with a join table (`follows(follower_id, followee_id)`). In a sharded system, store related data that is queried together under the same partition key.'
      ],
      points: [
        'Default to a relational database for product data; choose another family when its strengths match a concrete need.',
        'Design the schema from the access patterns: every frequent query should hit a key or an index.',
        'Normalise the source of truth; denormalise into caches, indexes and read models for fast reads.',
        'Use stable, unique keys; time-ordered IDs (UUIDv7, Snowflake) sort by creation and index well.',
        'Model one-to-many with foreign keys and many-to-many with join tables, and co-locate data that is read together.'
      ],
      examples: [
        { lang: 'text', name: 'Matching data to stores', src: c`
Users, orders, payments   -> PostgreSQL (constraints, transactions)
Session tokens, counters  -> Redis (key-value, in-memory)
Chat messages by channel  -> Cassandra (partition = channel, sort = time)
Product search            -> Elasticsearch (inverted index)
Images and videos         -> S3 (object storage), metadata in Postgres
` },
        { lang: 'text', name: 'Access patterns first', src: c`
Q1  Get a user's profile                 by user_id            (very frequent)
Q2  Get a user's 20 latest posts          by author_id, time    (very frequent)
Q3  Get followers of a user               by followee_id        (frequent)
Q4  Full-text search over posts           by keyword            (frequent) -> search index
` },
        { lang: 'sql', name: 'Normalised source, denormalised read', src: c`
-- Source of truth (normalised)
CREATE TABLE users (id BIGINT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE posts (id BIGINT PRIMARY KEY, author_id BIGINT REFERENCES users(id),
                    text TEXT, created_at TIMESTAMPTZ NOT NULL);

-- Read model (denormalised, rebuildable): author name copied onto each feed row
CREATE TABLE feed_items (user_id BIGINT, post_id BIGINT, author_name TEXT,
                         text TEXT, created_at TIMESTAMPTZ,
                         PRIMARY KEY (user_id, created_at, post_id));
` },
        { lang: 'text', name: 'Snowflake-style ID (64 bits)', src: c`
| 41 bits: ms since epoch | 10 bits: machine id | 12 bits: sequence |
→ unique without coordination, roughly sortable by creation time
` },
        { lang: 'sql', name: 'Many-to-many', src: c`
CREATE TABLE follows (
  follower_id BIGINT NOT NULL,
  followee_id BIGINT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id)
);
CREATE INDEX follows_by_followee ON follows (followee_id, follower_id);   -- "who follows X?"
` }
      ],
      tip: 'When you draw a database in the high-level design, write two or three key columns and the primary key beside it. It takes seconds and makes the interviewer confident your queries will work.',
      warn: 'Choosing a NoSQL database "for scale" without access patterns that need it is a red flag. A well-indexed relational database handles far more than most interview systems require.',
      related: ['database-indexing', 'sharding', 'postgresql', 'cassandra']
    },
    {
      id: 'database-indexing',
      title: 'Database Indexing',
      short: 'Database indexing',
      level: 2,
      tags: ['b-tree', 'lsm tree', 'composite index', 'inverted index', 'geospatial'],
      summary: 'An index is an extra data structure that lets the database find rows without scanning the whole table. B-trees are the default, LSM trees favour writes, and specialised indexes handle full-text and geospatial queries.',
      details: [
        'Without an index, a query like "find the user with this email" must scan every row: fine for a thousand rows, impossible for a billion. An index keeps a sorted or hashed copy of one or more columns with pointers back to the rows, turning a full scan into a lookup that touches a handful of pages.',
        '### B-trees',
        'The **B-tree** (in practice a B+tree) is the default index in PostgreSQL, MySQL and most relational databases. It is a wide, shallow, balanced tree of disk pages kept in sorted order, so a lookup among billions of keys needs only three or four page reads. Because the keys are sorted, B-trees serve equality lookups, range queries (`created_at > ...`), prefix matches and `ORDER BY` without a separate sort.',
        '### Composite and covering indexes',
        'A **composite index** on `(user_id, created_at)` sorts first by user, then by time within each user. It serves "posts by user 42, newest first" perfectly, but it cannot help a query on `created_at` alone, because of the **leftmost-prefix rule**. Order columns with equality filters first and range or sort columns last. A **covering index** includes every column the query reads, so the database can answer from the index without visiting the table at all.',
        '### LSM trees',
        '**Log-structured merge trees**, used by Cassandra, ScyllaDB, RocksDB and many others, optimise for writes. Writes go to an in-memory table and an append-only log; when the memtable fills, it is flushed to disk as an immutable sorted file (an SSTable). Background **compaction** merges files and discards overwritten or deleted values. Writes become sequential and very fast. Reads may have to check several files, which bloom filters and compaction keep manageable.',
        '### Specialised indexes',
        '**Hash indexes** serve exact-match lookups only. **Inverted indexes** map each word to the documents that contain it, which is how full-text search works in Elasticsearch and in PostgreSQL\'s GIN indexes. **Geospatial indexes** (R-trees, geohashes, quadtrees, and PostGIS GiST indexes) answer "what is near this point?". **Vector indexes** (HNSW, IVF) find approximate nearest neighbours for embeddings.',
        '### The cost',
        'Every index must be updated on every insert, update and delete, and it takes storage and memory. Add indexes for the queries you actually run, check them with `EXPLAIN`, and drop the ones nothing uses.'
      ],
      points: [
        'Indexes trade extra storage and slower writes for fast reads that avoid full table scans.',
        'B-trees keep keys sorted and serve equality, range and ORDER BY queries in a few page reads.',
        'Composite indexes follow the leftmost-prefix rule; covering indexes answer queries without touching the table.',
        'LSM trees (Cassandra, RocksDB) make writes sequential and fast, with compaction and bloom filters to keep reads in check.',
        'Use inverted indexes for full-text search, geospatial indexes for proximity, and vector indexes for similarity.'
      ],
      examples: [
        { lang: 'sql', name: 'Before and after', src: c`
EXPLAIN SELECT * FROM users WHERE email = 'ana@example.com';
-- Seq Scan on users  (rows scanned: 50,000,000)

CREATE UNIQUE INDEX users_email ON users (email);
-- Index Scan using users_email on users  (rows scanned: 1)
` },
        { lang: 'sql', name: 'Range + sort from one index', src: c`
CREATE INDEX orders_created ON orders (created_at);
SELECT id, total FROM orders
WHERE created_at >= now() - INTERVAL '1 day'
ORDER BY created_at DESC
LIMIT 50;           -- walks the B-tree backwards, no sort step
` },
        { lang: 'sql', name: 'Composite and covering', src: c`
CREATE INDEX posts_author_time ON posts (author_id, created_at DESC) INCLUDE (title);

-- Served entirely from the index (index-only scan):
SELECT title, created_at FROM posts WHERE author_id = 42 ORDER BY created_at DESC LIMIT 20;

-- Cannot use it (no author_id filter, leftmost column missing):
SELECT * FROM posts WHERE created_at > now() - INTERVAL '1 hour';
` },
        { lang: 'text', name: 'LSM write path', src: c`
write -> commit log (append) + memtable (memory, sorted)
memtable full -> flush to SSTable-1 (immutable, sorted)
...           -> SSTable-2, SSTable-3
compaction   -> merge SSTables, drop overwritten/deleted keys
read         -> memtable, then SSTables newest-first (bloom filters skip most)
` },
        { lang: 'sql', name: 'Full-text and geo in Postgres', src: c`
CREATE INDEX posts_fts ON posts USING GIN (to_tsvector('english', body));
SELECT id FROM posts WHERE to_tsvector('english', body) @@ to_tsquery('redis & cache');

CREATE INDEX places_geo ON places USING GIST (location);       -- PostGIS geography
SELECT id FROM places WHERE ST_DWithin(location, ST_MakePoint(-122.42, 37.77)::geography, 2000);
` }
      ],
      tip: 'When you put a database in your design, name the index each hot query uses. "Tickets are queried by event, so there is an index on (event_id, status)" is a small sentence that shows real understanding.',
      warn: 'Indexing every column "just in case" slows down writes and wastes memory. Low-selectivity columns, such as a boolean flag, rarely benefit from a B-tree index on their own.',
      related: ['data-modeling', 'postgresql', 'cassandra', 'proximity-search']
    },
    {
      id: 'caching',
      title: 'Caching',
      short: 'Caching',
      level: 2,
      tags: ['cache-aside', 'write-through', 'eviction', 'invalidation', 'stampede'],
      summary: 'Keep copies of frequently read data in a faster layer (memory, a CDN, the client) to cut latency and database load. The hard parts are deciding what to cache, keeping it fresh, and surviving misses at scale.',
      details: [
        'A cache stores the result of an expensive operation (a database query, a rendered page, a computed feed) in a faster medium so the next read is cheap. Reading from Redis takes well under a millisecond, while a database query may take several milliseconds and consume shared capacity. A cache with a high hit rate can absorb most of the read traffic of a read-heavy system.',
        '### Where to cache',
        'Caches exist at every layer. The **client** (browser cache, mobile storage) avoids the network entirely. A **CDN** caches static assets and cacheable API responses at edges near users. An **in-process cache** in each application server is the fastest, but each instance holds its own copy, so it is hard to invalidate consistently. A **distributed cache** such as Redis or Memcached is shared by all instances and is the usual choice in designs. Databases also have their own buffer caches.',
        '### Read and write strategies',
        '**Cache-aside** (lazy loading) is the most common: the application reads the cache, and on a miss reads the database and fills the cache. **Read-through** moves that logic into a caching layer. **Write-through** writes to the cache and the database together, keeping the cache warm and fresh for recently written data at the cost of slower writes. **Write-behind** (write-back) writes to the cache and flushes to the database asynchronously: fast, but you can lose data if the cache fails before the flush.',
        '### Freshness and invalidation',
        'Cached data goes stale when the source changes. The simplest tool is a **TTL**, which bounds staleness. When users must see their own changes immediately, **delete the cache entry** on write (deleting is safer than updating, which can race). For data that changes rarely but must stay consistent, you can publish change events (for example via CDC) to invalidate caches everywhere. Decide per data type how much staleness is acceptable; that is a requirements question, not just a technical one.',
        '### Eviction',
        'Caches are smaller than the data behind them, so something must be evicted. **LRU** (least recently used) is the common default. **LFU** (least frequently used) keeps popular items better under scan-heavy workloads. TTLs remove entries regardless of space.',
        '### Failure modes at scale',
        '**Cache stampede (thundering herd)**: a popular key expires and thousands of requests hit the database at once. Fix it with request coalescing (one request recomputes while others wait), a short lock, or refreshing early before expiry. **Hot keys**: one key gets so much traffic that a single cache node saturates; replicate the key across nodes or add a small in-process cache in front. **Cold start**: after a restart or failover the cache is empty and the database takes the full load; warm critical keys first and shed load if needed.'
      ],
      points: [
        'Cache at the right layer: client, CDN, in-process, or a shared distributed cache such as Redis.',
        'Cache-aside is the default pattern; write-through keeps caches fresh; write-behind is fast but risks data loss.',
        'Bound staleness with TTLs and delete entries on writes when users must see their own changes.',
        'Choose an eviction policy (LRU by default, LFU for skewed popularity) and size the cache for the working set.',
        'Plan for stampedes, hot keys and cold starts with request coalescing, key replication and warm-up.'
      ],
      examples: [
        null,
        { lang: 'py', name: 'Cache-aside', src: c`
def get_product(product_id):
    key = f"product:{product_id}"
    cached = redis.get(key)
    if cached:
        return deserialize(cached)                    # hit: ~0.5 ms
    product = db.query("SELECT ... WHERE id = %s", product_id)   # miss: ~5 ms
    redis.set(key, serialize(product), ex=300)        # 5-minute TTL bounds staleness
    return product
` },
        { lang: 'py', name: 'Invalidate on write', src: c`
def update_product(product_id, changes):
    db.execute("UPDATE products SET ... WHERE id = %s", product_id)
    redis.delete(f"product:{product_id}")   # delete, don't update: avoids racing writers
` },
        { lang: 'redis', name: 'Eviction policy', src: c`
CONFIG SET maxmemory 24gb
CONFIG SET maxmemory-policy allkeys-lru    # or allkeys-lfu for skewed popularity
` },
        { lang: 'py', name: 'Stampede protection (lock)', src: c`
def get_with_lock(key, load, ttl=300):
    value = redis.get(key)
    if value is not None:
        return value
    if redis.set(f"lock:{key}", "1", nx=True, ex=10):   # only one caller rebuilds
        value = load()
        redis.set(key, value, ex=ttl)
        redis.delete(f"lock:{key}")
        return value
    sleep(0.05)                                          # others wait briefly, then retry
    return get_with_lock(key, load, ttl)
` }
      ],
      tip: 'Before adding a cache in an interview, say what you would cache, the expected hit rate, how stale the data may be, and how it gets invalidated. Those four answers are what interviewers listen for.',
      warn: 'A cache is not a source of truth unless you deliberately make it durable. Design so the system still works, more slowly, if the cache is empty.',
      related: ['redis', 'scaling-reads', 'cdn', 'design-distributed-cache']
    },
    {
      id: 'replication',
      title: 'Replication',
      short: 'Replication',
      level: 2,
      tags: ['leader-follower', 'read replicas', 'failover', 'replication lag', 'quorum'],
      summary: 'Keep copies of the same data on several machines for durability, availability and read scaling. Leader-follower replication is the common default; the main trade-offs involve lag, failover and conflicting writes.',
      details: [
        'Replication copies data to multiple nodes so the system survives the loss of a machine, serves reads from more places, and can keep data close to users in several regions. Every replicated system must decide who accepts writes and how changes reach the copies.',
        '### Leader-follower (primary-replica)',
        'One node, the **leader**, accepts all writes and streams its change log to **followers**, which apply the changes in the same order. Reads can go to followers to scale read throughput. This is how PostgreSQL and MySQL replicas, MongoDB replica sets and most managed relational databases work. It is simple to reason about because there is a single order of writes.',
        '### Synchronous vs asynchronous',
        'With **synchronous** replication the leader waits for a follower to confirm before acknowledging a write: no data loss if the leader dies, but higher write latency, and writes stall if the follower is down. With **asynchronous** replication the leader acknowledges immediately: fast, but recent writes can be lost on failover. Many systems use a middle ground, such as waiting for one synchronous follower (semi-synchronous) or a majority quorum.',
        '### Replication lag',
        'Asynchronous followers trail the leader by milliseconds to seconds, longer under load. A user who updates their profile and then reads from a lagging replica sees the old value. Common fixes: route a user\'s reads to the leader for a short time after they write (**read-your-writes**), pin a user to one replica so time never goes backwards for them (**monotonic reads**), or read from the leader for data that must be current.',
        '### Failover',
        'When the leader fails, a follower must be promoted. Doing this automatically requires detecting the failure (timeouts, which can be wrong), choosing the most up-to-date follower, and making sure the old leader stops accepting writes. If two nodes both believe they are the leader (**split brain**), they can accept conflicting writes. Consensus systems such as Raft, ZooKeeper or etcd, or fencing tokens, prevent this.',
        '### Multi-leader and leaderless',
        '**Multi-leader** replication accepts writes in several places (for example one leader per region), which lowers write latency for global users but means concurrent writes to the same record can conflict and must be resolved (last-writer-wins, merging, or CRDTs). **Leaderless** replication, as in Dynamo-style stores such as Cassandra, lets clients write to several replicas directly and uses quorums: with N replicas, writing to W and reading from R where R + W > N means every read overlaps at least one replica that has the latest acknowledged write.'
      ],
      points: [
        'Replication provides durability, availability, read scaling and geographic locality.',
        'Leader-follower gives a single write order; followers serve reads.',
        'Synchronous replication avoids data loss but adds latency; asynchronous is fast but can lose recent writes on failover.',
        'Handle replication lag with read-your-writes routing, monotonic reads, or leader reads for critical data.',
        'Failover needs reliable leader election to avoid split brain; multi-leader and leaderless designs trade conflicts for availability.'
      ],
      examples: [
        { lang: 'text', name: 'Typical topology', src: c`
                 writes
  app ───────────────▶ primary (us-east-1a)
   │                     │  WAL stream
   │ reads               ├──▶ replica (us-east-1b)   sync / quorum
   └──────────────▶      └──▶ replica (us-east-1c)   async, read traffic
` },
        null,
        null,
        { lang: 'py', name: 'Read-your-writes routing', src: c`
def db_for_read(user_id):
    last_write = redis.get(f"lastwrite:{user_id}")
    if last_write and now() - float(last_write) < 5:   # wrote in the last 5 s
        return primary
    return random.choice(replicas)

def on_write(user_id):
    redis.set(f"lastwrite:{user_id}", now(), ex=5)
` },
        { lang: 'calc', name: 'Quorum arithmetic', src: c`
N = 3 replicas
W = 2, R = 2  →  R + W = 4 > 3  → every read sees the latest acknowledged write
W = 1, R = 1  →  R + W = 2 ≤ 3  → fast, but reads may be stale (eventual)
` }
      ],
      tip: 'Whenever you add read replicas in a design, mention replication lag and say how you handle it for the flows where it matters, such as a user viewing their own just-created post.',
      related: ['sharding', 'cap-theorem', 'postgresql', 'cassandra']
    },
    {
      id: 'sharding',
      title: 'Sharding',
      short: 'Sharding',
      level: 3,
      tags: ['partitioning', 'shard key', 'hot spots', 'resharding'],
      summary: 'Split a dataset across multiple machines by a shard key so that storage and write throughput scale beyond one node. The shard key decides everything: even load, which queries stay on one shard, and how painful growth will be.',
      details: [
        'Replication copies the same data to more machines. **Sharding** (horizontal partitioning) splits the data so each machine holds a subset. You shard when one node can no longer hold the data or absorb the write rate. It is a significant step in complexity, so first try vertical scaling, read replicas, caching and archiving cold data.',
        '### Choosing a shard key',
        'A good shard key has **high cardinality** (many distinct values), spreads **load evenly** (not just data), and matches the **main access pattern** so common queries hit a single shard. For a chat app, `channel_id` keeps a channel\'s messages together. For a multi-tenant SaaS, `tenant_id` keeps each customer\'s data on one shard. For user data, `user_id` is common. A key such as `country` or `created_date` usually concentrates load on a few shards.',
        '### Partitioning strategies',
        '**Range partitioning** assigns contiguous key ranges to shards (A to F, G to M, ...). Range scans are efficient, but sequential keys such as timestamps send all new writes to the last shard. **Hash partitioning** hashes the key and assigns hash ranges to shards, spreading load evenly but making range queries scatter across all shards. **Directory-based** sharding keeps a lookup table from key to shard, which is flexible (you can move one big tenant on its own) but adds a lookup service that must be fast and highly available. **Consistent hashing** is the usual way to implement hash partitioning so that adding a node moves only a small fraction of keys.',
        '### What gets harder',
        '**Cross-shard queries**: anything not filtered by the shard key must scatter to every shard and gather the results, which is slow. **Secondary indexes**: either local to each shard (queries scatter) or global (an extra structure that must be updated on writes, often asynchronously). **Transactions** across shards need two-phase commit or a saga, so try to keep each transaction within one shard. **Joins** across shards are usually done in the application or avoided by denormalising.',
        '### Hot spots',
        'Even a well-chosen key can produce a hot shard: a celebrity user, a viral post, a huge tenant. Mitigations include adding a random suffix to hot keys to spread their writes (and reading from all the suffixes), caching hot reads, giving large tenants dedicated shards, and splitting a shard when it grows too hot.',
        '### Resharding',
        'Data grows, so plan for moving it. Creating many more logical partitions than physical nodes up front (for example 1,024 virtual shards on 8 machines) lets you rebalance by moving whole partitions instead of rehashing every key. Managed distributed databases such as DynamoDB, Spanner, CockroachDB, Vitess and Citus automate much of this.'
      ],
      points: [
        'Shard when one node cannot hold the data or absorb the writes; exhaust simpler options first.',
        'Pick a high-cardinality shard key that spreads load evenly and keeps the main queries on one shard.',
        'Range partitioning helps range scans but risks hot tails; hash partitioning spreads load but scatters range queries.',
        'Cross-shard queries, secondary indexes, joins and transactions all get harder; design to avoid them on hot paths.',
        'Handle hot keys explicitly, and pre-split into many logical partitions so rebalancing moves partitions, not keys.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Shard key choices', src: c`
Chat messages      channel_id   good: queries are per channel
Multi-tenant SaaS  tenant_id    good: isolates customers; watch giant tenants
Orders             order_id     poor for "orders by customer" (scatter)
Events             created_at   bad: every new write hits the newest shard
` },
        { lang: 'py', name: 'Hash partitioning with logical shards', src: c`
LOGICAL_SHARDS = 1024
shard_map = load_map()          # logical shard -> physical node, e.g. {0: "db-1", ...}

def node_for(key):
    logical = murmur3(key) % LOGICAL_SHARDS
    return shard_map[logical]   # rebalancing = reassigning logical shards
` },
        { lang: 'text', name: 'Scatter-gather', src: c`
SELECT ... WHERE user_id = 42          -> 1 shard
SELECT ... WHERE email = 'a@b.com'     -> all 64 shards (or a global index)
SELECT ... ORDER BY created_at LIMIT 20 -> top 20 from each shard, merge
` },
        { lang: 'py', name: 'Salting a hot key', src: c`
def write_like(post_id):
    suffix = random.randint(0, 9)                 # spread over 10 sub-keys
    counter.incr(f"likes:{post_id}:{suffix}")

def read_likes(post_id):
    return sum(counter.get(f"likes:{post_id}:{i}") or 0 for i in range(10))
` }
      ],
      tip: 'Always say what the shard key is and why. Then name one query that does not fit the key and how you serve it (a global secondary index, a search index, or a denormalised table).',
      warn: 'Sharding by a timestamp or an auto-increment ID sends every new write to the same shard, which is the classic hot-partition mistake.',
      related: ['consistent-hashing', 'replication', 'scaling-writes', 'data-modeling']
    },
    {
      id: 'consistent-hashing',
      title: 'Consistent Hashing',
      short: 'Consistent hashing',
      level: 3,
      tags: ['hash ring', 'virtual nodes', 'partitioning', 'rebalancing'],
      summary: 'A way to map keys to nodes so that adding or removing a node moves only about 1/N of the keys, instead of nearly all of them as with `hash(key) % N`. It underpins distributed caches and Dynamo-style databases.',
      details: [
        'The naive way to spread keys across N servers is `hash(key) % N`. It distributes evenly, but when N changes almost every key maps to a different server. For a cache cluster that means a near-total miss storm whenever you add capacity or a node dies. For a database it means moving almost all the data.',
        '### The ring',
        'Consistent hashing places both nodes and keys on the same circular hash space (for example 0 to 2^32 - 1). Each node is hashed to a position on the ring. A key belongs to the first node found by walking clockwise from the key\'s position. When a node is added, it takes over only the keys between its position and the previous node. When a node leaves, only its keys move to the next node. On average only K/N keys move, where K is the number of keys.',
        '### Virtual nodes',
        'With one position per node, the arcs between nodes are uneven, so some nodes get much more data than others, and a departing node dumps its entire load on one neighbour. **Virtual nodes** fix this: each physical node is placed at many positions (for example 100 to 256). Load evens out statistically, a failed node\'s keys spread across many survivors, and a more powerful machine can take more virtual nodes to receive a larger share.',
        '### Replication on the ring',
        'Dynamo-style systems store each key on the first R distinct physical nodes clockwise from the key, skipping additional virtual nodes of a machine that already holds a copy. This gives a natural replica placement that adapts automatically as nodes join and leave.',
        '### Where it is used, and alternatives',
        'Amazon\'s Dynamo paper popularised it, and Cassandra, ScyllaDB, Riak and many cache client libraries use variants. Load balancers use it for session or cache affinity. Alternatives include **rendezvous (highest random weight) hashing**, where each key picks the node with the highest `hash(key, node)` score, and **jump consistent hash**, a compact algorithm for numbered buckets. Many modern systems instead pre-split data into a fixed number of logical partitions and keep an explicit partition-to-node map, which gives similar benefits with more control.'
      ],
      points: [
        'Modulo hashing remaps almost every key when the node count changes; consistent hashing moves about 1/N.',
        'Nodes and keys share a hash ring; a key belongs to the next node clockwise.',
        'Virtual nodes even out load, spread a failed node\'s keys across many survivors, and allow weighting by capacity.',
        'Replicas go on the next distinct physical nodes clockwise, as in Dynamo and Cassandra.',
        'Rendezvous hashing, jump hash and fixed logical partitions with a map are common alternatives.'
      ],
      examples: [
        { lang: 'calc', name: 'Modulo vs ring', src: c`
1,000,000 keys, 4 → 5 nodes
hash % N:          ~80% of keys move (800,000)
consistent hash:   ~20% of keys move (≈ 1/5 = 200,000)
` },
        { lang: 'py', name: 'Hash ring lookup', src: c`
import bisect

class Ring:
    def __init__(self, nodes, vnodes=128):
        self.points = sorted((h(f"{n}#{i}"), n) for n in nodes for i in range(vnodes))
        self.hashes = [p for p, _ in self.points]

    def node_for(self, key):
        i = bisect.bisect(self.hashes, h(key)) % len(self.points)   # first point clockwise
        return self.points[i][1]
` },
        null,
        { lang: 'py', name: 'Replica placement', src: c`
def replicas_for(ring, key, r=3):
    start = bisect.bisect(ring.hashes, h(key))
    owners = []
    for i in range(len(ring.points)):
        node = ring.points[(start + i) % len(ring.points)][1]
        if node not in owners:          # skip extra vnodes of the same machine
            owners.append(node)
        if len(owners) == r:
            return owners
` },
        { lang: 'py', name: 'Rendezvous hashing', src: c`
def node_for(key, nodes):
    return max(nodes, key=lambda n: h(f"{key}:{n}"))   # highest score wins
` }
      ],
      tip: 'In an interview, "we partition with consistent hashing and virtual nodes so adding a cache node only remaps about 1/N of keys" is usually enough. Draw the ring only if the interviewer asks for detail.',
      real: 'Amazon\'s 2007 Dynamo paper describes consistent hashing with virtual nodes and preference lists, and Cassandra assigns token ranges to nodes on a ring in the same spirit.',
      related: ['sharding', 'design-distributed-cache', 'cassandra', 'load-balancing']
    },
    {
      id: 'cap-theorem',
      title: 'CAP Theorem and Consistency Models',
      short: 'CAP and consistency',
      level: 2,
      tags: ['cap', 'pacelc', 'consistency', 'availability', 'eventual consistency'],
      summary: 'When a network partition splits a distributed system, it must choose between staying consistent (refusing some requests) and staying available (serving possibly stale data). Decide per feature which one the product needs.',
      details: [
        'The CAP theorem says a distributed data store cannot guarantee all three of **Consistency** (every read sees the latest write, also called linearizability), **Availability** (every request to a working node gets a response) and **Partition tolerance** (the system keeps working when messages between nodes are lost). Partitions do happen in real networks, so the practical choice is: **during a partition, do you prefer consistency or availability?**',
        '### Choosing per feature',
        'This is a product question. A ticketing or payment system must never sell the same seat twice or let a balance go negative, so it chooses **consistency** and returns an error or waits rather than risk a conflicting write. A social feed, a product catalogue or a like counter can show slightly stale data without harm, so it chooses **availability**. Many systems mix both: strong consistency for the booking table, eventual consistency for the search index and view counts. In an interview, state the choice per feature in your non-functional requirements.',
        '### PACELC',
        'CAP only describes behaviour during a partition. **PACELC** adds the everyday trade-off: if there is a Partition, choose A or C; **E**lse, choose between **L**atency and **C**onsistency. Even with a healthy network, waiting for replicas to agree costs latency. DynamoDB and Cassandra default to low latency with eventual consistency but offer stronger reads at a cost; Spanner pays latency for strong consistency everywhere.',
        '### The consistency spectrum',
        'Between "always the latest" and "eventually the same" sit several useful models. **Linearizable (strong)**: the system behaves as if there were one copy. **Sequential**: all nodes see operations in the same order, though not necessarily in real time. **Causal**: operations that depend on each other are seen in order (a reply never appears before the post it answers). **Read-your-writes**: a user always sees their own updates. **Monotonic reads**: a user never sees time go backwards. **Eventual**: if writes stop, all replicas converge. Weaker models are cheaper, faster and more available.',
        '### How systems implement the choice',
        'Consistent systems use a single leader per piece of data, consensus protocols (Raft, Paxos), or quorums with R + W > N. Available systems accept writes on any replica and reconcile later, using last-writer-wins timestamps, version vectors, or CRDTs that merge concurrent updates deterministically.'
      ],
      points: [
        'Partitions are unavoidable, so the real CAP choice is consistency or availability while one is happening.',
        'Choose per feature: consistency for money, inventory and bookings; availability for feeds, catalogues and counters.',
        'PACELC adds that, even without partitions, stronger consistency costs latency.',
        'Know the spectrum: linearizable, sequential, causal, read-your-writes, monotonic reads, eventual.',
        'Consistency comes from leaders, consensus or quorums; availability from multi-writer replicas with conflict resolution.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Per-feature choices (Ticketmaster)', src: c`
Seat booking        Consistency  (never double-sell; reject if unsure)
Event details page  Availability (stale description for seconds is fine)
Search results      Availability (index updated asynchronously)
` },
        { lang: 'text', name: 'DynamoDB read options', src: c`
GetItem (default)            eventually consistent, lower cost and latency
GetItem ConsistentRead=true  strongly consistent read from the leader replica, 2x read cost
` },
        { lang: 'text', name: 'Causal anomaly', src: c`
Alice posts:  "Lost my keys!"            (write A)
Alice posts:  "Found them!"              (write B, causally after A)
Bob reads a lagging replica: sees B but not A  ← violates causal consistency
` },
        null
      ],
      tip: 'Avoid saying "we\'ll make it CP" for the whole system. Interviewers prefer "bookings need strong consistency, so they go through a single Postgres primary; everything else can be eventually consistent and served from replicas and caches."',
      related: ['replication', 'requirements', 'dealing-with-contention', 'dynamodb']
    },
    {
      id: 'message-queues',
      title: 'Queues and Asynchronous Processing',
      short: 'Queues and async',
      level: 2,
      tags: ['message queue', 'async', 'at-least-once', 'idempotency', 'dlq', 'backpressure'],
      summary: 'Put work on a durable queue and let workers process it independently of the request. Queues decouple services, absorb bursts and enable retries, at the cost of eventual consistency and the need for idempotent consumers.',
      details: [
        'Not every operation has to finish before the user gets a response. Transcoding a video, sending email, generating a report or updating a search index can happen later. A **message queue** lets the request handler record the work durably and return quickly, while a pool of **workers** consumes and processes it at their own pace.',
        '### What queues give you',
        '**Decoupling**: producers and consumers can be deployed, scaled and fail independently. **Load levelling**: a spike of 10x traffic becomes a longer queue rather than an overloaded database. **Retries**: a failed job is redelivered instead of lost. **Fan-out**: one event can feed several independent consumers (search indexing, analytics, notifications).',
        '### Queues vs logs',
        'Classic **message queues** (Amazon SQS, RabbitMQ) deliver each message to one consumer and delete it after acknowledgement. They are good for distributing independent tasks. **Logs** (Kafka, Kinesis, Redis Streams) append messages to a durable, ordered, partitioned log. Consumers track their own offsets, so many consumer groups can read the same stream independently, and messages can be replayed. Logs suit event streams, ordering per key, and multiple subscribers.',
        '### Delivery guarantees',
        '**At-most-once** may lose messages. **At-least-once** never loses them but may deliver duplicates, for example when a worker finishes a job and crashes before acknowledging it. Exactly-once delivery end to end is generally not achievable across arbitrary systems; you get the same effect with at-least-once delivery plus **idempotent processing**: dedupe on a message ID, use conditional writes, or make the operation naturally idempotent (set a value rather than increment it).',
        '### Visibility timeouts, retries and dead letters',
        'With SQS-style queues, a received message becomes invisible for a **visibility timeout**. If the worker does not delete it in time, it reappears for another worker. Retry with exponential backoff, and after N failures move the message to a **dead-letter queue** for inspection rather than letting a poison message block the queue or retry forever.',
        '### Ordering and backpressure',
        'Global ordering limits throughput, so systems order per key: Kafka keeps order within a partition, SQS FIFO keeps order within a message group. Choose a key such as `order_id` so that events for one entity stay in order. Watch **queue depth** and consumer lag: if producers outpace consumers indefinitely, scale out the consumers, shed load, or apply backpressure to producers.'
      ],
      points: [
        'Queues let requests return fast while workers do slow work asynchronously.',
        'They decouple services, absorb bursts, enable retries, and fan out events to many consumers.',
        'Task queues (SQS, RabbitMQ) delete messages after processing; logs (Kafka) retain them for replay and multiple consumer groups.',
        'Assume at-least-once delivery and make consumers idempotent.',
        'Handle failures with visibility timeouts, exponential backoff and a dead-letter queue.',
        'Order per key (partition or message group), and monitor queue depth and consumer lag.'
      ],
      examples: [
        { lang: 'py', name: 'Return fast, process later', src: c`
@app.post("/videos")
def upload_complete(video_id):
    db.execute("UPDATE videos SET status = 'processing' WHERE id = %s", video_id)
    queue.send({"type": "transcode", "videoId": video_id})
    return 202, {"status": "processing"}      # user isn't waiting on transcoding
` },
        { lang: 'text', name: 'Fan-out to independent consumers', src: c`
OrderPlaced ──▶ [topic: orders]
                  ├─▶ consumer group: payments
                  ├─▶ consumer group: email
                  └─▶ consumer group: analytics
` },
        null,
        { lang: 'py', name: 'Idempotent consumer', src: c`
def handle(msg):
    # INSERT succeeds only the first time this message id is seen
    inserted = db.execute(
        "INSERT INTO processed (message_id) VALUES (%s) ON CONFLICT DO NOTHING", msg.id)
    if not inserted.rowcount:
        return ack(msg)              # duplicate delivery: skip
    apply_side_effects(msg)
    ack(msg)
` },
        { lang: 'json', name: 'SQS redrive policy', src: c`
{
  "VisibilityTimeout": 120,
  "RedrivePolicy": {
    "deadLetterTargetArn": "arn:aws:sqs:us-east-1:123456789012:jobs-dlq",
    "maxReceiveCount": 5
  }
}
` },
        { lang: 'text', name: 'Ordering per key', src: c`
partition = hash(order_id) % 32
OrderCreated(o1) → OrderPaid(o1) → OrderShipped(o1)   all in partition 7, in order
` }
      ],
      tip: 'When you add a queue, say three things: what the message is, what happens on a duplicate, and what happens when processing keeps failing. That covers what interviewers usually probe.',
      warn: 'Putting work on a queue does not make it disappear. If consumers cannot keep up on average, the queue grows without bound. Size consumers for the average rate and use the queue only to absorb peaks.',
      related: ['kafka', 'long-running-tasks', 'multi-step-processes', 'scaling-writes']
    },
    {
      id: 'numbers-to-know',
      title: 'Numbers to Know',
      short: 'Numbers to know',
      level: 2,
      tags: ['latency', 'throughput', 'capacity', 'hardware'],
      summary: 'Rough latency and capacity figures for modern hardware and common components. They let you judge quickly whether one machine is enough, whether a cache helps, and where the time in a request goes.',
      details: [
        'You do not need precise benchmarks in an interview, but you do need the right order of magnitude. Many designs go wrong in one of two ways: sharding a dataset that fits comfortably on one machine, or expecting a single node to absorb millions of writes per second. A handful of anchor numbers prevents both.',
        '### Latency, from fast to slow',
        'Memory access is about 100 nanoseconds. A random read from an NVMe SSD takes tens to around a hundred microseconds. A network round trip inside one data centre is roughly half a millisecond. A spinning-disk seek is about 10 ms. A round trip across a continent is tens of milliseconds, and between continents 100 ms or more. The gaps are large: memory is about a thousand times faster than SSD for random access, and a cross-region call costs about as much as a hundred in-region calls.',
        '### Modern machines are big',
        'Commodity cloud servers come with dozens to hundreds of CPU cores and hundreds of gigabytes to several terabytes of RAM, and local NVMe drives hold many terabytes. A single well-tuned PostgreSQL server can hold several terabytes and serve thousands to tens of thousands of transactions per second. Many "big" interview datasets fit on one machine, or a few, once you do the arithmetic.',
        '### Component throughput (rough, per node)',
        'Treat these as order-of-magnitude anchors that depend heavily on payload size, hardware and configuration. **Redis**: around 100,000 or more simple operations per second, sub-millisecond latency, memory up to hundreds of GB. **PostgreSQL / MySQL**: thousands to tens of thousands of simple writes per second, more for indexed reads; single-digit-millisecond queries when the data is in memory. **Kafka broker**: hundreds of MB per second, hundreds of thousands to millions of small messages per second across partitions. **Application server**: hundreds to thousands of requests per second per instance for typical API work, and hundreds of thousands of mostly idle WebSocket connections with tuning.',
        '### Using them',
        'Compare your estimate with the anchor. If peak writes are 2,000 per second, one relational primary is fine. If they are 500,000 per second, you need a partitioned store, batching or a log. If the hot data is 50 GB, a single cache node holds it. If a request makes five sequential cross-region calls, it cannot meet a 200 ms target. Always say the number is approximate.'
      ],
      points: [
        'Memory ~100 ns, NVMe random read ~10-100 µs, same-data-centre round trip ~0.5 ms, cross-continent round trip ~50-150 ms.',
        'One modern server has dozens to hundreds of cores, hundreds of GB to TBs of RAM, and many TB of NVMe storage.',
        'Redis handles ~100K+ simple ops/s per node; a relational primary handles thousands to tens of thousands of writes/s.',
        'A Kafka broker moves hundreds of MB/s; a stateless app server handles hundreds to thousands of requests/s.',
        'Compare estimates against these anchors to decide when to cache, replicate, partition or batch.'
      ],
      examples: [
        { lang: 'calc', name: 'Latency ladder (approximate)', src: c`
L1 cache reference              ~1 ns
Main memory reference           ~100 ns
NVMe SSD random read            ~20-100 µs
Read 1 MB sequentially (memory) ~10-50 µs
Round trip, same data centre    ~0.5 ms
Read 1 MB sequentially (NVMe)   ~0.3-1 ms
HDD seek                        ~10 ms
Round trip, US east ↔ west      ~60-80 ms
Round trip, US ↔ Europe         ~80-150 ms
` },
        { lang: 'calc', name: 'Does it fit?', src: c`
500M users × 2 KB profile = 1 TB      → one large Postgres instance (+ replicas)
Hot set: 20M users × 2 KB = 40 GB     → one Redis node (with a replica)
` },
        { lang: 'calc', name: 'Picking the store', src: c`
Peak writes 3K/s            → single relational primary is fine
Peak writes 300K/s          → partitioned store (Cassandra/DynamoDB) or batching via Kafka
Peak reads 500K/s, cacheable → Redis cluster + CDN in front of the database
` },
        null,
        { lang: 'calc', name: 'Latency budget', src: c`
Target: 200 ms p99 for a mobile request in the US
Client ↔ edge RTT      ~40 ms
Service work            ~20 ms
3 sequential cross-region calls × 70 ms = 210 ms   ✗ over budget
→ keep data in-region or parallelise the calls
` }
      ],
      tip: 'Say "roughly" and give a range. Interviewers do not mind 50K vs 100K operations per second for Redis; they care that you know it is not 1K or 10M.',
      warn: 'Many classic latency tables come from the 2000s and understate modern hardware, especially SSDs, memory sizes and core counts. Check current figures before relying on old numbers.',
      related: ['capacity-estimation', 'redis', 'postgresql', 'kafka']
    }
  ]
});
