DN.track({
  id: 'technologies',
  title: 'Key Technologies',
  stage: 'Key technologies',
  blurb: 'The building blocks you will name in almost every design: Redis, PostgreSQL, DynamoDB, Cassandra, Elasticsearch, Kafka, object storage, CDNs, API gateways, Flink, Temporal and ZooKeeper. For each one: what it is good at, how it scales, and where it hurts.',
  topics: [
    {
      id: 'redis',
      title: 'Redis',
      short: 'Redis',
      level: 2,
      tags: ['cache', 'in-memory', 'sorted sets', 'locks', 'rate limiting', 'streams'],
      summary: 'An in-memory data structure server with sub-millisecond latency. Beyond caching, its strings, hashes, sorted sets, streams and geo commands make it a quick answer for counters, leaderboards, rate limiters, locks and lightweight queues.',
      details: [
        'Redis keeps its data in memory and executes commands on a single main thread, one at a time. That design gives very low latency and makes every individual command atomic without locks. Its value in system design is that it offers real data structures, not just a key-value map, so many common sub-problems map onto one or two commands.',
        '### Data structures and what they solve',
        '**Strings** hold cached values and atomic counters (`INCR`). **Hashes** store small objects field by field. **Lists** work as simple queues. **Sets** handle membership and de-duplication. **Sorted sets** keep members ordered by a score, which gives you leaderboards, top-K lists, time-ordered feeds and sliding-window rate limiters. **Streams** are an append-only log with consumer groups. **Geo** commands index coordinates for radius searches. **HyperLogLog** estimates unique counts in about 12 KB. **Pub/Sub** broadcasts messages to whoever is currently subscribed, without storing them.',
        '### Atomicity and scripts',
        'Each command is atomic. For multi-step logic such as "check the count, then increment and set an expiry", you can use `MULTI`/`EXEC` transactions or, more commonly, a **Lua script** or Redis Function, which runs atomically on the server. This is how distributed rate limiters and reservation holds are usually built.',
        '### Durability and replication',
        'Redis can persist with periodic **RDB snapshots** and an **append-only file (AOF)** that logs every write, fsynced every second by default. Replication to replicas is asynchronous, so a failover can lose the most recent writes. That is acceptable for caches and counters, but think carefully before making Redis the only copy of important data.',
        '### Scaling',
        '**Redis Cluster** splits the keyspace into 16,384 hash slots spread across primaries, each with replicas. Multi-key commands only work when all keys are in the same slot; **hash tags** such as `{user:42}:cart` and `{user:42}:profile` force related keys into one slot. Very hot keys still land on one node, so replicate them or add a local cache in front.',
        '### Locks, with care',
        'A simple lock is `SET lock:resource <token> NX PX 30000`: it succeeds only if the key does not exist and expires automatically if the holder dies. Release it only if the token still matches, using a script. Because replication is asynchronous and clocks and pauses are unpredictable, Redis locks are best used for efficiency (avoiding duplicate work), not for correctness. When correctness depends on mutual exclusion, combine the lock with a database constraint or a fencing token.',
        '### Licensing note',
        'Redis changed its licence in 2024, which led to the Linux Foundation fork **Valkey**; Redis 8 later added an AGPL option. Managed services such as AWS ElastiCache and MemoryDB support Valkey. For interview purposes the commands and design patterns are the same.'
      ],
      points: [
        'Single-threaded command execution gives sub-millisecond latency and makes every command atomic.',
        'Sorted sets cover leaderboards, top-K, feeds and sliding-window rate limits; geo, HyperLogLog and streams cover more niches.',
        'Use Lua scripts or Functions for atomic multi-step logic such as rate limiting or holds.',
        'Persistence (RDB, AOF) and replication are asynchronous, so treat Redis as a cache or a fast secondary store unless you accept some loss.',
        'Redis Cluster shards 16,384 slots across nodes; use hash tags to keep related keys together, and plan for hot keys.',
        'A `SET NX PX` lock is fine for avoiding duplicate work; pair it with database constraints or fencing tokens when correctness depends on it.'
      ],
      examples: [
        { lang: 'redis', name: 'Atomic counters', src: c`
INCR views:video:abc123          # 1, 2, 3 ... atomic under concurrency
INCRBY credits:user:42 -5
` },
        { lang: 'redis', name: 'Leaderboard with a sorted set', src: c`
ZINCRBY leaderboard:2026-12 50 player:17
ZREVRANGE leaderboard:2026-12 0 9 WITHSCORES      # top 10
ZREVRANK leaderboard:2026-12 player:17            # this player's rank
` },
        { lang: 'lua', name: 'Fixed-window rate limit', src: c`
-- KEYS[1] = rate:{client}:{window}, ARGV[1] = limit, ARGV[2] = window seconds
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
if count > tonumber(ARGV[1]) then
  return 0      -- reject
end
return 1        -- allow
` },
        { lang: 'redis', name: 'Persistence settings', src: c`
CONFIG SET appendonly yes
CONFIG SET appendfsync everysec     # up to ~1 s of writes can be lost on a crash
` },
        { lang: 'redis', name: 'Hash tags keep keys in one slot', src: c`
SET {user:42}:profile '{"name":"Ana"}'
SET {user:42}:cart '["sku-1"]'
MGET {user:42}:profile {user:42}:cart     # works in a cluster: same slot
` },
        { lang: 'lua', name: 'Safe unlock (token must match)', src: c`
-- acquire elsewhere: SET lock:order:981 <token> NX PX 30000
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
` }
      ],
      use: ['Caching hot reads with TTLs.', 'Counters, leaderboards, rate limiters and short-lived holds.', 'Geo radius queries and presence or session data.'],
      avoid: ['The only copy of data you cannot afford to lose.', 'Datasets much larger than affordable memory.', 'Complex queries, joins or ad-hoc filtering.'],
      tip: 'Name the exact data structure when you use Redis in a design: "a sorted set keyed by video ID, scored by view count" is far more convincing than "we put it in Redis".',
      related: ['caching', 'design-rate-limiter', 'design-distributed-cache', 'proximity-search']
    },
    {
      id: 'postgresql',
      title: 'PostgreSQL',
      short: 'PostgreSQL',
      level: 2,
      tags: ['relational', 'acid', 'mvcc', 'transactions', 'replicas'],
      summary: 'A mature open-source relational database with ACID transactions, rich indexing, JSONB, full-text search and a large extension ecosystem. It is the right default for most product data in an interview.',
      details: [
        'PostgreSQL is a safe default for structured data: users, orders, bookings, inventory, payments. It enforces schemas and constraints, supports joins and transactions, and scales much further than many candidates assume. Reach for something else when you have a specific need it cannot meet, not by default.',
        '### Transactions and MVCC',
        'PostgreSQL provides full ACID transactions. It uses **multi-version concurrency control (MVCC)**: each update writes a new row version, so readers never block writers and writers never block readers. Old versions are cleaned up later by `VACUUM`. The default isolation level is **Read Committed**; **Repeatable Read** gives each transaction a consistent snapshot, and **Serializable** (implemented with serializable snapshot isolation) aborts transactions whose concurrent execution could produce a non-serial result, so the application must retry them.',
        '### Locking tools for contention',
        '`SELECT ... FOR UPDATE` locks the selected rows until the transaction ends, which serialises competing updates such as two buyers reserving the same seat. Adding `SKIP LOCKED` lets many workers each grab different unlocked rows, which turns a table into a simple, reliable job queue. Optimistic concurrency, using a `version` column and a conditional `UPDATE ... WHERE version = $n`, avoids holding locks when conflicts are rare.',
        '### Beyond plain tables',
        '**JSONB** columns store semi-structured data and can be indexed with GIN. Built-in **full-text search** handles moderate search needs. Extensions add a lot: **PostGIS** for geospatial queries, **pgvector** for vector similarity search, TimescaleDB for time series, and Citus for distributed tables. This breadth often lets one database cover several needs in an interview design.',
        '### Scaling Postgres',
        'Scale **vertically** first: large instances with hundreds of GB of RAM go a long way. Add **read replicas** for read-heavy traffic and route reads accordingly, keeping replication lag in mind. Use **declarative partitioning** to split a huge table by range or hash (for example by month) for easier maintenance and pruning. Because each connection is a separate server process, put a **connection pooler** such as PgBouncer in front when many application instances connect. For write throughput beyond one primary, shard by application key or use a distributed Postgres such as Citus, or a Postgres-compatible system such as CockroachDB or Aurora Limitless.'
      ],
      points: [
        'The default choice for structured product data: constraints, joins and ACID transactions.',
        'MVCC lets reads and writes proceed without blocking each other; choose the isolation level per transaction.',
        'Use FOR UPDATE for pessimistic locking, SKIP LOCKED for job queues, and version columns for optimistic concurrency.',
        'JSONB, full-text search, PostGIS and pgvector let one database cover many needs.',
        'Scale vertically, then add read replicas, partitioning and connection pooling; shard or use a distributed variant only when writes exceed one primary.'
      ],
      examples: [
        null,
        { lang: 'sql', name: 'Serializable transfer', src: c`
BEGIN ISOLATION LEVEL SERIALIZABLE;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;   -- may fail with a serialization error: retry the whole transaction
` },
        { lang: 'sql', name: 'Locks for contention and queues', src: c`
-- Pessimistic: hold the seat row while booking
BEGIN;
SELECT status FROM tickets WHERE id = 981 FOR UPDATE;
UPDATE tickets SET status = 'booked', user_id = 42 WHERE id = 981 AND status = 'available';
COMMIT;

-- Job queue: each worker claims a different pending job
UPDATE jobs SET status = 'running', started_at = now()
WHERE id = (SELECT id FROM jobs WHERE status = 'pending'
            ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1)
RETURNING id, payload;
` },
        { lang: 'sql', name: 'JSONB and pgvector', src: c`
CREATE INDEX products_attrs ON products USING GIN (attributes);
SELECT id FROM products WHERE attributes @> '{"color": "red"}';

CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE docs (id BIGINT PRIMARY KEY, embedding VECTOR(768));
SELECT id FROM docs ORDER BY embedding <=> $1 LIMIT 10;   -- cosine distance
` },
        { lang: 'sql', name: 'Range partitioning by month', src: c`
CREATE TABLE events (id BIGINT, occurred_at TIMESTAMPTZ NOT NULL, payload JSONB)
  PARTITION BY RANGE (occurred_at);
CREATE TABLE events_2026_12 PARTITION OF events
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');
-- dropping an old month is instant: DROP TABLE events_2025_12;
` }
      ],
      tip: 'If the interviewer asks "why not NoSQL?", a good answer is about requirements: "bookings need multi-row transactions and constraints, and the write rate is a few thousand per second, well within one Postgres primary."',
      related: ['data-modeling', 'database-indexing', 'replication', 'dealing-with-contention']
    },
    {
      id: 'dynamodb',
      title: 'DynamoDB',
      short: 'DynamoDB',
      level: 2,
      tags: ['key-value', 'aws', 'partition key', 'gsi', 'serverless'],
      summary: 'AWS\'s fully managed key-value and document database. It offers consistent single-digit-millisecond latency at any scale, as long as you design the keys around your access patterns up front.',
      details: [
        'DynamoDB removes almost all operational work: no servers, automatic partitioning and replication across three availability zones, and capacity that scales with traffic. In exchange, you query it mainly by key, so the data model has to be planned around the queries.',
        '### Keys',
        'Every table has a **partition key** and optionally a **sort key**. The partition key is hashed to choose the physical partition; items with the same partition key are stored together and ordered by sort key. That gives two efficient operations: `GetItem` by full key, and `Query` for all items in one partition, optionally filtered by a sort-key range ("orders for customer 42 in December"). A `Scan` reads the whole table and should be avoided on hot paths.',
        '### Secondary indexes',
        'A **global secondary index (GSI)** defines a different partition and sort key over the same data, maintained asynchronously, so reads from it are eventually consistent. A **local secondary index (LSI)** keeps the same partition key with a different sort key; it must be created with the table. With these, plus composite sort keys such as `STATUS#2026-12-08`, you can support several access patterns from one table. Some teams go further with **single-table design**, storing several entity types in one table with overloaded keys.',
        '### Consistency, transactions and conditions',
        'Reads are eventually consistent by default; strongly consistent reads cost twice as much and are not available on GSIs. **Conditional writes** (for example "put only if the attribute does not exist" or "update only if version = 7") give optimistic concurrency and idempotency. **Transactions** group up to 100 items across tables into one all-or-nothing operation.',
        '### Capacity and hot partitions',
        'Choose **on-demand** capacity for unpredictable traffic or **provisioned** capacity, with auto scaling, for steady traffic at lower cost. Each physical partition has throughput limits (on the order of 3,000 read units and 1,000 write units per second), so a single very hot partition key gets throttled even if the table has spare capacity. Adaptive capacity helps, but high-cardinality partition keys and write sharding for hot keys are still your job.',
        '### Useful features',
        '**DynamoDB Streams** emit a change record for every write, which feeds caches, search indexes or other services (change data capture). **TTL** deletes expired items automatically. **Global tables** replicate a table across regions for local reads and writes. **DAX** is an in-memory cache in front of DynamoDB for microsecond reads. Items are limited to 400 KB, so large payloads belong in S3 with a pointer in the item.'
      ],
      points: [
        'Fully managed, automatically partitioned and replicated, with predictable low latency at almost any scale.',
        'Model around partition and sort keys: GetItem and Query are cheap, Scan is not.',
        'GSIs add alternative access patterns but are eventually consistent; LSIs must be defined at table creation.',
        'Conditional writes and transactions (up to 100 items) provide optimistic concurrency and atomic multi-item changes.',
        'Avoid hot partition keys; per-partition throughput limits apply regardless of table capacity.',
        'Streams, TTL, global tables and DAX cover CDC, expiry, multi-region and caching; keep items under 400 KB.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Query by partition and sort key', src: c`
Table: Orders   PK = customerId   SK = orderDate#orderId
Query: customerId = "c42" AND SK BETWEEN "2026-12-01" AND "2026-12-31~"
→ all of c42's December orders, already sorted by date
` },
        { lang: 'text', name: 'GSI for a second access pattern', src: c`
Base table:  PK = orderId
GSI "byStatus":  PK = status   SK = createdAt
Query byStatus: status = "PENDING" AND createdAt < :tenMinutesAgo   (eventually consistent)
` },
        { lang: 'json', name: 'Conditional put (idempotent create)', src: c`
{
  "TableName": "Payments",
  "Item": { "idempotencyKey": { "S": "7f9c1e0a" }, "amount": { "N": "4999" } },
  "ConditionExpression": "attribute_not_exists(idempotencyKey)"
}
` },
        { lang: 'text', name: 'Hot key write sharding', src: c`
Hot partition key: "video#abc123" (millions of likes)
Write to:  "video#abc123#" + random(0..9)
Read:      query all 10 suffixes and sum
` },
        null
      ],
      use: ['Known access patterns at large or spiky scale.', 'Serverless or AWS-native stacks that want zero database operations.', 'Key-value lookups, sessions, carts, metadata, idempotency records.'],
      avoid: ['Ad-hoc queries, analytics or many evolving access patterns.', 'Complex relational data with joins and multi-row constraints.', 'Teams that need portability away from AWS.'],
      tip: 'When you choose DynamoDB, write the partition key and sort key for each table and the GSI for each extra query. That is the part interviewers check.',
      related: ['data-modeling', 'cassandra', 'cap-theorem', 'change-data-capture']
    },
    {
      id: 'cassandra',
      title: 'Cassandra',
      short: 'Cassandra',
      level: 3,
      tags: ['wide-column', 'leaderless', 'tunable consistency', 'lsm', 'write-heavy'],
      summary: 'A distributed, leaderless wide-column database built for enormous write volumes and high availability across data centres. You model tables around queries, partition by key, and tune consistency per request.',
      details: [
        'Apache Cassandra descends from Amazon\'s Dynamo (partitioning and replication) and Google\'s Bigtable (data model and storage engine). Every node is equal: there is no leader, so any node can accept reads and writes, and the cluster keeps working when nodes or even whole data centres fail.',
        '### Data model',
        'Data lives in tables with a **primary key = partition key + clustering columns**. The partition key decides which nodes store the row (via consistent hashing on a token ring). Clustering columns sort rows inside the partition. A query should name the partition key and can then slice by clustering columns: "messages in channel 123, newest first, before this timestamp". There are no joins and only limited secondary indexing, so you create one table per query pattern and denormalise freely.',
        '### Writes and storage',
        'Writes go to a commit log and an in-memory memtable, then get flushed to immutable SSTables: the LSM-tree design. Writes never read before writing, which is why Cassandra absorbs very high write throughput. The costs show up elsewhere: deletes create **tombstones** that must be compacted away, reads may merge several SSTables, and very large partitions (well beyond about 100 MB) hurt performance.',
        '### Tunable consistency',
        'Each table has a **replication factor** (often 3 per data centre). Each request chooses a consistency level: `ONE` waits for one replica, `QUORUM` for a majority, `LOCAL_QUORUM` for a majority in the local data centre, `ALL` for every replica. With RF = 3, writing and reading at QUORUM (2 + 2 > 3) gives read-your-writes behaviour; ONE and ONE is faster and more available but can return stale data.',
        '### Staying healthy',
        'Nodes discover each other with **gossip**. When a replica is down, coordinators store **hinted handoffs** and replay them later. **Read repair** fixes stale replicas noticed during reads, and periodic **anti-entropy repair** compares Merkle trees to reconcile replicas. **Lightweight transactions** (`IF NOT EXISTS`, `IF version = ...`) provide compare-and-set using Paxos, at a significant latency cost, so use them sparingly.',
        '### When to choose it',
        'Cassandra fits write-heavy, append-mostly data with simple, known queries: messaging, activity feeds, IoT and sensor data, event logs. It is a poor fit for relational data, ad-hoc queries, or workloads that need multi-row transactions. ScyllaDB is a compatible reimplementation in C++ that some large users have migrated to for lower latency and smaller clusters.'
      ],
      points: [
        'Leaderless and multi-data-centre: any node accepts reads and writes, so availability is very high.',
        'Primary key = partition key (placement) + clustering columns (sort order inside the partition).',
        'Model one table per query and denormalise; there are no joins and secondary indexes are limited.',
        'LSM storage makes writes fast; watch tombstones, compaction and oversized partitions.',
        'Choose consistency per request; QUORUM writes and reads with RF = 3 give read-your-writes.',
        'Lightweight transactions offer compare-and-set via Paxos but are slow; use them sparingly.'
      ],
      examples: [
        null,
        { lang: 'cql', name: 'Messages by channel', src: c`
CREATE TABLE messages (
  channel_id  BIGINT,
  bucket      INT,          -- time bucket bounds partition size
  message_id  TIMEUUID,
  author_id   BIGINT,
  content     TEXT,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

SELECT * FROM messages WHERE channel_id = 123 AND bucket = 2026342 LIMIT 50;
` },
        { lang: 'cql', name: 'One table per query', src: c`
-- Q1: posts by user, newest first
CREATE TABLE posts_by_user (user_id BIGINT, post_id TIMEUUID, text TEXT,
  PRIMARY KEY (user_id, post_id)) WITH CLUSTERING ORDER BY (post_id DESC);
-- Q2: posts by hashtag (same data, written twice)
CREATE TABLE posts_by_tag (tag TEXT, post_id TIMEUUID, user_id BIGINT, text TEXT,
  PRIMARY KEY (tag, post_id)) WITH CLUSTERING ORDER BY (post_id DESC);
` },
        null,
        { lang: 'sh', name: 'Consistency per request', src: c`
cqlsh> CONSISTENCY LOCAL_QUORUM;
cqlsh> INSERT INTO messages (...) VALUES (...);   -- waits for 2 of 3 local replicas
cqlsh> CONSISTENCY ONE;
cqlsh> SELECT * FROM messages WHERE ...;         -- fastest, possibly stale
` },
        { lang: 'cql', name: 'Lightweight transaction', src: c`
INSERT INTO usernames (username, user_id) VALUES ('ana', 42) IF NOT EXISTS;
-- [applied] = false if someone else took the name first
` }
      ],
      use: ['Very high write throughput with simple, known queries.', 'Multi-region active-active deployments that must stay available.', 'Time-ordered data per entity: messages, events, sensor readings.'],
      avoid: ['Relational data, joins or ad-hoc queries.', 'Strong multi-row transactional guarantees.', 'Small datasets where operational complexity is not justified.'],
      tip: 'Mention partition size whenever you use Cassandra for time-ordered data. Adding a time bucket to the partition key (per day or per N days) keeps partitions bounded, a detail interviewers like to hear.',
      real: 'Discord stored its messages in Cassandra with a partition key of channel plus a time bucket, before moving the same model to ScyllaDB (see the Discord case study).',
      related: ['data-modeling', 'consistent-hashing', 'database-indexing', 'case-discord-messages']
    },
    {
      id: 'elasticsearch',
      title: 'Elasticsearch',
      short: 'Elasticsearch',
      level: 2,
      tags: ['search', 'inverted index', 'full-text', 'aggregations', 'lucene'],
      summary: 'A distributed search and analytics engine built on Lucene. It powers full-text search, relevance ranking, filtering, faceting and geo queries. It is usually fed from a primary database rather than being one.',
      details: [
        'Databases are good at finding rows by exact keys and ranges. They are bad at "find posts that mention redis and caching, ranked by relevance, filtered to the last week, with counts per author". That is what a search engine is for.',
        '### Inverted index and analysis',
        'Elasticsearch stores JSON documents in an **index**. For text fields it builds an **inverted index**: a map from each term to the list of documents containing it. Before indexing, text passes through an **analyzer** (tokenising, lowercasing, removing stop words, stemming "running" to "run"), and queries go through the same analysis so they match. Results are ranked by relevance, with **BM25** as the default scoring function, and you can boost fields or blend in signals such as recency or popularity.',
        '### Queries and aggregations',
        'Queries combine full-text matching (`match`), exact filters (`term`, `range`), geo filters (`geo_distance`), and boolean logic. Filters do not affect scoring and are cached. **Aggregations** compute facets and analytics over the matching set: counts per category, price histograms, date histograms. For deep pagination use `search_after` with a sort key rather than large `from` offsets.',
        '### Distribution',
        'An index is split into **primary shards**, each with **replica shards** on other nodes. Writes go to the primary shard and are copied to replicas; searches fan out to one copy of every shard and merge the results. The number of primary shards is fixed when an index is created (changing it requires reindexing or the split and shrink APIs), so plan sizing, or use time-based indices with rollover for logs.',
        '### Near-real-time, not a primary store',
        'New documents become searchable after a **refresh**, every second by default, so search is near-real-time. Elasticsearch lacks transactions and has had a history of data-loss edge cases under failure, so the usual architecture keeps the source of truth in a database and syncs changes into Elasticsearch, through change data capture (Debezium plus Kafka), DynamoDB Streams, or dual writes via a queue. If the index is lost, it can be rebuilt from the database.',
        '### Alternatives',
        '**OpenSearch** is the AWS-led fork created after Elastic\'s 2021 licence change. PostgreSQL full-text search is enough for modest needs. Vector search is now built into both Elasticsearch and OpenSearch, so they are often used for hybrid keyword and semantic search.'
      ],
      points: [
        'Builds inverted indexes over analysed text so full-text queries are fast and relevance-ranked (BM25 by default).',
        'Combines full-text queries with filters, geo queries and aggregations for facets and analytics.',
        'Indexes split into primary and replica shards; searches fan out to every shard and merge results.',
        'Search is near-real-time (refresh about every second); use search_after for deep pagination.',
        'Keep the source of truth in a database and sync into Elasticsearch with CDC or a queue, so the index can be rebuilt.'
      ],
      examples: [
        { lang: 'text', name: 'Inverted index', src: c`
doc1: "Redis is an in-memory cache"
doc2: "Caching with Redis and Postgres"
term      → docs
redis     → [doc1, doc2]
cache     → [doc1, doc2]    (stemmed: caching → cache)
postgres  → [doc2]
` },
        { lang: 'json', name: 'Search with filters and facets', src: c`
{
  "query": {
    "bool": {
      "must":   [{ "match": { "body": "redis caching" } }],
      "filter": [{ "range": { "created_at": { "gte": "now-7d" } } }]
    }
  },
  "aggs": { "by_author": { "terms": { "field": "author_id", "size": 10 } } },
  "sort": [{ "_score": "desc" }, { "created_at": "desc" }],
  "size": 20
}
` },
        { lang: 'json', name: 'Index settings', src: c`
{
  "settings": { "number_of_shards": 6, "number_of_replicas": 1, "refresh_interval": "1s" },
  "mappings": { "properties": {
    "body":       { "type": "text", "analyzer": "english" },
    "author_id":  { "type": "keyword" },
    "created_at": { "type": "date" },
    "location":   { "type": "geo_point" }
  } }
}
` },
        { lang: 'json', name: 'Deep pagination', src: c`
{
  "query": { "match": { "body": "kafka" } },
  "sort": [{ "created_at": "desc" }, { "post_id": "asc" }],
  "search_after": ["2026-12-01T10:00:00Z", "p_98123"],
  "size": 20
}
` },
        { lang: 'text', name: 'Typical sync pipeline', src: c`
Postgres (source of truth) → Debezium (CDC) → Kafka → indexer → Elasticsearch
` }
      ],
      use: ['Full-text search with relevance ranking.', 'Faceted search, filters and aggregations over large datasets.', 'Log and event analytics, geo search, hybrid keyword and vector search.'],
      avoid: ['As the only copy of business data.', 'Workloads that need transactions or strict consistency.', 'Simple lookups by key that a database index already serves.'],
      tip: 'Whenever Elasticsearch appears in your design, draw the pipeline that feeds it. "How does data get into the index, and how stale can it be?" is a near-certain follow-up question.',
      related: ['database-indexing', 'change-data-capture', 'design-post-search', 'design-yelp']
    },
    {
      id: 'kafka',
      title: 'Kafka',
      short: 'Kafka',
      level: 2,
      tags: ['event streaming', 'log', 'partitions', 'consumer groups', 'pub/sub'],
      summary: 'A distributed, durable, partitioned commit log. Producers append events to topics, and any number of consumer groups read them independently, in order within each partition, with replay. It is the backbone of most event-driven and streaming designs.',
      details: [
        'Kafka stores streams of events as append-only logs on disk and keeps them for a configured retention period, whether or not anyone has read them. That one property is what separates it from a traditional queue: consumers track their own position (offset), so many independent consumers can read the same data, at their own pace, and re-read it after a bug fix.',
        '### Topics, partitions and keys',
        'A **topic** is split into **partitions**, each an ordered log stored on a broker. Producers choose the partition by hashing the message **key** (or round-robin when there is no key). All messages with the same key go to the same partition and stay in order, so key by the entity whose events must stay ordered: `order_id`, `user_id`, `channel_id`. There is no ordering across partitions. Partitions are also the unit of parallelism: more partitions allow more consumers.',
        '### Consumer groups',
        'Consumers that share a **group ID** split the partitions between them: each partition is read by exactly one consumer in the group, so the group processes the topic in parallel. Different groups each get the full stream. To scale processing, add consumers up to the partition count. Consumers commit offsets after processing; if a consumer dies, another takes over its partitions from the last committed offset, which is why processing is at-least-once and should be idempotent.',
        '### Durability',
        'Each partition is replicated to several brokers (replication factor, commonly 3). One replica leads; followers that keep up form the **in-sync replica set (ISR)**. With `acks=all` and `min.insync.replicas=2`, a write is acknowledged only after at least two replicas have it, so losing one broker loses nothing. The **idempotent producer** prevents duplicates from producer retries, and Kafka **transactions** give exactly-once semantics for read-process-write pipelines inside Kafka.',
        '### Retention and compaction',
        'Topics keep data by time or size (for example 7 days). **Log compaction** instead keeps the latest value for each key, which turns a topic into a durable changelog of current state, useful for CDC and rebuilding caches.',
        '### Operations and limits',
        'Kafka 4.0 (2025) runs entirely on its built-in **KRaft** consensus and no longer uses ZooKeeper. Watch out for **hot partitions** when one key dominates traffic, for consumer lag, and for adding partitions later, which changes the key-to-partition mapping. Managed options include Confluent Cloud, Amazon MSK and Redpanda (a compatible alternative).'
      ],
      points: [
        'A durable, replayable log: messages stay for the retention period whether or not they are consumed.',
        'Topics split into partitions; the message key picks the partition, and order is guaranteed only within a partition.',
        'Consumer groups divide partitions among their members; each group independently receives the full stream.',
        'Replication with acks=all and min.insync.replicas makes writes durable; idempotent producers and transactions reduce duplicates.',
        'Time- or size-based retention suits event streams; log compaction keeps the latest value per key.',
        'Plan for hot partitions and consumer lag; Kafka 4.0 runs on KRaft without ZooKeeper.'
      ],
      examples: [
        null,
        { lang: 'py', name: 'Keyed producer', src: c`
producer = KafkaProducer(acks="all", enable_idempotence=True)
producer.send("orders", key=order.id, value=serialize(OrderPaid(order.id, amount)))
# every event for this order lands in the same partition, in order
` },
        { lang: 'py', name: 'Consumer group', src: c`
consumer = KafkaConsumer("orders", group_id="email-service", enable_auto_commit=False)
for msg in consumer:
    send_receipt_if_not_sent(msg.value)   # idempotent: may see a message twice
    consumer.commit()                     # commit only after processing
` },
        { lang: 'sh', name: 'Durable topic', src: c`
kafka-topics.sh --create --topic orders --partitions 32 --replication-factor 3 \
  --config min.insync.replicas=2 --config retention.ms=604800000
` },
        { lang: 'sh', name: 'Compacted changelog', src: c`
kafka-topics.sh --create --topic user-profiles --partitions 12 --replication-factor 3 \
  --config cleanup.policy=compact      # keeps the latest record per user id
` },
        { lang: 'calc', name: 'Partition sizing', src: c`
Target: 300 MB/s ingest; one consumer handles ~10 MB/s
Partitions ≥ 300 / 10 = 30  → choose 48 for headroom (scale consumers up to 48)
` }
      ],
      compare: {
        title: 'Kafka vs a task queue (SQS, RabbitMQ)',
        head: ['', 'Kafka', 'Task queue'],
        rows: [
          ['Model', 'Partitioned, replayable log', 'Messages deleted after acknowledgement'],
          ['Consumers', 'Many independent consumer groups', 'Competing consumers share one queue'],
          ['Ordering', 'Per partition (by key)', 'None, or per group in FIFO variants'],
          ['Per-message retry', 'Manual (retry topics, DLQ)', 'Built in (visibility timeout, redrive)'],
          ['Best for', 'Event streams, fan-out, replay, CDC', 'Independent background jobs']
        ]
      },
      tip: 'When Kafka appears in your design, say what the topic is, what the key is, and why the ordering that key gives you is the ordering you need.',
      related: ['message-queues', 'flink', 'change-data-capture', 'design-ad-click-aggregator']
    },
    {
      id: 'object-storage',
      title: 'Object Storage (S3)',
      short: 'Object storage',
      level: 1,
      tags: ['s3', 'blob', 'presigned url', 'multipart', 'durability'],
      summary: 'Cheap, effectively unlimited, highly durable storage for files of any size: images, video, backups, logs, data lakes. Store the bytes in object storage and the metadata in a database.',
      details: [
        'Object storage services (Amazon S3, Google Cloud Storage, Azure Blob Storage, and S3-compatible systems such as MinIO and Cloudflare R2) store **objects**: a blob of bytes plus metadata, addressed by a bucket and a key. There is no real directory tree, just keys that can contain slashes, and no in-place editing: you replace whole objects.',
        '### Why it is the default for files',
        'S3 is designed for 99.999999999% (eleven nines) durability by storing data redundantly across multiple availability zones, scales to effectively unlimited capacity, and costs a fraction of database or block storage per gigabyte. Single objects can be up to 5 TB. Since December 2020 S3 provides strong read-after-write consistency for all operations, so a successful write is immediately visible to subsequent reads.',
        '### Keep bytes out of your servers',
        'Do not stream large uploads through your application servers. Instead the server issues a **presigned URL**: a time-limited, signed URL that lets the client upload directly to (or download directly from) the bucket. Your servers handle only small metadata requests, and the storage service handles the heavy bandwidth.',
        '### Large files',
        '**Multipart upload** splits a large file into parts (5 MB to 5 GB each, up to 10,000 parts) that upload in parallel and can be retried individually; a final call assembles them. Combined with presigned URLs per part, this gives resumable uploads for multi-gigabyte files. Downloads can use HTTP range requests to fetch parts in parallel or resume.',
        '### Metadata and events',
        'Keep searchable metadata (owner, file name, size, status, checksum) in a database, with the object key as a pointer. S3 can emit **event notifications** when objects are created, sending them to a queue or function, which is a clean way to trigger processing such as thumbnailing or virus scanning after an upload completes.',
        '### Cost and performance details',
        '**Storage classes** and **lifecycle rules** move old objects to cheaper tiers (infrequent access, archive) automatically. S3 supports thousands of requests per second per key prefix (on the order of 3,500 writes and 5,500 reads per second per prefix) and scales further across prefixes. Put a **CDN** in front for frequently downloaded public content.'
      ],
      points: [
        'Stores whole objects by bucket and key: cheap, effectively unlimited, eleven-nines durable, strongly consistent.',
        'Clients upload and download directly using presigned URLs, keeping large bytes off your servers.',
        'Multipart uploads give parallel, resumable transfers for files up to 5 TB.',
        'Store metadata in a database pointing at the object key; use bucket events to trigger processing.',
        'Use lifecycle rules and storage classes for cost, and a CDN for popular downloads.'
      ],
      examples: [
        { lang: 'text', name: 'Bytes vs metadata', src: c`
S3:        s3://media-prod/u/42/photos/01JF3K9.jpg        (the 4 MB image)
Postgres:  photos(id, owner_id, s3_key, width, height, status, created_at)
` },
        { lang: 'http', name: 'Presigned upload flow', src: c`
POST /uploads  { "fileName": "trip.mp4", "size": 734003200 }
-> 200 { "uploadUrl": "https://media-prod.s3.amazonaws.com/u/42/v/01JF...?X-Amz-Signature=...",
         "expiresIn": 900 }

PUT https://media-prod.s3.amazonaws.com/u/42/v/01JF...?X-Amz-Signature=...   (client → S3 directly)
-> 200 ETag: "9b2cf535f27731c974343645a3985328"
` },
        { lang: 'text', name: 'Multipart upload', src: c`
CreateMultipartUpload            → uploadId
UploadPart 1..N (parallel, 16 MB each, retry failed parts only)
CompleteMultipartUpload(uploadId, [part ETags])
` },
        { lang: 'json', name: 'Event notification to a queue', src: c`
{
  "QueueConfigurations": [{
    "QueueArn": "arn:aws:sqs:us-east-1:123456789012:new-uploads",
    "Events": ["s3:ObjectCreated:*"],
    "Filter": { "Key": { "FilterRules": [{ "Name": "prefix", "Value": "u/" }] } }
  }]
}
` },
        { lang: 'json', name: 'Lifecycle rule', src: c`
{ "Rules": [{ "ID": "archive-old-logs", "Status": "Enabled", "Filter": { "Prefix": "logs/" },
  "Transitions": [{ "Days": 30, "StorageClass": "STANDARD_IA" }, { "Days": 180, "StorageClass": "GLACIER" }],
  "Expiration": { "Days": 730 } }] }
` }
      ],
      tip: 'Any design involving user files should include "client uploads directly to S3 with a presigned URL". It is the single most expected detail in file-heavy problems.',
      related: ['large-blobs', 'cdn', 'design-dropbox', 'design-youtube']
    },
    {
      id: 'cdn',
      title: 'Content Delivery Networks',
      short: 'CDN',
      level: 1,
      tags: ['cdn', 'edge', 'cache-control', 'latency', 'static assets'],
      summary: 'A globally distributed network of edge caches that serves content from a location near each user. CDNs cut latency, offload your origin, and absorb traffic spikes for static assets, media and cacheable API responses.',
      details: [
        'Light takes time to cross the planet, and every round trip to a distant origin adds tens to hundreds of milliseconds. A CDN (CloudFront, Cloudflare, Akamai, Fastly) runs hundreds of **points of presence** worldwide. When a user requests a file, the nearest edge serves it from its cache; only on a miss does the edge fetch it from your **origin** (a web server or an S3 bucket) and keep a copy for the next user.',
        '### What to put on a CDN',
        'Static assets (JavaScript, CSS, fonts, images) are the obvious candidates. Media is the big one: video platforms deliver nearly all their bytes from CDNs as small segments (HLS or DASH). Public, cacheable API responses can also be served from the edge, for example a popular event page or a product listing, even with a short TTL of a few seconds, which absorbs enormous read spikes.',
        '### Controlling caching',
        'Origins tell CDNs and browsers what to cache with HTTP headers. `Cache-Control: public, max-age=31536000, immutable` caches forever, which is safe when the file name contains a content hash (`app.3f9a1c.js`), because a new version gets a new name. `s-maxage` sets the CDN TTL separately from the browser TTL, and `stale-while-revalidate` lets the edge serve a slightly stale copy while it refreshes. The **cache key** (URL, plus selected headers, cookies or query parameters) decides what counts as the same object; keep it minimal to maximise hit rate.',
        '### Invalidation',
        'You can **purge** objects from all edges, but purges take time to propagate and may cost money. Prefer versioned URLs for assets, and short TTLs for content that changes.',
        '### Private content and edge features',
        '**Signed URLs or signed cookies** restrict access to paid or private media while still serving it from the edge. An **origin shield** (a mid-tier cache) collapses misses from many edges into one origin request. CDNs also terminate TLS close to users, absorb DDoS traffic, and run small functions at the edge for redirects, A/B tests or header rewrites.'
      ],
      points: [
        'Edges near users serve cached content; misses go to the origin once and are cached for everyone after.',
        'Use CDNs for static assets, media segments and cacheable public API responses, even with short TTLs.',
        'Control caching with Cache-Control (max-age, s-maxage, stale-while-revalidate) and keep cache keys minimal.',
        'Prefer content-hashed URLs over purges; use short TTLs for changing content.',
        'Signed URLs or cookies protect private media; origin shields collapse misses; edges also terminate TLS and absorb DDoS traffic.'
      ],
      examples: [
        { lang: 'calc', name: 'Why it matters', src: c`
User in Sydney, origin in Virginia: RTT ≈ 200 ms
Edge in Sydney:                     RTT ≈ 10 ms
Hit rate 95% → origin sees 5% of requests
` },
        null,
        { lang: 'http', name: 'Cache headers', src: c`
GET /static/app.3f9a1c.js
-> 200  Cache-Control: public, max-age=31536000, immutable

GET /api/events/123
-> 200  Cache-Control: public, s-maxage=5, stale-while-revalidate=30
` },
        { lang: 'text', name: 'Versioned assets instead of purges', src: c`
v1: /static/app.3f9a1c.js   (cached for a year)
v2: /static/app.8b72e4.js   (new name → new cache entry; index.html references it)
` },
        { lang: 'text', name: 'Signed URL (illustrative)', src: c`
https://cdn.example.com/videos/abc/720p/seg_0042.ts
  ?Expires=1765200000&Key-Pair-Id=K2JCJMDEHXQW5F&Signature=Qm9...
` }
      ],
      tip: 'For read-heavy public data, saying "the event page is cacheable for a few seconds at the CDN" can remove most of the load from your services during a spike. It is a cheap, high-value deep-dive answer.',
      related: ['caching', 'object-storage', 'scaling-reads', 'design-youtube']
    },
    {
      id: 'api-gateway',
      title: 'API Gateway',
      short: 'API gateway',
      level: 1,
      tags: ['gateway', 'routing', 'authentication', 'rate limiting', 'edge'],
      summary: 'A single entry point in front of your services that routes requests and applies cross-cutting policies once: authentication, rate limiting, TLS, request validation, logging. In interviews it is usually one box, mentioned briefly.',
      details: [
        'As a system grows into several services, clients should not need to know about each of them. An API gateway sits at the edge, receives every external request, and forwards it to the right internal service based on the path, method or headers.',
        '### What it does',
        '**Routing** (`/events/*` to the event service, `/bookings/*` to the booking service). **Authentication**: validate the JWT or session once and pass the user identity downstream. **Rate limiting and quotas** per user, API key or IP. **TLS termination**, request size limits and schema validation. **Observability**: consistent access logs, metrics and trace IDs. Some gateways also **aggregate** several backend calls into one response, cache responses, or transform protocols (for example REST to gRPC).',
        '### Gateway vs load balancer vs service mesh',
        'A **load balancer** spreads traffic across instances of one service. A **gateway** decides which service a request goes to and applies API-level policies; it typically sits behind a load balancer and in front of per-service load balancers. A **service mesh** (Istio, Linkerd) handles service-to-service traffic inside the cluster: retries, mTLS and telemetry between services. In practice the lines blur, because products such as Envoy can play all three roles.',
        '### Options',
        'Managed: AWS API Gateway, Azure API Management, Google Apigee. Self-hosted: Kong, Envoy-based gateways, NGINX, Traefik. Some teams build a thin gateway with a reverse-proxy library.',
        '### Keep it thin',
        'The gateway is on the path of every request, so it must be horizontally scaled and highly available, and it should not hold business logic. When aggregation logic becomes specific to one client (the iOS home screen, say), it belongs in a **backend for frontend (BFF)** owned by that client team rather than in the shared gateway.'
      ],
      points: [
        'One entry point routes external requests to internal services by path, method or header.',
        'Applies cross-cutting policy once: authentication, rate limiting, TLS, validation, logging and tracing.',
        'Load balancers spread load within a service; gateways choose the service; meshes handle service-to-service traffic.',
        'Managed (AWS API Gateway, Apigee) or self-hosted (Kong, Envoy, NGINX) options exist.',
        'Keep it stateless, scaled and free of business logic; put client-specific aggregation in a BFF.'
      ],
      examples: [
        { lang: 'yaml', name: 'Routes (illustrative)', src: c`
routes:
  - path: /v1/events/**
    service: event-service
  - path: /v1/bookings/**
    service: booking-service
    auth: required
    rateLimit: { perUser: 10/s }
  - path: /v1/search/**
    service: search-service
` },
        { lang: 'http', name: 'Identity passed downstream', src: c`
# Client → gateway
GET /v1/bookings/b_77   Authorization: Bearer eyJhbGciOi...
# Gateway → booking-service (token already validated)
GET /bookings/b_77      X-User-Id: 42   X-Request-Id: 3c9e...
` },
        null,
        null,
        null
      ],
      tip: 'Draw one "API gateway" box between clients and services and say it handles auth, routing and rate limiting. Do not spend more time on it unless the problem is about the gateway itself.',
      related: ['load-balancing', 'api-design', 'design-rate-limiter', 'networking-essentials']
    },
    {
      id: 'flink',
      title: 'Flink and Stream Processing',
      short: 'Flink',
      level: 3,
      tags: ['stream processing', 'windows', 'event time', 'watermarks', 'checkpoints'],
      summary: 'Apache Flink runs stateful computations over unbounded event streams: windowed aggregations, joins, deduplication and pattern detection, with exactly-once state guarantees and correct handling of late, out-of-order events.',
      details: [
        'Many systems need answers computed continuously from a stream rather than periodically from a database: clicks per ad per minute, a user\'s spending in the last hour for fraud checks, trending hashtags right now. A stream processor reads events (usually from Kafka), keeps intermediate state, and emits results as the data flows.',
        '### Keyed state',
        'A Flink job is a graph of operators. After a `keyBy(adId)`, all events for one key go to the same parallel task, which keeps **state** for that key (a running count, a set of seen IDs, a partial window). State lives in memory or in an embedded RocksDB store on local disk, so it can be much larger than memory. Scaling out means more parallel tasks, each owning a subset of keys.',
        '### Event time and watermarks',
        'Events arrive late and out of order: a phone was offline, or a network path was slow. Flink can process by **event time** (when it happened) instead of processing time (when it arrived). **Watermarks** are markers that say "we believe all events up to time T have now arrived", which tells window operators when they can close a window and emit its result. Events later than the allowed lateness can update results, go to a side output, or be dropped.',
        '### Windows',
        '**Tumbling** windows are fixed, non-overlapping intervals (clicks per minute). **Sliding** windows overlap (a 10-minute window every minute). **Session** windows group bursts of activity separated by gaps of inactivity.',
        '### Fault tolerance',
        'Flink periodically takes consistent distributed **checkpoints** of all operator state together with the source offsets (for example Kafka offsets). After a failure it restores the last checkpoint and replays from those offsets, so state is updated exactly once. End-to-end exactly-once output additionally needs a transactional or idempotent sink, such as Kafka transactions or upserts keyed by window.',
        '### Alternatives',
        '**Kafka Streams** is a library for simpler stream processing inside your own services. **Spark Structured Streaming** uses micro-batches and suits teams already on Spark. Managed Flink services (Amazon Managed Service for Apache Flink, Confluent) reduce operations. For interviews, "Flink consuming from Kafka, keyed by X, with one-minute tumbling windows" is usually the level of detail needed.'
      ],
      points: [
        'Processes unbounded streams continuously, usually reading from Kafka and writing to a database, cache or another topic.',
        'keyBy partitions the stream so each parallel task owns the state for its keys, held in memory or RocksDB.',
        'Event-time processing with watermarks handles late and out-of-order events correctly.',
        'Tumbling, sliding and session windows cover most aggregation needs.',
        'Checkpoints of state plus source offsets give exactly-once state; end-to-end needs a transactional or idempotent sink.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Keyed aggregation job', src: c`
Kafka "clicks" → parse → keyBy(adId)
              → tumbling window 1 min (event time, 30 s allowed lateness)
              → count, distinct users (HyperLogLog)
              → sink: OLAP store (upsert by adId + window start)
` },
        { lang: 'text', name: 'Watermarks', src: c`
events arrive:  12:00:58  12:01:03  12:00:59(late)  12:01:10
watermark (max seen − 5 s): ... 12:01:05 → window [12:00, 12:01) can close and emit
` },
        { lang: 'text', name: 'Window types', src: c`
Tumbling  [12:00-12:01) [12:01-12:02) [12:02-12:03)
Sliding   [12:00-12:10) [12:01-12:11) [12:02-12:12)   size 10 min, slide 1 min
Session   [12:00-12:04)        gap > 15 min        [12:31-12:33)
` },
        { lang: 'yaml', name: 'Checkpointing config', src: c`
execution.checkpointing.interval: 60s
execution.checkpointing.mode: EXACTLY_ONCE
state.backend.type: rocksdb
state.checkpoints.dir: s3://flink-checkpoints/click-agg
` }
      ],
      tip: 'If a problem needs near-real-time aggregates (counts per minute, top-K now, fraud signals), propose Kafka plus Flink, and mention event time and watermarks. That combination signals you know where stream processing gets hard.',
      related: ['kafka', 'design-ad-click-aggregator', 'design-top-k', 'time-series-databases']
    },
    {
      id: 'temporal',
      title: 'Temporal and Durable Workflows',
      short: 'Temporal',
      level: 3,
      tags: ['workflow', 'durable execution', 'orchestration', 'saga', 'retries'],
      summary: 'Temporal is a durable execution engine: you write a multi-step business process as ordinary code, and the platform persists every step so the workflow survives crashes, retries failed steps, and can wait for days.',
      details: [
        'Business processes such as "charge the card, reserve inventory, book the courier, email the receipt" span several services, each of which can fail or time out. Coding this with queues, status columns and cron jobs works, but the logic ends up scattered and the failure handling is easy to get wrong. A workflow engine centralises the process and its error handling.',
        '### Workflows and activities',
        'In Temporal you write a **workflow** as a function in a normal programming language (Go, Java, TypeScript, Python, .NET and others). Each side effect, such as calling a payment API, is an **activity** with its own timeout and retry policy. The Temporal service records every step in an **event history**. If the worker running the workflow crashes, another worker replays the history to rebuild the workflow\'s state and continues from where it stopped, without re-running completed activities.',
        '### Determinism',
        'Replay only works if workflow code is **deterministic**: given the same history it must make the same decisions. So workflow code must not read the clock, generate random numbers, or call external services directly; it uses Temporal APIs for time and timers, and puts every side effect into activities. Activities, in turn, should be idempotent, because they can be retried.',
        '### Long waits, signals and sagas',
        'Workflows can `sleep` for 30 days or wait for an external **signal** (a human approval, a webhook) without holding threads or resources. **Queries** read workflow state. Compensation logic for sagas becomes plain code: if booking the courier fails, call the refund activity, in a `try/except` block.',
        '### Alternatives and fit',
        'Temporal grew out of Uber\'s Cadence. Similar tools include AWS Step Functions (state machines defined in JSON), Azure Durable Functions, and newer durable execution frameworks such as Restate. In an interview, a workflow engine is a strong answer for multi-step processes with retries, timeouts and human steps; for a single background task a queue is simpler.'
      ],
      points: [
        'Write multi-step business processes as ordinary code; the engine persists each step in an event history.',
        'Activities hold side effects and get timeouts and retry policies; workflows survive worker crashes by replay.',
        'Workflow code must be deterministic; keep time, randomness and I/O in Temporal APIs or activities.',
        'Durable timers and signals let workflows wait days for events or approvals at no resource cost.',
        'Compensations for sagas become plain try/except code; for one-off background tasks a queue is simpler.'
      ],
      examples: [
        { lang: 'py', name: 'Order workflow', src: c`
@workflow.defn
class OrderWorkflow:
    @workflow.run
    async def run(self, order: Order) -> str:
        await workflow.execute_activity(charge_card, order, start_to_close_timeout=timedelta(seconds=30))
        await workflow.execute_activity(reserve_stock, order, start_to_close_timeout=timedelta(seconds=30))
        await workflow.execute_activity(send_receipt, order, start_to_close_timeout=timedelta(minutes=1))
        return "completed"
` },
        { lang: 'py', name: 'Retry policy on an activity', src: c`
await workflow.execute_activity(
    book_courier, order,
    start_to_close_timeout=timedelta(seconds=20),
    retry_policy=RetryPolicy(initial_interval=timedelta(seconds=1),
                             backoff_coefficient=2.0, maximum_attempts=8))
` },
        { lang: 'py', name: 'Deterministic vs not', src: c`
# Wrong inside a workflow: non-deterministic on replay
if datetime.now().hour > 17: ...
requests.post("https://api.stripe.com/...")

# Right: Temporal time, side effects in activities
if workflow.now().hour > 17: ...
await workflow.execute_activity(charge_card, order, start_to_close_timeout=timedelta(seconds=30))
` },
        { lang: 'py', name: 'Wait for approval or time out', src: c`
self.approved = False

@workflow.signal
def approve(self):
    self.approved = True

# in run():
await workflow.wait_condition(lambda: self.approved, timeout=timedelta(days=3))
` },
        { lang: 'py', name: 'Saga compensation', src: c`
await workflow.execute_activity(charge_card, order, start_to_close_timeout=timedelta(seconds=30))
try:
    await workflow.execute_activity(reserve_stock, order, start_to_close_timeout=timedelta(seconds=30))
except ActivityError:
    await workflow.execute_activity(refund_card, order, start_to_close_timeout=timedelta(seconds=30))
    raise
` }
      ],
      tip: 'Use a workflow engine in an interview when the process has several steps across services, needs retries and compensation, or waits on humans or long timers. Name the activities and what happens when each one fails.',
      related: ['multi-step-processes', 'long-running-tasks', 'design-payment-system', 'message-queues']
    },
    {
      id: 'zookeeper',
      title: 'ZooKeeper and Coordination Services',
      short: 'ZooKeeper',
      level: 3,
      tags: ['coordination', 'leader election', 'consensus', 'etcd', 'service discovery'],
      summary: 'A small, strongly consistent, replicated store for coordination data: leader election, cluster membership, configuration, service discovery and distributed locks. etcd and Consul fill the same role in many modern stacks.',
      details: [
        'Distributed systems need a few facts that every node must agree on: who the current leader is, which nodes are alive, which shard lives where, what the current configuration is. Getting agreement right under failures requires a consensus protocol. Rather than implement one yourself, you use a coordination service built on one.',
        '### The data model',
        'ZooKeeper exposes a tree of small data nodes called **znodes**, like a file system with paths such as `/services/payments/instances`. Two special kinds make coordination easy. **Ephemeral** znodes are deleted automatically when the client session that created them ends (the process dies or loses its connection). **Sequential** znodes get a monotonically increasing number appended to their name. Clients can set **watches** to be notified when a znode changes.',
        '### Recipes',
        '**Service discovery and membership**: each instance creates an ephemeral znode under `/services/x`; clients watch the parent to see live instances. **Leader election**: candidates create ephemeral sequential znodes; the lowest number is the leader, and each candidate watches the one just before it, so only one node reacts when the leader dies. **Distributed locks** use the same pattern. **Configuration**: store config in a znode and watch it for changes.',
        '### Consistency and deployment',
        'ZooKeeper replicates its data to an **ensemble** of servers (usually 3 or 5) using its ZAB consensus protocol. Writes go through the leader and need a majority, so a 5-node ensemble tolerates 2 failures. All writes are linearizable and every client sees updates in order, which is exactly what coordination needs. It is designed for small amounts of data and modest write rates, not as a general database.',
        '### Fencing tokens',
        'A process that believes it holds a lock or leadership can pause (for a long garbage-collection pause, for example), lose its session, and wake up still thinking it is the leader. Use the znode\'s version or sequence number as a **fencing token**: the protected resource rejects requests carrying an older token than the latest it has seen.',
        '### Alternatives and the trend away',
        '**etcd** (Raft, used by Kubernetes) and **Consul** (Raft, with service discovery and health checks) are common alternatives. Many systems now embed consensus directly instead of depending on an external service: Kafka replaced ZooKeeper with KRaft and dropped ZooKeeper entirely in Kafka 4.0. In interviews, mention a coordination service when you need leader election, shard-to-node maps or reliable membership.'
      ],
      points: [
        'A replicated, strongly consistent store for small coordination data, not general application data.',
        'Ephemeral znodes disappear when a client dies; sequential znodes give ordering; watches push change notifications.',
        'Recipes: service discovery, membership, leader election, locks and dynamic configuration.',
        'Ensembles of 3 or 5 tolerate 1 or 2 failures; writes need a majority and are linearizable.',
        'Use fencing tokens so a paused former leader cannot cause damage.',
        'etcd and Consul are common alternatives; Kafka now uses its built-in KRaft instead of ZooKeeper.'
      ],
      examples: [
        null,
        { lang: 'sh', name: 'Ephemeral and sequential znodes', src: c`
zkCli.sh create -e /services/payments/10.0.1.7:8080 ""        # vanishes if the process dies
zkCli.sh create -e -s /election/candidate- ""                   # → /election/candidate-0000000042
zkCli.sh ls -w /services/payments                               # watch for membership changes
` },
        { lang: 'py', name: 'Leader election recipe', src: c`
me = zk.create("/election/candidate-", ephemeral=True, sequence=True)
while True:
    children = sorted(zk.get_children("/election"))
    if me.endswith(children[0]):
        become_leader(); break
    predecessor = children[children.index(me.split("/")[-1]) - 1]
    zk.exists(f"/election/{predecessor}", watch=wake_up)   # watch only the node before me
    wait_for_wake_up()
` },
        { lang: 'calc', name: 'Ensemble sizing', src: c`
3 servers → majority 2 → tolerates 1 failure
5 servers → majority 3 → tolerates 2 failures
4 servers → majority 3 → still tolerates only 1 (even sizes add cost, not safety)
` },
        { lang: 'py', name: 'Fencing token check', src: c`
def write(storage_key, data, token):
    if token < highest_token_seen[storage_key]:
        raise StaleLeaderError()        # an older leader woke up after a pause
    highest_token_seen[storage_key] = token
    storage.put(storage_key, data)
` },
        null
      ],
      tip: 'You rarely need ZooKeeper in a product design. Bring it in when a component needs a single leader (a scheduler, a shard coordinator) and explain how failover and fencing work.',
      related: ['replication', 'cap-theorem', 'design-job-scheduler', 'kafka']
    }
  ]
});
