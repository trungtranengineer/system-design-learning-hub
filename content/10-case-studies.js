DN.track({
  id: 'case-studies',
  title: 'Case Studies',
  stage: 'In the wild',
  blurb: 'How real companies applied these ideas in production, summarised from their own engineering posts: Discord\'s message storage, Figma\'s multiplayer editing, Slack\'s job queue, Shopify\'s inventory reservations, Spotify\'s data-lake point queries and Meta\'s ZippyDB gateway. Follow the source links for the full stories.',
  topics: [
    {
      id: 'case-discord-messages',
      title: 'Discord: Storing Trillions of Messages',
      short: 'Discord message storage',
      level: 3,
      tags: ['cassandra', 'scylladb', 'hot partitions', 'request coalescing', 'migration'],
      summary: 'Discord outgrew a 177-node Cassandra cluster because of hot partitions, garbage-collection pauses and heavy maintenance. It added a Rust data-service layer with request coalescing, then migrated trillions of messages to ScyllaDB on 72 nodes, cutting p99 read latency from 40-125 ms to about 15 ms.',
      details: [
        'Discord\'s 2023 post "How Discord Stores Trillions of Messages" (Bo Ingram) picks up where an earlier post left off. In 2017 the company had moved its messages from MongoDB to Cassandra, on 12 nodes. By early 2022 the messages cluster had grown to 177 Cassandra nodes holding trillions of messages, and it had become the team\'s most demanding system to operate.',
        '### The data model',
        'Messages were stored in a table partitioned by channel ID plus a static time **bucket**, with Snowflake IDs (which sort by creation time) as the clustering key. Reading a channel\'s recent history is a single-partition query, which suits a wide-column store well. The bucket keeps partitions from growing without bound as channels age.',
        '### What went wrong',
        'Traffic is very uneven. A large server\'s busy channel can receive vastly more reads than a small group chat, so the partitions for those channels became **hot partitions**: concurrent reads piled onto the same nodes, latency rose, and the slowness spread to queries that hit the same nodes. On top of that, Cassandra runs on the JVM, and **garbage-collection pauses** caused latency spikes. Compaction backlogs and a laborious procedure for taking nodes out of rotation for maintenance made operations painful.',
        '### Data services with request coalescing',
        'Before changing databases, Discord added an intermediary layer of **data services** written in Rust, sitting between its API monolith and the database clusters. Each service exposes roughly one gRPC endpoint per database query and contains no business logic. Its key feature is **request coalescing**: when many users request the same row at the same moment (everyone opening a busy channel after a big announcement), only one database query is issued and all waiting requests share the result. Requests are routed with **consistent hashing on channel ID**, so every request for a given channel reaches the same service instance, which makes coalescing effective.',
        '### Moving to ScyllaDB',
        'ScyllaDB is compatible with Cassandra\'s query language and data model but is written in C++ with a **shard-per-core** architecture and no garbage collector. Discord had already moved other databases to it, and switched the messages database in May 2022. The new cluster used **72 nodes** with 9 TB of disk each, compared with 177 Cassandra nodes averaging about 4 TB.',
        '### The migration',
        'A first estimate using Spark suggested the data copy would take about three months. The team instead wrote a migrator in Rust that read token ranges from Cassandra, checkpointed progress locally in SQLite, and wrote to ScyllaDB at up to **3.2 million messages per second**, bringing the estimate down to about nine days. The copy stalled at 99.9999% because the final token ranges contained huge numbers of uncompacted **tombstones** (deletion markers); compacting that range let the migration finish.',
        '### Results',
        'p99 latency for fetching historical messages dropped from **40-125 ms** on Cassandra to about **15 ms** on ScyllaDB, and p99 insert latency went from **5-70 ms** to a steady **5 ms**. The post also describes the system staying stable during traffic peaks that would previously have caused trouble.'
      ],
      points: [
        'Partitioning messages by channel plus a time bucket gives efficient history reads and bounded partitions, but uneven traffic still creates hot partitions.',
        'A thin data-service layer with request coalescing, routed by consistent hashing on channel ID, protects the database from bursts of identical reads.',
        'Replacing a JVM database with a C++ shard-per-core one (ScyllaDB) removed GC pauses and shrank the cluster from 177 to 72 nodes.',
        'A purpose-built Rust migrator with checkpointing turned a three-month estimate into about nine days; tombstones were the last obstacle.',
        'p99 read latency fell from 40-125 ms to about 15 ms, and inserts to a steady 5 ms.'
      ],
      examples: [
        { lang: 'cql', name: 'Messages table (shape described in the post)', src: c`
CREATE TABLE messages (
  channel_id  BIGINT,
  bucket      INT,          -- static time window
  message_id  BIGINT,       -- Snowflake: sorts by creation time
  author_id   BIGINT,
  content     TEXT,
  PRIMARY KEY ((channel_id, bucket), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);
` },
        { lang: 'py', name: 'Request coalescing (concept)', src: c`
inflight = {}

async def get_messages(channel_id, before):
    key = (channel_id, before)
    if key in inflight:
        return await inflight[key]          # share the in-flight query
    inflight[key] = asyncio.ensure_future(db.fetch(channel_id, before))
    try:
        return await inflight[key]
    finally:
        del inflight[key]
# routing: hash(channel_id) → the same data-service instance, so duplicates meet here
` },
        null,
        null,
        { lang: 'calc', name: 'Before and after (from the post)', src: c`
Nodes:            177 Cassandra → 72 ScyllaDB (9 TB each)
p99 history read: 40-125 ms     → ~15 ms
p99 insert:       5-70 ms       → ~5 ms
` }
      ],
      real: 'Discord\'s earlier 2017 post, "How Discord Stores Billions of Messages", explains the original move from MongoDB to Cassandra and the channel-plus-bucket data model.',
      tip: 'This is a strong story to tell when an interviewer asks about hot partitions: coalescing identical reads in a routing layer is a fix that works even before you change the database.',
      related: ['cassandra', 'sharding', 'scaling-reads', 'design-whatsapp']
    },
    {
      id: 'case-figma-multiplayer',
      title: 'Figma: Multiplayer Editing',
      short: 'Figma multiplayer',
      level: 3,
      tags: ['collaboration', 'crdt', 'websockets', 'last-writer-wins', 'fractional indexing'],
      summary: 'Figma built real-time collaborative design editing with a central server per document, a document modelled as objects with properties, and per-property last-writer-wins conflict resolution, inspired by CRDTs but simpler, because the server decides the order.',
      details: [
        'In "How Figma\'s multiplayer technology works" (Evan Wallace, October 2019), Figma explains how several designers can edit the same file at once. Its constraints differ from a text editor\'s: the document is a tree of shapes and frames with properties, not a sequence of characters, and that difference shaped every choice.',
        '### Architecture',
        'Clients are web pages that connect to Figma\'s servers over **WebSockets**. Each open multiplayer document gets its **own server process**, and every editor of that document connects to it. The server is the **central authority**: it receives changes from clients, decides their order, and broadcasts them to everyone else.',
        '### Why not operational transformation?',
        'OT is the classic technique for collaborative text editing, but the post describes it as overkill for Figma: it is complex, with many edge cases, and Figma is not a text editor. Instead, the team took inspiration from **CRDTs**, data structures whose concurrent updates merge deterministically. Because Figma has a central server, it does not need the full machinery that decentralised CRDTs require, so its system is CRDT-inspired rather than a true CRDT.',
        '### The data model and conflicts',
        'A Figma document is a tree of objects, similar to the HTML DOM. Each object has an ID and a set of properties, so the whole document is effectively `Map<ObjectID, Map<Property, Value>>`. Two users conflict only if they change the **same property of the same object** at the same time. Those conflicts are resolved by **last writer wins per property**, where "last" means last as received by the server, so no timestamps are needed. Changing different properties of the same object, or different objects, never conflicts.',
        '### Ordering children and creating objects',
        'The order of children within a parent uses **fractional indexing**: each child has a position that is a fraction between 0 and 1, and inserting between two siblings picks a fraction between theirs, so no other object needs to change. The parent link and position are stored together as a single property on the child. New object IDs embed a **unique client ID**, so a client can create objects (even offline) without colliding with IDs created elsewhere. If two concurrent reparenting operations would create a cycle, the server rejects the change, and clients temporarily hide affected objects until the server\'s answer arrives.',
        '### Offline, reconnect and undo',
        'When a client reconnects after being offline, it downloads a fresh copy of the document, reapplies its offline edits on top, and opens a new WebSocket. Undo in a multiplayer setting is tricky, because other people\'s changes are interleaved with yours. Figma modifies undo and redo history at the moment of each undo or redo, aiming for the property that undoing a series of changes and then redoing them leaves the document as it was. Data for deleted objects is kept in the deleting client\'s undo buffer rather than on the server.',
        '### Scaling the servers',
        'The post links to a separate article, "Rust in production at Figma", about scaling the multiplayer servers, which Figma rewrote in Rust for performance.'
      ],
      points: [
        'A dedicated server process per document is the single authority that orders all changes.',
        'Modelling the document as objects with properties confines conflicts to the same property of the same object.',
        'Per-property last-writer-wins, using the server\'s receive order, replaces OT\'s complexity for a non-text document.',
        'Fractional indexing orders children without rewriting siblings; client IDs inside object IDs avoid collisions offline.',
        'Reconnecting clients reload the document and reapply local edits; undo history is adjusted at undo time.'
      ],
      examples: [
        { lang: 'text', name: 'Server as the ordering authority', src: c`
client A ──┐                      ┌──▶ client B
client B ──┼──▶ document server ──┼──▶ client C
client C ──┘  (one per document,  └──▶ client A
               decides order)
` },
        { lang: 'json', name: 'Document as objects with properties', src: c`
{
  "1:4": { "type": "FRAME", "name": "Header", "parent": "0:1@0.5" },
  "1:7": { "type": "TEXT", "characters": "Sign up", "fill": "#0A7568", "parent": "1:4@0.25" }
}
` },
        { lang: 'text', name: 'Per-property last writer wins', src: c`
A sets 1:7.fill = "#FF0000"     B sets 1:7.fill = "#00AA00"     (concurrent)
server receives A then B → fill = "#00AA00" for everyone
A sets 1:7.fill, B sets 1:7.characters → both apply, no conflict
` },
        { lang: 'py', name: 'Fractional indexing (concept)', src: c`
def position_between(before, after):
    # siblings at 0.25 and 0.5 → insert at 0.375; nobody else moves
    return (before + after) / 2
` },
        null
      ],
      real: 'Figma\'s related posts "Realtime editing of ordered sequences" (fractional indexing) and "Rust in production at Figma" go deeper into child ordering and server performance.',
      tip: 'Use Figma as a counterpoint in a Google Docs interview: for structured documents, per-property last-writer-wins on a central server can replace operational transformation entirely.',
      related: ['design-google-docs', 'realtime-updates', 'consistent-hashing', 'cap-theorem']
    },
    {
      id: 'case-slack-job-queue',
      title: 'Slack: Scaling the Job Queue',
      short: 'Slack job queue',
      level: 3,
      tags: ['kafka', 'redis', 'job queue', 'backpressure', 'durability'],
      summary: 'Slack\'s Redis-based job queue locked up when a database slowdown filled Redis memory. Rather than replace Redis, Slack put Kafka in front of it, adding two small Go services, Kafkagate and JQRelay, so jobs are buffered durably on disk and fed into Redis at a safe rate.',
      details: [
        'In "Scaling Slack\'s Job Queue" (Saroj Yadav, Matthew Smillie, Mike Demmer and Tyler Johnson, December 2017), Slack describes the asynchronous job system behind actions such as message posting side effects, notifications and URL unfurling. On its busiest days the system processed more than 1.4 billion jobs, peaking at 33,000 jobs per second.',
        '### The original design',
        'Slack\'s PHP/Hack web application enqueued each job to a Redis host chosen by hashing. Pools of workers polled Redis, moved each job into an in-flight list while running it, and removed it when done. Redis made the system fast and simple.',
        '### The failure mode',
        'During an incident, contention in a database slowed job execution. Jobs kept arriving faster than workers finished them, so Redis filled up and hit its **memory limit**. Enqueues began to fail. Worse, dequeuing a job also needed a little free Redis memory (to move the job into the in-flight list), so the queue stayed **stuck even after the database recovered** and required manual intervention. An in-memory queue had no room to absorb a long backlog.',
        '### Kafka in front of Redis',
        'Slack considered replacing Redis but chose to keep the existing enqueue and dequeue interfaces and add **Kafka in front of Redis** as a durable, disk-backed buffer. Two new stateless services, both written in Go, connect the pieces. **Kafkagate** exposes a simple HTTP POST interface that accepts a topic, partition and payload from the web app and writes it to Kafka. It waits only for the partition leader\'s acknowledgement, deliberately favouring availability and low latency, and it prefers Kafka brokers in the caller\'s availability zone. **JQRelay** consumes each Kafka topic and writes the jobs into the corresponding Redis cluster for the existing workers. A Consul lock ensures exactly one relay per topic. It commits Kafka offsets only after a successful Redis write, retries indefinitely when Redis is unavailable, re-enqueues jobs that fail for job-specific reasons back to Kafka, and respects rate limits stored in Consul.',
        '### Why it works',
        'Kafka stores the backlog on disk and keeps it (two days of retention), so a slowdown downstream turns into growing consumer lag instead of failed enqueues. JQRelay controls how fast jobs enter Redis, so Redis memory stays bounded. Because offsets are committed only after a successful write, no job is lost if a relay crashes. The workers did not need to change.',
        '### Scale details',
        'The post reports a Kafka cluster of 16 brokers running Kafka 0.10.1.2, with 32 partitions per topic, replication factor 3 and two-day retention. The rollout covered 50 Redis clusters, giving 1,600 Kafka partitions (50 topics × 32).'
      ],
      points: [
        'An in-memory queue cannot absorb a long backlog; when Redis filled up, both enqueue and dequeue failed.',
        'Kafka in front of Redis adds a durable, disk-backed buffer while keeping the existing worker interfaces.',
        'Kafkagate (Go) gives the web app a simple HTTP write path into Kafka, favouring availability with leader-only acks.',
        'JQRelay (Go) feeds Redis at a controlled rate, commits offsets only after successful writes, and retries indefinitely.',
        'Downstream slowdowns become consumer lag instead of failures, and no jobs are lost when relays crash.'
      ],
      examples: [
        { lang: 'text', name: 'Before and after', src: c`
Before:  web app ──enqueue──▶ Redis ◀──poll── workers
After:   web app ──HTTP──▶ Kafkagate ──▶ Kafka (disk, 2-day retention)
                                           │
                                     JQRelay (one per topic, rate-limited)
                                           ▼
                                         Redis ◀──poll── workers (unchanged)
` },
        null,
        { lang: 'http', name: 'Kafkagate write path (shape described in the post)', src: c`
POST /enqueue      # illustrative path
{ "topic": "jobs-cluster-07", "partition": 12, "content": "<serialized job>" }
-> 200 once the partition leader acknowledges
` },
        { lang: 'py', name: 'Relay loop (concept)', src: c`
for msg in kafka_consumer:                     # one relay per topic (Consul lock)
    while True:
        try:
            redis_enqueue(msg.value)
            break
        except RedisUnavailable:
            sleep(backoff())                   # retry indefinitely; Kafka holds the backlog
    kafka_consumer.commit(msg)                 # only after Redis accepted the job
` },
        { lang: 'calc', name: 'Scale (from the post)', src: c`
Jobs: 1.4B on busiest days, peak 33K jobs/s
Kafka: 16 brokers, 32 partitions/topic, RF 3, 2-day retention
Redis clusters: 50 → 50 topics × 32 = 1,600 partitions
` }
      ],
      real: 'The same shape (a durable log in front of a fast in-memory system, drained at a controlled rate) appears in many designs: buffering writes before a database, or feeding a cache from change streams.',
      tip: 'Use this story when asked "what happens if the queue fills up?". It shows why durable, disk-backed buffering and backpressure matter more than raw speed.',
      related: ['kafka', 'message-queues', 'redis', 'scaling-writes']
    },
    {
      id: 'case-shopify-reservations',
      title: 'Shopify: Inventory Reservations in MySQL',
      short: 'Shopify reservations',
      level: 3,
      tags: ['contention', 'mysql', 'skip locked', 'transactions', 'oversell'],
      summary: 'Shopify moved inventory reservations out of Redis and into the same MySQL database as its inventory ledger, so reserving and claiming stock happen in real transactions. One row per sellable unit, claimed with `SELECT ... FOR UPDATE SKIP LOCKED`, avoids a single hot counter row. The real throughput ceiling turned out to be database connections, not queries.',
      details: [
        'In "We replaced Redis with MySQL for inventory reservations, and it scaled" (Emilie Noel, May 2026), Shopify describes how it protects merchants from overselling during checkout. The stakes are large: Shopify powers more than 14% of US ecommerce, and Black Friday 2025 peaked at a record $5.1M in sales per minute.',
        '### Two operations, two systems',
        'Oversell protection has two steps. **Reserve** puts a short hold on stock (several minutes) when a buyer starts paying. **Claim** permanently deducts the stock from the inventory ledger when payment succeeds. In the old design, reservations were counters in Redis (decrement to reserve, increment to release) while the ledger lived in MySQL. A claim had to update MySQL and clean up Redis, and those two writes could not be made atomic: depending on which happened first and what failed in between, Shopify could oversell or undersell. The Redis model also did not understand multiple stock locations, and it was one more cluster to run.',
        '### One row per sellable unit',
        'The new design keeps reservations in the ledger\'s MySQL database, so reserve and claim are ACID transactions. The obvious schema, one row per item with a quantity column, was tried and failed: every checkout for a popular item queued on the same row lock. Instead, each sellable unit is its own row. Reserving three units selects three rows with `SELECT ... FOR UPDATE SKIP LOCKED` and moves them in one transaction; concurrent buyers simply skip rows that someone else has locked rather than waiting for them.',
        '### A bounded pool',
        'Materialising every unit would create too many rows (50,000 units across 10 locations is already 500,000 rows), so each item and location combination has a pool capped at 1,000 unit rows, sized from observed peak reservation rates during flash sales. A replenishment process refills pools from the ledger. If a pool runs dry, the reserve path refills it inline under a lock, so only one transaction refills at a time; that reservation takes longer, but a buyer is never turned away while stock exists.',
        '### Locking details that mattered',
        'The first prototype used an auto-increment primary key, which cost two row locks per reservation (secondary index plus clustered index). A composite primary key of shop, inventory item, inventory group and ID brought it down to one. These transactions run at **READ COMMITTED** instead of MySQL\'s default REPEATABLE READ, to avoid gap locks that blocked replenishment and caused deadlocks; it is the first non-default isolation level in Shopify\'s codebase. Reserve and claim also touch tables in a consistent order to remove a lock cycle, and multi-item carts fetch all their units in one round trip with `UNION ALL`.',
        '### The bottleneck was connections',
        'Load testing showed that the limit was not CPU or query speed but **connection exhaustion**: other checkout code held database connections too long, and reservations were the first to run out. Shopify tagged each query with its business process in a SQL comment and aggregated connection hold time per caller in ProxySQL, then cleaned up the checkout path. That work removed 50% of reads and 33% of transactions on the primary database. During high-volume flash sales afterwards, writer CPU stayed under 50% and reader CPU under 16%.',
        '### Rolling it out',
        'The migration ran in shadow mode first (writing to both Redis and MySQL, with Redis still the source of truth), then behind a kill switch, then cut over gradually pod by pod. The post does not describe how expired holds are released, so check the original before assuming a mechanism.'
      ],
      points: [
        'Reservations and the ledger in separate systems cannot commit atomically; moving both into one database made reserve and claim ACID.',
        'A single quantity row per item becomes a lock hotspot; one row per unit with SKIP LOCKED lets concurrent buyers take different rows.',
        'A bounded pool of 1,000 unit rows per item and location, refilled from the ledger, keeps row counts manageable.',
        'A composite primary key (one lock per row), READ COMMITTED isolation and consistent lock ordering removed extra locks and deadlocks.',
        'The real ceiling was connection exhaustion; per-caller attribution and a checkout cleanup cut primary reads by 50% and transactions by 33%.',
        'Shadow writes, a kill switch and a gradual cutover made the migration safe.'
      ],
      examples: [
        { lang: 'text', name: 'Why the old design could not be atomic', src: c`
Claim = UPDATE MySQL ledger  +  INCR/DEL Redis reservation
crash between the two  →  stock counted twice (oversell) or never released (undersell)
` },
        { lang: 'sql', name: 'Per-unit rows with SKIP LOCKED (illustrative)', src: c`
START TRANSACTION;
SELECT id FROM sellable_units
WHERE shop_id = ? AND inventory_item_id = ? AND inventory_group_id = ?
LIMIT 3
FOR UPDATE SKIP LOCKED;            -- other buyers skip these rows instead of waiting
-- move the 3 rows into the reservation table, then:
COMMIT;
` },
        { lang: 'calc', name: 'Why the pool is bounded', src: c`
Unbounded: 50,000 units × 10 locations = 500,000 rows for one product
Bounded:   up to 1,000 rows per item/location, refilled from the ledger
` },
        null,
        { lang: 'calc', name: 'Reported results', src: c`
Checkout cleanup on the primary DB: −50% reads, −33% transactions
Flash sales after the change:      writer CPU < 50%, reader CPU < 16%
` },
        null
      ],
      real: 'The post credits 37signals\' database-backed Solid Queue as inspiration for using SKIP LOCKED to spread work across rows.',
      tip: 'This is a strong counterexample when someone reaches for Redis by reflex: when the source of truth is a relational database, keeping contended state in the same transaction can beat a faster but separate store.',
      related: ['dealing-with-contention', 'design-flash-sale', 'design-ticketmaster', 'postgresql']
    },
    {
      id: 'case-spotify-data-lake',
      title: 'Spotify: Point Queries on the Data Lake',
      short: 'Spotify data lake',
      level: 4,
      tags: ['data lake', 'parquet', 'indexing', 'bloom filters', 'object storage'],
      summary: 'Spotify describes how to answer online "give me this one user\'s data" lookups directly from Parquet files in its data lake, instead of copying data into an expensive key-value store, by pruning files with partitioning and Bloom filters and adding an external index (RAP) that maps keys to exact byte ranges.',
      details: [
        'In "Indexing the Data Lake for Online Point Queries" (Will Edwards, July 2026), Spotify looks at a common tension. Its data lake on Google Cloud Storage holds exabytes, while the data that must be served online lives in Bigtable, which holds petabytes and is priced per gigabyte. Copying data into Bigtable just to answer occasional lookups for one user means rationing what can be served online.',
        '### Why point queries on a lake are slow',
        'Query engines such as Trino or BigQuery add seconds of planning and scheduling even for a single-row lookup. Object storage requests take roughly 30 to 100 ms each on GCS (newer low-latency tiers offer single-digit milliseconds). And Parquet needs a chain of dependent reads per file: the footer, then row-group metadata, then the key column, then page indexes, before reaching the data. Finding one user\'s rows across a summer of daily output, at 1,000 files per day for about 90 days, means about 90,000 candidate files.',
        '### Prune files first',
        'Two familiar techniques cut the candidates. **Partitioning by a key hash** (for example 1,000 buckets per day) means only one bucket per day can contain a given user, which takes 90,000 files down to about 90. **Bloom filters** on each file\'s user-ID column, cached in a metadata store, rule out most of the rest, down to about 12 files that may actually contain the user.',
        '### RAP: an external index into Parquet',
        'Within the remaining files, Spotify\'s **Random Access Parquet (RAP)** index removes the dependent-read chain. It is an index stored outside the Parquet files that maps each key to the files (by ordinal) and row numbers where it appears, built by reading footers and page locations and scanning key columns, so it works on existing files. Each pipeline run appends a new index fragment, and old fragments are never modified. A lookup goes from the index to row numbers, resolves those to page byte ranges using cached file metadata, and issues the ranged reads in parallel. As a rule of thumb, terabytes of data need gigabytes of index, and petabytes need terabytes.',
        '### Writing files that are cheap to read',
        'On unmodified files, a lookup still reads the whole page containing the row, which can be about 4 MB to extract about 100 bytes. Pipelines that control their output can do much better: sort or bucket rows by key, group each key\'s data into one row with nested columns, use coarser partitions (weekly instead of daily), flush a Parquet page at every key boundary so the index can point at exactly one page (about 20 bytes of overhead per boundary), and pad to storage block boundaries. The index can also act as a **covering index**, storing small values or precomputed aggregates (such as an event count) in the index entry so no storage read is needed at all.',
        '### Trade-offs and limits',
        'Secondary indexes over the same entries can be added in the serving layer without rewriting data, though they are never as cheap as the primary key lookup. The post explains the design and reasons about costs, but it does not report production latency, cost savings or adoption figures, so treat its conclusion (a point query costs about one cloud storage read) as a design goal rather than a measured result.'
      ],
      points: [
        'Copying lake data into a per-GB online store just to serve lookups is costly; serving point queries from the lake itself is the alternative.',
        'Query-engine planning, object-storage latency and Parquet\'s chain of dependent reads all make naive point lookups slow.',
        'Hash partitioning by key and cached per-file Bloom filters cut about 90,000 candidate files to about 12.',
        'The RAP index maps keys to files and row numbers, so a lookup becomes a few parallel ranged reads; fragments are append-only.',
        'Writers can sort by key, co-group rows, align pages to key boundaries and store small values in the index to make reads cheaper.',
        'The post gives design reasoning and cost estimates, not measured production results.'
      ],
      examples: [
        null,
        { lang: 'calc', name: 'Candidate files for one user', src: c`
1,000 files/day × ~90 days        ≈ 90,000 files
hash(user) % 1,000 buckets         ≈ 90 files     (one bucket per day)
cached Bloom filters per file      ≈ 12 files
RAP index                          → exact byte ranges in those files
` },
        { lang: 'text', name: 'Lookup path', src: c`
key → RAP index → (file ordinal, row numbers)
    → cached file metadata → page byte ranges
    → parallel ranged GETs on object storage → decode only those pages
` },
        null,
        { lang: 'text', name: 'Index sizing rule of thumb (from the post)', src: c`
terabytes of data  →  gigabytes of index
petabytes of data  →  terabytes of index
` },
        null
      ],
      real: 'The same idea, a small index that points into large immutable files, is how LSM trees use SSTable indexes and Bloom filters, applied here at data-lake scale.',
      tip: 'Use this when an interviewer asks how to serve rare per-user lookups (for example a data export or a "year in review") over huge historical data without duplicating it into an online database.',
      related: ['big-data-structures', 'object-storage', 'database-indexing', 'sharding']
    },
    {
      id: 'case-meta-zgateway',
      title: 'Meta: A Gateway in Front of ZippyDB',
      short: 'Meta ZGateway',
      level: 4,
      tags: ['proxy', 'connection pooling', 'batching', 'request coalescing', 'admission control'],
      summary: 'Meta put a stateless regional proxy tier, ZGateway, between more than a million client hosts and its ZippyDB key-value store. It multiplexes connections, batches and coalesces requests, caches reads, and isolates noisy tenants, and now carries about 40% of ZippyDB traffic at more than a billion operations per second.',
      details: [
        'In "ZGateway: Learnings from Putting a Proxy in Front of ZippyDB" (Rittik Banik and Yunhao Cao, September 2026), Meta explains why it stopped letting every client talk to every database host directly. ZippyDB is Meta\'s most widely used key-value store, serving billions of operations per second for product metadata, counters and configuration, and its clients run on more than a million hosts owned by hundreds of teams.',
        '### The problem with direct access',
        'With a thick client library on every host, a typical client held tens of thousands of outbound connections, and a typical database host accepted tens of thousands of inbound ones; a single client could touch tens of thousands of shards spread across hundreds of thousands of hosts. Each connection costs memory, CPU and a file descriptor on both ends, mostly while idle. In one incident a routing bug made every client open a connection per shard: database hosts hit their file-descriptor limits and the fleet fell into a reboot loop. Fixing this in client libraries was slow, because client fleets and the database fleet are deployed on different schedules.',
        '### What the gateway does',
        'ZGateway is a stateless regional tier that runs the existing C++ client internally. A request passes through TLS termination, access-control checks, per-tenant admission control, validation, shard resolution, a cache check, then batching and coalescing before being routed to database replicas. **Connection multiplexing**: clients connect only to gateways in their region, and each gateway host keeps a shared set of backend connections used by many clients. **Batching**: a shared batcher groups requests for the same destination shard into one backend call, flushing on a short linger window, a size limit or a request-count cap, with an in-flight cap that rejects new work when the backend is slow. **Coalescing**: concurrent requests for the same key, even from different clients, are fetched once and the result fanned out, which a client-side batcher cannot do.',
        '### Caching and isolation',
        'A caching tier, with keys spread across hosts by consistent hashing, uses a per-key fill lock so one backend fetch serves a thundering herd, and a change-data-capture stream of writes invalidates or refills entries within a bounded-staleness contract. **Admission control** gives each tenant (use case plus priority) its own bucket, drained round-robin, so one tenant\'s flood fills only its own bucket; an AIMD controller adapts concurrency to CPU, and a memory guard prevents out-of-memory crashes. A control-plane balancer adjusts weighted consistent-hashing weights from per-host CPU, with damping so traffic does not reshuffle constantly.',
        '### Rolling it out',
        'Routing through the gateway is controlled by client-side configuration flags scoped per service and shard prefix, with a percentage ramp, region filters and a global kill switch, so services migrate without client code changes. Transaction bookkeeping that used to live in the client was moved onto the gateway in nine phases.',
        '### Results',
        'ZGateway handles more than **1 billion operations per second**, about **40%** of all ZippyDB traffic (projected to pass 60%), for about **6%** added compute on an average use case. In a deliberate overload test above 90% CPU with about 1,350 active tenant buckets, only the 6 noisy tenants were shed; the rest executed 99.9% of requests with no rejections, and goodput held around 97 to 98%, with the protection machinery costing about 8% of CPU. The post also models connection savings with round illustrative numbers (per-host connections down about 97 to 98%, total persistent connections down about 19x); those are estimates from a model, not production measurements.'
      ],
      points: [
        'Direct client-to-database connections grow with the client population; at Meta\'s scale idle connections and file descriptors became a reliability risk.',
        'A stateless regional proxy multiplexes many clients over shared backend connections and can be changed without redeploying clients.',
        'Batching by destination shard and coalescing identical keys across clients cut backend calls in ways client libraries cannot.',
        'A cache with per-key fill locks and CDC-based invalidation absorbs thundering herds with bounded staleness.',
        'Per-tenant buckets with round-robin draining shed only noisy tenants under overload.',
        'Config-driven, percentage-based rollout with a kill switch made the migration reversible.'
      ],
      examples: [
        { lang: 'text', name: 'Fan-in before and after', src: c`
Before: every client host ──▶ thousands of DB hosts (tens of thousands of connections each)
After:  client hosts ──▶ regional ZGateway hosts ══(shared, multiplexed)══▶ DB hosts
` },
        null,
        { lang: 'py', name: 'Batching by destination shard (concept)', src: c`
def submit(req):
    batch = batches[(req.use_case, shard_of(req.key))]
    batch.add(req)
    if batch.size >= MAX_SIZE or batch.count >= MAX_REQUESTS:
        flush(batch)                    # one backend RPC for many callers
# a timer also flushes each batch after a short linger window
` },
        null,
        { lang: 'calc', name: 'Overload test (from the post)', src: c`
CPU > 90%, ~1,350 tenant buckets
Shedding: 6 noisy tenants only
Everyone else: 99.9% executed, zero rejections; goodput ≈ 97-98%
Cost of the protection machinery ≈ 8% CPU
` },
        null
      ],
      real: 'Discord\'s data services do a similar job for its message store: a routing layer between application and database that coalesces identical reads (see the Discord case study).',
      tip: 'When a design has a huge, varied client population hitting one shared store, propose a proxy tier and name what it buys you: connection multiplexing, batching, coalescing, caching and per-tenant admission control.',
      related: ['case-discord-messages', 'caching', 'design-rate-limiter', 'consistent-hashing']
    }
  ]
});
