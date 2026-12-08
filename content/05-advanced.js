DN.track({
  id: 'advanced',
  title: 'Advanced Topics',
  stage: 'Advanced topics',
  blurb: 'Specialised techniques that turn up in harder problems: proximity search, vector databases, time-series storage, probabilistic data structures and change data capture.',
  topics: [
    {
      id: 'proximity-search',
      title: 'Proximity Search',
      short: 'Proximity search',
      level: 3,
      tags: ['geospatial', 'geohash', 'quadtree', 'h3', 'redis geo', 'postgis'],
      summary: 'Find things near a location quickly: restaurants within 2 km, the closest available drivers. Index two-dimensional coordinates with geohashes, quadtrees, R-trees or hexagonal cells, then filter the candidates by exact distance.',
      details: [
        'A query such as `WHERE lat BETWEEN ... AND lng BETWEEN ...` on two separate B-tree indexes cannot efficiently answer "within 2 km": the database can only use one range at a time and must filter a long strip of candidates. Geospatial indexes solve this by mapping two-dimensional space onto structures that keep nearby points close together.',
        '### Geohash',
        'A **geohash** recursively halves longitude and latitude and interleaves the bits, encoding the result as a base-32 string. Each additional character narrows the cell, and points that share a prefix are in the same cell, so a plain string index or sorted set can find points in a cell with a prefix range. Two caveats: nearby points can sit on opposite sides of a cell boundary with different prefixes, so you query the target cell plus its eight neighbours; and cells are rectangles whose size varies with latitude. Redis GEO commands use a geohash-style encoding stored as sorted-set scores.',
        '### Quadtrees and R-trees',
        'A **quadtree** splits a region into four quadrants, recursively subdividing any quadrant that holds more than a threshold number of points. Dense cities get small cells and empty oceans stay as large cells, which adapts well to uneven density. It is usually built in memory and works best for data that changes slowly. **R-trees** group nearby objects into nested bounding rectangles and are what spatial databases such as PostGIS (through GiST indexes) use; they handle shapes as well as points.',
        '### Hexagonal and spherical cells',
        '**H3** (Uber) divides the earth into hexagons at 16 resolutions; hexagons have uniform neighbour distances, which helps with ride dispatch, surge pricing and heat maps. **S2** (Google) maps the sphere onto a cube and a space-filling curve, giving cells that index well as integer ranges.',
        '### Static vs moving objects',
        'For **static** places (restaurants, stores), index them once in PostGIS, Elasticsearch (`geo_point` with `geo_distance` queries) or a precomputed quadtree. For **moving** objects (drivers sending GPS every few seconds), the index must absorb huge update rates; an in-memory store like Redis (`GEOADD` overwrites the previous position) or a cell-to-drivers map keyed by geohash or H3 cell works, with stale entries expiring when drivers stop reporting.',
        '### Two-step query',
        'Almost every approach is a coarse index lookup that returns candidates in nearby cells, followed by an exact distance calculation (haversine) to filter and sort. Combine with other filters (open now, rating above 4, vehicle type) either in the same engine or in a second pass.'
      ],
      points: [
        'Separate B-tree indexes on latitude and longitude cannot answer radius queries efficiently.',
        'Geohashes encode cells as string prefixes; query the cell and its neighbours to handle boundaries.',
        'Quadtrees adapt to density; R-trees (PostGIS GiST) index points and shapes.',
        'H3 hexagons and S2 cells give uniform or sphere-aware cells for dispatch, pricing and heat maps.',
        'Index static places in PostGIS or Elasticsearch; keep fast-moving objects in memory (Redis GEO or cell maps) with expiry.',
        'Queries are coarse cell lookups followed by exact distance filtering and other attribute filters.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Geohash precision (approximate cell size)', src: c`
length 4  ~39 km × 20 km
length 5  ~4.9 km × 4.9 km
length 6  ~1.2 km × 0.6 km
length 7  ~153 m × 153 m
"9q8yy" contains "9q8yyk", "9q8yym", ...  → prefix query finds the cell's points
` },
        { lang: 'py', name: 'Quadtree insert (sketch)', src: c`
class Node:
    def __init__(self, bounds, capacity=100):
        self.bounds, self.points, self.children = bounds, [], None

    def insert(self, p):
        if self.children:
            return self.child_for(p).insert(p)
        self.points.append(p)
        if len(self.points) > CAPACITY:
            self.children = [Node(b) for b in self.bounds.split4()]   # subdivide dense cells
            for q in self.points:
                self.child_for(q).insert(q)
            self.points = []
` },
        null,
        { lang: 'redis', name: 'Moving drivers in Redis', src: c`
GEOADD drivers:available -122.4194 37.7749 driver:881      # overwritten every few seconds
GEOSEARCH drivers:available FROMLONLAT -122.4183 37.7750 BYRADIUS 3 KM ASC COUNT 10 WITHDIST
` },
        { lang: 'sql', name: 'Coarse filter, exact distance (PostGIS)', src: c`
SELECT id, name, ST_Distance(location, $1::geography) AS meters
FROM restaurants
WHERE ST_DWithin(location, $1::geography, 2000)      -- uses the GiST index
  AND rating >= 4.0
ORDER BY meters
LIMIT 20;
` }
      ],
      tip: 'Say whether the objects are static or moving before choosing an index. Restaurants and drivers need very different update paths, and interviewers listen for that distinction.',
      related: ['design-yelp', 'design-uber', 'design-local-delivery', 'redis']
    },
    {
      id: 'vector-databases',
      title: 'Vector Databases',
      short: 'Vector databases',
      level: 3,
      tags: ['embeddings', 'ann', 'hnsw', 'semantic search', 'rag'],
      summary: 'Store embeddings (numeric vectors that capture meaning) and find the nearest ones to a query vector quickly. They power semantic search, recommendations, deduplication and retrieval-augmented generation (RAG).',
      details: [
        'Machine-learning models can turn text, images or users into **embeddings**: vectors of hundreds or thousands of numbers where similar items end up close together. "How do I reset my password" and "forgot my login" have nearby embeddings even though they share few words. A vector database answers the question "which stored vectors are closest to this one?"',
        '### Similarity',
        'Closeness is measured by **cosine similarity** (the angle between vectors, common for text), **dot product** (used when vector length carries meaning) or **Euclidean distance**. Use the metric the embedding model was trained for.',
        '### Approximate nearest neighbour indexes',
        'Comparing a query with every stored vector is exact but linear in the dataset size, which is too slow for millions of vectors at interactive latency. **Approximate nearest neighbour (ANN)** indexes trade a little accuracy (recall) for large speed-ups. **HNSW** builds a layered graph in which each vector links to its near neighbours; a search greedily walks the graph from a coarse top layer down. It is fast with high recall, but memory-hungry. **IVF** clusters vectors (with k-means) and searches only the clusters nearest the query. **Product quantization (PQ)** compresses vectors into short codes to fit more of them in memory. Tuning parameters (for example `ef_search` for HNSW, or the number of probed clusters for IVF) moves you along the recall and latency curve.',
        '### Filtering and hybrid search',
        'Real queries add filters: "similar products, in stock, under $50". **Pre-filtering** restricts the candidate set before the vector search (accurate, but can be slow or break graph indexes for very selective filters). **Post-filtering** searches first and then filters, which can return too few results. Most engines now integrate filtering into the index search. **Hybrid search** combines keyword relevance (BM25) with vector similarity, often by merging two ranked lists, and usually beats either alone.',
        '### Options',
        'Dedicated vector databases include Pinecone, Weaviate, Milvus and Qdrant. General-purpose systems have added vector support: **pgvector** for PostgreSQL, Elasticsearch and OpenSearch, Redis, MongoDB Atlas and Cassandra. For moderate scale, keeping vectors next to the rest of your data in Postgres is often the simplest choice; dedicated engines pay off at very large scale or with demanding latency and recall needs.',
        '### RAG',
        'In **retrieval-augmented generation**, documents are split into chunks, embedded and indexed. At query time the user\'s question is embedded, the top-k most similar chunks are retrieved (often reranked), and they are passed to a language model as context for its answer.'
      ],
      points: [
        'Embeddings place semantically similar items close together; vector databases find nearest neighbours.',
        'Use the similarity metric the model expects: cosine, dot product or Euclidean distance.',
        'ANN indexes (HNSW graphs, IVF clusters, PQ compression) trade a little recall for large speed and memory gains.',
        'Handle filters carefully (pre-, post- or integrated filtering), and consider hybrid keyword plus vector search.',
        'pgvector or a search engine is often enough; dedicated engines (Pinecone, Milvus, Qdrant, Weaviate) suit very large or demanding workloads.',
        'RAG retrieves the most relevant chunks for a question and passes them to a language model as context.'
      ],
      examples: [
        { lang: 'text', name: 'Embeddings', src: c`
"forgot my login"            → [0.12, -0.48, 0.33, ...]   (768 numbers)
"how to reset password"      → [0.10, -0.51, 0.29, ...]   cosine ≈ 0.91  (close)
"best pizza in Naples"       → [-0.62, 0.05, 0.71, ...]   cosine ≈ 0.08  (far)
` },
        null,
        { lang: 'sql', name: 'HNSW index in pgvector', src: c`
CREATE TABLE chunks (id BIGINT PRIMARY KEY, doc_id BIGINT, body TEXT, embedding VECTOR(768));
CREATE INDEX chunks_hnsw ON chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
SET hnsw.ef_search = 100;                        -- higher = better recall, slower
SELECT id, body FROM chunks ORDER BY embedding <=> $1 LIMIT 10;
` },
        { lang: 'py', name: 'Hybrid search with reciprocal rank fusion', src: c`
def hybrid(query, k=10):
    keyword = bm25_search(query, limit=50)            # ranked doc ids
    semantic = vector_search(embed(query), limit=50)
    scores = defaultdict(float)
    for ranked in (keyword, semantic):
        for rank, doc in enumerate(ranked):
            scores[doc] += 1 / (60 + rank)            # RRF
    return sorted(scores, key=scores.get, reverse=True)[:k]
` },
        null,
        { lang: 'text', name: 'RAG flow', src: c`
ingest:  docs → chunk (≈500 tokens) → embed → vector index (+ metadata)
query:   question → embed → top 20 by similarity → rerank → top 5 → LLM prompt → answer
` }
      ],
      tip: 'If an interview problem involves "similar items" or "search by meaning", mention embeddings plus an ANN index, and say how you would keep the index updated as items change, for example through CDC or a write-time pipeline.',
      related: ['database-indexing', 'elasticsearch', 'design-chatgpt', 'postgresql']
    },
    {
      id: 'time-series-databases',
      title: 'Time-Series Databases',
      short: 'Time-series databases',
      level: 3,
      tags: ['metrics', 'downsampling', 'retention', 'compression', 'cardinality'],
      summary: 'Specialised stores for timestamped measurements (metrics, sensor readings, prices) that ingest huge append-only write streams, compress them heavily, and answer range and aggregation queries over time.',
      details: [
        'Time-series data has a distinctive shape: writes are almost all appends of new points with recent timestamps, updates and deletes are rare, queries ask for ranges and aggregates ("p99 latency per minute over the last six hours"), and old data matters less over time. General databases can store it, but time-series engines exploit the shape to be far more efficient.',
        '### Data model',
        'A point is a **metric name**, a set of **tags or labels** (`service=checkout, region=eu-west-1, host=i-123`), a **timestamp** and a **value**. Each unique combination of name and labels is a **series**. Engines group points by series and time block, so a query for one series over a time range reads contiguous data.',
        '### Compression',
        'Consecutive timestamps are nearly evenly spaced and consecutive values are often similar. **Delta-of-delta** encoding for timestamps and XOR-based encoding for floating-point values (popularised by Facebook\'s Gorilla paper) shrink typical points from 16 bytes to around 1 to 2 bytes. Columnar storage adds further compression for analytical engines.',
        '### Downsampling and retention',
        'Raw points at 10-second resolution are valuable for a few days; for last year\'s trends, hourly averages are enough. **Downsampling** (rollups) aggregates old data into coarser resolutions (min, max, avg, count, or sketches for percentiles), and **retention policies** delete raw data after a period. This keeps storage bounded and long-range queries fast.',
        '### Cardinality',
        'The main operational danger is **high cardinality**: putting user IDs, request IDs or unbounded values into labels creates millions of series, which explodes memory use for indexes. Keep labels to bounded dimensions and send per-request details to logs or traces instead.',
        '### Options',
        '**Prometheus** (pull-based scraping, local storage, PromQL) dominates infrastructure metrics, with Thanos, Cortex, Mimir or VictoriaMetrics for long-term, horizontally scalable storage. **InfluxDB** and **TimescaleDB** (a PostgreSQL extension with hypertables and continuous aggregates) are general time-series stores. Columnar OLAP engines such as **ClickHouse**, Apache Druid and Apache Pinot handle high-volume event analytics with fast aggregations.'
      ],
      points: [
        'Time-series workloads are append-heavy, time-ordered and queried by range and aggregate.',
        'Points are name, labels, timestamp and value; each unique name and label set is a series.',
        'Delta-of-delta and XOR encodings compress points to roughly 1-2 bytes each.',
        'Downsample old data into rollups and apply retention policies to bound storage.',
        'Avoid high-cardinality labels such as user or request IDs; they multiply series and memory.',
        'Prometheus suits infrastructure metrics; TimescaleDB, InfluxDB and ClickHouse suit broader time-series and event analytics.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Series and points', src: c`
http_requests_total{service="checkout", region="eu-west-1", status="500"}
  1765180800  10423
  1765180810  10431
  1765180820  10440
` },
        { lang: 'text', name: 'Delta-of-delta timestamps', src: c`
timestamps:  1000  1010  1020  1030  1041
deltas:            10    10    10    11
delta-of-delta:          0     0     1     → mostly zeros, encoded in ~1 bit each
` },
        { lang: 'sql', name: 'Continuous aggregate (TimescaleDB)', src: c`
CREATE MATERIALIZED VIEW cpu_hourly WITH (timescaledb.continuous) AS
SELECT time_bucket('1 hour', ts) AS hour, host, avg(cpu) AS avg_cpu, max(cpu) AS max_cpu
FROM cpu_metrics GROUP BY hour, host;

SELECT add_retention_policy('cpu_metrics', INTERVAL '14 days');   -- raw data kept 14 days
` },
        { lang: 'calc', name: 'Cardinality explosion', src: c`
labels: service(50) × endpoint(40) × status(8) = 16,000 series   ✓
add user_id (10M users)                         = 160 billion series ✗
` },
        { lang: 'text', name: 'PromQL', src: c`
histogram_quantile(0.99,
  sum by (le, service) (rate(http_request_duration_seconds_bucket[5m])))
` }
      ],
      tip: 'In a metrics or monitoring problem, mention compression, rollups and retention together, and warn about high-cardinality labels. Those three ideas cover most of the storage deep dive.',
      related: ['design-metrics-monitoring', 'flink', 'design-strava', 'big-data-structures']
    },
    {
      id: 'big-data-structures',
      title: 'Probabilistic Data Structures',
      short: 'Probabilistic structures',
      level: 3,
      tags: ['bloom filter', 'count-min sketch', 'hyperloglog', 'approximation', 'streaming'],
      summary: 'Compact structures that answer membership, frequency and cardinality questions about huge datasets using a tiny, fixed amount of memory, in exchange for a small, bounded error.',
      details: [
        'At very large scale, exact answers can be too expensive. Keeping every URL a crawler has seen, every distinct visitor to a site, or an exact count for every search term needs memory proportional to the data. Probabilistic data structures give answers that are slightly wrong in a known, controllable way, using kilobytes or megabytes instead of terabytes.',
        '### Bloom filter: "have I seen this?"',
        'A Bloom filter is a bit array of m bits and k hash functions. To add an item, set the k bits it hashes to. To test an item, check those k bits: if any is 0, the item was **definitely never added**; if all are 1, it was **probably** added (false positives are possible, false negatives are not). With about 10 bits per item and 7 hash functions the false-positive rate is about 1%. Uses: a crawler skipping URLs it has seen, a database skipping SSTables that cannot contain a key, checking usernames or malicious URLs before an expensive lookup. Standard Bloom filters do not support deletion; counting Bloom filters and cuckoo filters do.',
        '### Count-Min Sketch: "how often?"',
        'A Count-Min Sketch is a small two-dimensional array of counters, d rows by w columns, with one hash function per row. Each item increments one counter per row; its estimated count is the minimum across its d counters. Collisions can only inflate counters, so the estimate **never undercounts** and overcounts by at most a small fraction of the total stream with high probability. Paired with a small heap, it finds **heavy hitters** (top-K items) in a stream using fixed memory, as in trending searches or top videos.',
        '### HyperLogLog: "how many distinct?"',
        'HyperLogLog estimates the number of distinct items (cardinality) by hashing each item and tracking the longest run of leading zeros in hashes across many buckets. Rare long runs indicate many distinct items. Redis implements it in about 12 KB per key with a standard error of 0.81%, whether you count a thousand or a billion distinct items. HLLs can be **merged**, so daily sketches combine into weekly unique counts.',
        '### When to use them',
        'Use them when the exact answer is not required by the business, memory or network cost of the exact version is prohibitive, and the error is acceptable and explainable. Billing and money need exact counts; dashboards, trending lists and deduplication hints usually do not. Other members of the family include t-digest for percentiles and MinHash for set similarity.'
      ],
      points: [
        'Trade a small, bounded error for fixed, tiny memory on huge datasets or streams.',
        'Bloom filters answer membership: no false negatives, tunable false positives (about 1% at 10 bits per item).',
        'Count-Min Sketch estimates frequencies and never undercounts; with a heap it finds heavy hitters.',
        'HyperLogLog estimates distinct counts in about 12 KB (Redis, 0.81% error) and merges across time windows.',
        'Use them where approximate answers are acceptable, never for money or billing.'
      ],
      examples: [
        null,
        { lang: 'calc', name: 'Bloom filter sizing', src: c`
n = 1B URLs, target false-positive rate p = 1%
m = -n × ln(p) / (ln 2)²  ≈ 9.6 bits per item × 1B ≈ 1.2 GB   (vs ~100 GB of raw URLs)
k = (m / n) × ln 2        ≈ 7 hash functions
` },
        { lang: 'py', name: 'Count-Min Sketch', src: c`
class CountMin:
    def __init__(self, width=2000, depth=5):
        self.rows = [[0] * width for _ in range(depth)]

    def add(self, item, n=1):
        for i, row in enumerate(self.rows):
            row[hash_i(i, item) % len(row)] += n

    def estimate(self, item):
        return min(row[hash_i(i, item) % len(row)] for i, row in enumerate(self.rows))
` },
        { lang: 'redis', name: 'HyperLogLog unique visitors', src: c`
PFADD visitors:2026-12-07 user:42 user:99 user:42
PFADD visitors:2026-12-08 user:7 user:42
PFCOUNT visitors:2026-12-08                                  # ≈ 2
PFMERGE visitors:week49 visitors:2026-12-07 visitors:2026-12-08
PFCOUNT visitors:week49                                      # ≈ 3 distinct across both days
` },
        null
      ],
      tip: 'If an interviewer asks "how much memory does that take?" for a set of seen items or a distinct count, a Bloom filter or HyperLogLog with a quick size estimate is often the answer they are hoping for.',
      related: ['design-web-crawler', 'design-top-k', 'redis', 'database-indexing']
    },
    {
      id: 'change-data-capture',
      title: 'Change Data Capture',
      short: 'Change data capture',
      level: 3,
      tags: ['cdc', 'debezium', 'outbox', 'wal', 'event streaming'],
      summary: 'Stream every insert, update and delete from a database\'s transaction log to other systems in near real time. CDC keeps search indexes, caches, analytics stores and other services in sync without dual writes.',
      details: [
        'Many designs keep data in more than one place: the database is the source of truth, but Elasticsearch powers search, Redis caches hot reads, a warehouse runs analytics, and other services need to react to changes. Writing to all of them from application code (**dual writes**) is fragile: a crash between writes leaves them inconsistent, and concurrent writers can apply updates in different orders.',
        '### How CDC works',
        'Databases already record every committed change in an ordered log for replication and crash recovery: PostgreSQL\'s write-ahead log (WAL), MySQL\'s binlog, MongoDB\'s oplog. **Log-based CDC** reads that log, as a replica would, and turns each change into an event (before and after values, operation, table, transaction position). Because the log is the database\'s own commit order, events are complete and correctly ordered, and the application does not need to change. Alternatives such as triggers or polling an `updated_at` column add load and miss deletes or intermediate states.',
        '### Tooling',
        '**Debezium** is the common open-source CDC platform, usually running on Kafka Connect and publishing a Kafka topic per table, keyed by primary key so changes to one row stay in order. Cloud services offer built-in streams: **DynamoDB Streams**, MongoDB change streams, Cosmos DB change feed, and managed services such as AWS DMS.',
        '### Common uses',
        'Keeping a **search index** in sync with the database. **Invalidating or updating caches** when rows change. Feeding a **data warehouse or lake** continuously instead of nightly batch exports. Building **read models** and materialized views in other services. Combined with the **transactional outbox** pattern, CDC on the outbox table publishes domain events reliably: the event is committed in the same transaction as the state change, and CDC delivers it.',
        '### Things to plan for',
        'Delivery is typically at-least-once, so consumers must be idempotent (upserts keyed by primary key and version). New consumers need an **initial snapshot** of existing data before streaming changes. **Schema changes** must be handled, often with a schema registry. Logical replication slots in PostgreSQL retain WAL until the consumer confirms it, so a stalled CDC connector can fill the database\'s disk; monitor connector lag.'
      ],
      points: [
        'Avoid dual writes from application code; they diverge on crashes and races.',
        'Log-based CDC reads the WAL, binlog or oplog and emits ordered change events without application changes.',
        'Debezium on Kafka Connect, DynamoDB Streams and MongoDB change streams are common implementations.',
        'Uses: search index sync, cache invalidation, warehouse feeds, read models, and outbox-based event publishing.',
        'Plan for idempotent consumers, initial snapshots, schema evolution, and monitoring replication-slot lag.'
      ],
      examples: [
        { lang: 'text', name: 'Dual-write failure', src: c`
app: UPDATE products SET price = 9.99 ...   ✓ committed
app: PUT elasticsearch /products/42 ...      ✗ process crashed
→ search shows the old price indefinitely
` },
        { lang: 'json', name: 'Debezium change event (simplified)', src: c`
{
  "op": "u",
  "source": { "table": "products", "lsn": 2347718216 },
  "before": { "id": 42, "price": 12.50, "stock": 7 },
  "after":  { "id": 42, "price": 9.99,  "stock": 7 },
  "ts_ms": 1765180800123
}
` },
        { lang: 'json', name: 'Debezium Postgres connector (excerpt)', src: c`
{
  "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
  "database.hostname": "orders-db",
  "plugin.name": "pgoutput",
  "table.include.list": "public.orders,public.outbox",
  "topic.prefix": "shop",
  "snapshot.mode": "initial"
}
` },
        { lang: 'text', name: 'One log, many consumers', src: c`
Postgres WAL → Debezium → Kafka "shop.public.products"
                             ├─▶ search indexer → Elasticsearch
                             ├─▶ cache invalidator → Redis DEL product:{id}
                             └─▶ warehouse loader → data lake / BigQuery
` },
        { lang: 'py', name: 'Idempotent upsert consumer', src: c`
def apply(event):
    row = event["after"]
    es.index(index="products", id=row["id"], document=row,
             version=event["source"]["lsn"], version_type="external")   # older events are rejected
` }
      ],
      tip: 'When your design has a database plus a search index or cache that must stay in sync, say "CDC from the database log into Kafka" rather than "the service writes to both". It removes a whole class of consistency bugs, and interviewers notice.',
      related: ['kafka', 'elasticsearch', 'multi-step-processes', 'dynamodb']
    }
  ]
});
