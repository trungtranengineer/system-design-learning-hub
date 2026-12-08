DN.track({
  id: 'patterns',
  title: 'Common Patterns',
  stage: 'Patterns',
  blurb: 'Seven problems that recur across nearly every design: pushing real-time updates, handling contention, coordinating multi-step processes, scaling reads, scaling writes, moving large files, and running long tasks. Learn them once and reuse them everywhere.',
  topics: [
    {
      id: 'realtime-updates',
      title: 'Real-time Updates',
      short: 'Real-time updates',
      level: 2,
      tags: ['websockets', 'sse', 'long polling', 'pub/sub', 'presence'],
      summary: 'Deliver changes to clients within a second or so: chat messages, live scores, ride locations, collaborative edits. Choose the client protocol, then solve the harder server problem of routing each update to the right open connection.',
      details: [
        'Real-time features have two halves. The **client half** is how updates travel from a server to a device: polling, long polling, Server-Sent Events, WebSockets, or WebRTC. The **server half** is how an update produced anywhere in your backend reaches whichever server is holding the recipient\'s connection. Candidates often stop after choosing WebSockets, but the second half is where the design work is.',
        '### Client protocols',
        '**Short polling** asks every N seconds. It is trivial to build and works everywhere, but wastes requests and adds up to N seconds of delay. It is fine when a few seconds of lag is acceptable. **Long polling** holds each request open until there is news or a timeout, then the client immediately asks again: near-real-time over plain HTTP. **Server-Sent Events (SSE)** stream events over one long-lived HTTP response, one-way from server to client, with automatic reconnection and resume via `Last-Event-ID`; ideal for feeds, notifications, live comments and streaming LLM tokens. **WebSockets** give a persistent, bidirectional channel, needed when clients also send frequent messages (chat, games, collaborative editing). **WebRTC** connects clients peer to peer for audio, video and very low-latency data.',
        '### Server side: stateful connections',
        'A WebSocket or SSE connection is pinned to one server process. With millions of users you have thousands of connection servers, and an update for user 42 must reach the server holding user 42\'s socket. Common designs: **Pub/sub fan-out**: each connection server subscribes to channels for its connected users (Redis Pub/Sub, NATS, or Kafka for durable streams); producers publish to the channel and only the subscribed servers receive it. **Connection registry**: store `user -> server` in Redis when a client connects, and send updates directly to that server. **Consistent hashing**: route users (or rooms, documents) to servers deterministically, so the server owning a key is computable; this also lets a single server keep all state for a document or game.',
        '### Operating connection servers',
        'Use layer 4 load balancers or WebSocket-aware layer 7 balancers, and keep connection servers thin: they authenticate, track subscriptions and forward messages, while business logic lives elsewhere. Clients must reconnect with backoff and jitter, then catch up on missed updates by fetching everything after their last seen message ID or offset; real-time delivery is a best-effort fast path over a durable store. During deploys, drain connections gradually to avoid a reconnect storm.',
        '### Presence and offline users',
        '**Presence** ("online now") is usually a heartbeat that refreshes a key with a short TTL. When the recipient has no open connection, store the update and send a **push notification** through APNs or FCM.'
      ],
      points: [
        'Polling is simple but laggy; long polling and SSE give server push over HTTP; WebSockets are bidirectional; WebRTC is peer to peer.',
        'SSE is often enough for one-way streams (feeds, comments, notifications, token streaming) and reconnects automatically.',
        'The hard part is routing: use pub/sub channels, a user-to-server registry, or consistent hashing to reach the right connection.',
        'Treat real-time delivery as a fast path over a durable store; clients reconnect with backoff and fetch missed updates.',
        'Keep connection servers thin, behind L4 or WebSocket-aware balancers, and drain them gradually on deploys.',
        'Track presence with heartbeats and TTL keys; fall back to push notifications for offline users.'
      ],
      examples: [
        null,
        { lang: 'http', name: 'SSE stream with resume', src: c`
GET /live/posts/123/comments
Accept: text/event-stream
Last-Event-ID: 98121

HTTP/1.1 200 OK
Content-Type: text/event-stream

id: 98122
data: {"user":"ana","text":"great point"}

id: 98123
data: {"user":"li","text":"agreed"}
` },
        { lang: 'py', name: 'Pub/sub fan-out on connection servers', src: c`
# On connect (connection server)
redis.subscribe(f"user:{user_id}", handler=lambda msg: socket.send(msg))

# Anywhere in the backend
def notify(user_id, payload):
    redis.publish(f"user:{user_id}", json.dumps(payload))   # only servers subscribed to this user get it
` },
        { lang: 'py', name: 'Reconnect and catch up', src: c`
def on_reconnect(conn, last_seen_id):
    missed = db.query("SELECT * FROM messages WHERE chat_id = %s AND id > %s ORDER BY id",
                      conn.chat_id, last_seen_id)
    for m in missed:
        conn.send(m)            # durable store fills the gap; live stream continues after
` },
        null,
        { lang: 'redis', name: 'Presence heartbeat', src: c`
SET presence:user:42 online EX 30     # client heartbeats every 10-15 s
EXISTS presence:user:42               # 1 = online, 0 = offline → send push notification
` }
      ],
      tip: 'Say both halves explicitly: "clients hold WebSocket connections to a fleet of gateway servers; when a message is written, we publish it to a Redis channel per chat, and the gateways subscribed to that chat push it to their clients."',
      warn: 'Redis Pub/Sub does not store messages: a subscriber that is disconnected misses them. Always pair it with a durable store or a log (Kafka, Redis Streams) that clients can catch up from.',
      related: ['networking-essentials', 'design-whatsapp', 'design-live-comments', 'design-uber']
    },
    {
      id: 'dealing-with-contention',
      title: 'Dealing with Contention',
      short: 'Contention',
      level: 3,
      tags: ['locking', 'optimistic concurrency', 'reservations', 'double booking', 'transactions'],
      summary: 'When many users compete for the same scarce thing (a seat, the last item, a username, an auction lead), you need concurrency control so that exactly one wins. Pick from atomic updates, pessimistic locks, optimistic concurrency, time-limited holds and queues.',
      details: [
        'Contention bugs come from the read-then-write race: two requests both read "seat available", both write "seat booked", and the seat is sold twice. Fixing it means making the check and the update a single atomic step, or serialising the competing requests.',
        '### Within one database (the preferred place)',
        'If the contested data lives in one relational database, use its guarantees. **Atomic conditional update**: `UPDATE seats SET status = \'booked\' WHERE id = 7 AND status = \'available\'`, then check the affected row count. It is simple, needs no explicit locks, and is usually the best first answer. **Pessimistic locking**: `SELECT ... FOR UPDATE` locks the rows inside a transaction so competitors wait, which is useful when the decision needs several reads. Keep these transactions short. **Optimistic concurrency**: add a `version` column, read it, and update with `WHERE version = :read_version`; if zero rows change, someone else won, so retry or report a conflict. It works well when conflicts are rare. **Isolation levels**: Serializable isolation lets the database detect conflicts for you, at the cost of retries.',
        '### Holds and reservations',
        'Some flows take minutes: a buyer picks a seat, then enters payment details. Holding a database lock that long is not acceptable. Instead, create a **time-limited hold**: mark the seat `reserved` with `reserved_until = now() + 10 minutes`, or put a key with a TTL in Redis. Other buyers see it as unavailable. Payment success converts the hold into a booking; expiry releases it automatically, through a TTL, a background sweeper, or by treating expired holds as available in queries.',
        '### When data is spread out',
        'If the competing writes span services or shards, you lose single-database atomicity. Options: route all requests for one contested key to a **single writer** (a partition or actor that processes them in order, for example a Kafka partition keyed by auction ID); use a **distributed lock** with fencing tokens; use **two-phase commit** when all participants support it and you can accept blocking; or use a **saga** that compensates when a later step fails. Each step up adds latency and failure modes, so try to keep contested data together.',
        '### Extreme contention',
        'For a flash sale or a superstar concert, thousands of requests per second hit the same few rows. Even correct locking collapses into lock waits and timeouts. Shape the demand before it reaches the database: a **virtual waiting room** that admits users in batches, pre-sliced inventory tokens in Redis (`DECR` of a stock counter, which is atomic), or a queue that serialises purchase attempts per item.'
      ],
      points: [
        'The core bug is read-then-write; make check and update one atomic step or serialise competitors.',
        'Prefer an atomic conditional UPDATE and check the row count; it is simple and lock-free.',
        'Use FOR UPDATE for multi-read decisions in short transactions, and version columns for optimistic concurrency when conflicts are rare.',
        'For multi-minute flows, use time-limited holds (status plus expiry, or a Redis TTL) instead of long locks.',
        'Across services or shards, use a single writer per key, fenced distributed locks, 2PC or sagas, and keep contested data together where possible.',
        'For extreme demand, shape traffic first: waiting rooms, atomic stock counters, per-item queues.'
      ],
      examples: [
        { lang: 'text', name: 'The race', src: c`
T1: SELECT status FROM seats WHERE id = 7   → 'available'
T2: SELECT status FROM seats WHERE id = 7   → 'available'
T1: UPDATE seats SET status = 'booked' ...  → ok
T2: UPDATE seats SET status = 'booked' ...  → ok   ✗ double booked
` },
        { lang: 'sql', name: 'Atomic conditional update', src: c`
UPDATE seats
SET status = 'booked', user_id = $1
WHERE id = $2 AND status = 'available';
-- rows affected = 1 → you won; 0 → someone else did
` },
        { lang: 'sql', name: 'Optimistic concurrency', src: c`
SELECT quantity, version FROM inventory WHERE sku = 'sku-1';      -- 5, v12
UPDATE inventory SET quantity = 4, version = 13
WHERE sku = 'sku-1' AND version = 12;                            -- 0 rows → retry
` },
        { lang: 'sql', name: 'Time-limited hold', src: c`
UPDATE seats
SET status = 'reserved', user_id = $1, reserved_until = now() + INTERVAL '10 minutes'
WHERE id = $2
  AND (status = 'available' OR (status = 'reserved' AND reserved_until < now()));
` },
        { lang: 'text', name: 'Single writer per key', src: c`
bids → Kafka topic "bids" keyed by auction_id
partition 17 consumer processes auction a_981's bids strictly in order
→ "is this bid higher than the current max?" needs no lock
` },
        { lang: 'redis', name: 'Atomic stock counter', src: c`
SET stock:sku-1 1000
DECR stock:sku-1        # returns 999 ... 0, then -1 → sold out, INCR back and reject
` }
      ],
      tip: 'Start your contention deep dive with the simplest correct answer (a conditional update or a row lock in one database), then add holds or queues only as the requirements demand. Jumping to distributed locks first is a common mistake.',
      warn: 'A Redis lock alone is not a correctness guarantee: a paused process can lose its lock and keep writing. If double booking is unacceptable, enforce it in the database too (a unique constraint or a conditional update).',
      related: ['design-ticketmaster', 'design-online-auction', 'design-flash-sale', 'postgresql']
    },
    {
      id: 'multi-step-processes',
      title: 'Multi-step Processes',
      short: 'Multi-step processes',
      level: 3,
      tags: ['saga', 'orchestration', 'choreography', 'outbox', 'workflow'],
      summary: 'Business operations that span several services and can fail halfway, such as checkout, onboarding or ride completion. Coordinate them with an orchestrator or with events, compensate for partial failures, and never lose a step.',
      details: [
        'A checkout might reserve inventory, charge the card, create a shipment and send a confirmation, each in a different service with its own database. There is no single transaction around all of them, and any step can fail, time out, or succeed without the caller hearing back. The design question is how to make the whole process complete or cleanly undo itself.',
        '### Orchestration vs choreography',
        'In **orchestration**, one component (an orchestrator service, a state machine in a database, or a workflow engine) calls each step in turn and decides what happens next. The flow is explicit and easy to monitor, and the orchestrator is the obvious place for retries and timeouts. In **choreography**, each service reacts to events and emits its own: `OrderPlaced` makes the payment service charge and emit `PaymentSucceeded`, which makes the warehouse ship. There is less central coupling, but the overall flow is implicit and harder to trace and change. Orchestration is usually the clearer interview answer for anything beyond two or three steps.',
        '### Sagas and compensation',
        'A **saga** is a sequence of local transactions, each with a **compensating action** that semantically undoes it: release the inventory, refund the charge, cancel the shipment. If step 3 fails, run the compensations for steps 2 and 1. Compensations are business operations, not rollbacks; a sent email cannot be unsent, so you send a correction instead. Order steps so that hard-to-undo actions (charging money, shipping) come last.',
        '### Making each step reliable',
        'Every step must be **idempotent**, because retries and redeliveries will happen. When a service updates its database and must also publish an event, do not do two separate writes, since a crash between them loses the event. Use the **transactional outbox**: write the event into an `outbox` table in the same transaction as the state change, and have a relay (a poller or CDC) publish outbox rows to the broker.',
        '### Durable execution',
        'Hand-built orchestrators need persistent state, timers, retries with backoff and recovery after crashes. **Workflow engines** such as Temporal, AWS Step Functions or Azure Durable Functions provide these as a platform: you write the process as code or a state machine and the engine persists progress. For long-running processes with human steps or many failure paths, this is often the strongest answer.'
      ],
      points: [
        'Multi-service processes cannot use one database transaction; design for partial failure from the start.',
        'Orchestration makes the flow explicit in one place; choreography uses events and keeps services decoupled but hides the flow.',
        'Sagas pair each step with a compensating action and run compensations in reverse on failure; put irreversible steps last.',
        'Make every step idempotent, and use a transactional outbox so state changes and events never diverge.',
        'Workflow engines (Temporal, Step Functions) provide durable state, timers and retries for complex or long-running processes.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Orchestration vs choreography', src: c`
Orchestration:  Checkout orchestrator → reserve stock → charge card → create shipment → email
Choreography:   OrderPlaced → (payments) PaymentSucceeded → (warehouse) Shipped → (email) sent
` },
        { lang: 'text', name: 'Saga with compensation', src: c`
1. reserve_stock     ✓      compensation: release_stock
2. charge_card       ✓      compensation: refund
3. create_shipment   ✗ (carrier API down after retries)
→ run: refund, release_stock → order status = 'cancelled', notify customer
` },
        { lang: 'sql', name: 'Transactional outbox', src: c`
BEGIN;
UPDATE orders SET status = 'paid' WHERE id = 981;
INSERT INTO outbox (id, aggregate_id, type, payload)
VALUES (gen_random_uuid(), 981, 'OrderPaid', '{"orderId":981,"amount":4999}');
COMMIT;
-- relay: SELECT ... FROM outbox WHERE published = false → publish to Kafka → mark published
` },
        { lang: 'json', name: 'Step Functions state machine (excerpt)', src: c`
{
  "StartAt": "ChargeCard",
  "States": {
    "ChargeCard": { "Type": "Task", "Resource": "arn:aws:lambda:...:charge",
      "Retry": [{ "ErrorEquals": ["States.Timeout"], "MaxAttempts": 3, "BackoffRate": 2 }],
      "Catch": [{ "ErrorEquals": ["States.ALL"], "Next": "ReleaseStock" }],
      "Next": "CreateShipment" },
    "CreateShipment": { "Type": "Task", "Resource": "arn:aws:lambda:...:ship", "End": true },
    "ReleaseStock": { "Type": "Task", "Resource": "arn:aws:lambda:...:release", "End": true }
  }
}
` }
      ],
      tip: 'In a deep dive, walk through the failure of each step: "if the charge succeeds but the shipment call times out, the orchestrator retries with the same idempotency key; after N failures it refunds and releases the stock."',
      related: ['temporal', 'message-queues', 'design-payment-system', 'change-data-capture']
    },
    {
      id: 'scaling-reads',
      title: 'Scaling Reads',
      short: 'Scaling reads',
      level: 2,
      tags: ['caching', 'read replicas', 'cdn', 'denormalization', 'hot keys'],
      summary: 'Most systems read far more than they write. Scale reads in layers: make each query cheap, then add replicas, then caches and CDNs, then precompute results, while handling hot keys and stale data deliberately.',
      details: [
        'Read-to-write ratios of 10:1 or 100:1 are normal for product systems: a post is written once and viewed thousands of times. When reads become the bottleneck, apply fixes in increasing order of complexity, and stop when the requirement is met.',
        '### 1. Make the query cheap',
        'Before adding infrastructure, check the database. Add the right **indexes** (composite and covering), avoid N+1 query patterns, select only the needed columns, and **denormalise** where a join on every read is too expensive (store `like_count` on the post rather than counting rows each time). Scale the instance **vertically**; a larger machine with enough RAM to hold the working set solves many read problems.',
        '### 2. Read replicas',
        'Replicas copy the primary\'s data and serve reads, multiplying read capacity roughly linearly. Route reads to replicas and writes to the primary, and handle **replication lag** for flows where users must see their own changes.',
        '### 3. Caches and CDNs',
        'An application cache (Redis) in front of the database absorbs repeated reads of the same data at sub-millisecond latency; with high hit rates it can remove most of the database load. A **CDN** serves static and public cacheable content near users. Decide TTLs and invalidation per data type.',
        '### 4. Precompute',
        'If a read requires heavy computation (a home feed, a leaderboard, a dashboard aggregate), compute it ahead of time and store the result: **materialized views**, precomputed feeds per user, search indexes, or rollup tables updated by a stream processor. Reads become simple key lookups, at the cost of extra writes and eventual consistency.',
        '### Hot keys and stampedes',
        'Popularity is skewed: one celebrity profile or viral post can receive a large share of all traffic and saturate a single cache shard. Mitigations: replicate hot keys across several cache nodes (`post:123#0..9`) and read a random copy, add a small in-process cache with a TTL of a second or two in front of the shared cache, and use **request coalescing** so that only one request per key goes to the backend on a miss while the others wait for its result.'
      ],
      points: [
        'Fix the query first: indexes, denormalised counts, avoiding N+1, and vertical scaling.',
        'Read replicas multiply read capacity; handle replication lag for read-your-writes flows.',
        'A Redis cache and a CDN absorb repeated reads; choose TTLs and invalidation per data type.',
        'Precompute expensive reads (feeds, leaderboards, aggregates) into materialized views or read models.',
        'Handle hot keys with key replication and small local caches, and stampedes with request coalescing.'
      ],
      examples: [
        { lang: 'sql', name: 'Denormalised counter', src: c`
-- Instead of COUNT(*) over likes on every view:
UPDATE posts SET like_count = like_count + 1 WHERE id = $1;
SELECT id, text, like_count FROM posts WHERE id = $1;      -- one indexed row read
` },
        null,
        { lang: 'calc', name: 'Cache impact', src: c`
Reads: 50K QPS; cache hit rate 95%
Database reads: 50K × 5% = 2.5K QPS   → one primary + a replica is plenty
` },
        { lang: 'sql', name: 'Materialized view', src: c`
CREATE MATERIALIZED VIEW top_products_daily AS
SELECT product_id, SUM(quantity) AS sold
FROM order_items WHERE created_at >= now() - INTERVAL '1 day'
GROUP BY product_id ORDER BY sold DESC LIMIT 100;

REFRESH MATERIALIZED VIEW CONCURRENTLY top_products_daily;   -- every 5 minutes
` },
        { lang: 'py', name: 'Request coalescing', src: c`
inflight = {}   # key -> Future, per process

async def get(key):
    if (v := local_cache.get(key)) is not None:
        return v
    if key in inflight:
        return await inflight[key]          # piggyback on the request already in flight
    inflight[key] = asyncio.ensure_future(load_from_redis_or_db(key))
    try:
        v = await inflight[key]
        local_cache.set(key, v, ttl=2)      # tiny local TTL shields hot keys
        return v
    finally:
        del inflight[key]
` }
      ],
      tip: 'Present read scaling as layers and say where you would stop for this problem. "Indexes and one replica get us to 5K QPS; at 100K QPS we add Redis; the CDN handles anonymous traffic" shows judgment, not just vocabulary.',
      related: ['caching', 'replication', 'cdn', 'design-news-feed']
    },
    {
      id: 'scaling-writes',
      title: 'Scaling Writes',
      short: 'Scaling writes',
      level: 3,
      tags: ['sharding', 'batching', 'write buffering', 'lsm', 'backpressure'],
      summary: 'Writes are harder to scale than reads because every write must land durably somewhere. Spread them across partitions, batch and buffer them, pick write-optimised storage, reduce how many you do, and protect the system with backpressure.',
      details: [
        'Caching does not help writes: each one has to reach durable storage. When write volume outgrows a single primary, you need to distribute the writes, make each one cheaper, or do fewer of them.',
        '### Vertical scaling and storage choice',
        'A single large database server with fast NVMe disks can absorb tens of thousands of writes per second, so check whether you actually need more. If the workload is append-heavy with simple access patterns (events, messages, metrics), a **write-optimised store** built on LSM trees, such as Cassandra, ScyllaDB or DynamoDB, turns random writes into sequential ones and scales horizontally by design.',
        '### Partitioning',
        '**Sharding** spreads writes across many nodes by a partition key. The key must distribute write load evenly; a key based on time or a monotonically increasing ID funnels every write to one partition. For a few known hot keys (a viral post\'s like counter, a celebrity\'s follower list) split the key into sub-keys with a random suffix and combine them on read.',
        '### Batching and buffering',
        'Many small writes are far more expensive than a few large ones, because of per-request overhead, fsyncs and index updates. **Batch** writes (insert 500 rows per statement, or let a Kafka producer batch messages). **Buffer and aggregate**: instead of writing every view event to the database, count views in memory or in Redis for a few seconds and write one `+N` update per video. Put a **durable log** (Kafka) in front of the database so bursts become a backlog that consumers drain at a sustainable rate.',
        '### Do fewer writes',
        'Question each write. Can it be sampled (1% of telemetry), coalesced (only the latest location per driver every few seconds matters), or kept in a cheaper tier (a hot counter in Redis, flushed periodically)? Reducing writes is often the biggest win.',
        '### Protect the system',
        'When writes still arrive faster than you can absorb them, fail gracefully: **backpressure** (bounded queues, telling producers to slow down), **rate limiting** per client, and **load shedding** of low-priority writes (analytics before orders) instead of letting the whole system fall over.'
      ],
      points: [
        'Check vertical capacity first; choose LSM-based stores (Cassandra, DynamoDB) for append-heavy, simple-access data.',
        'Shard by a key that spreads write load evenly; split known hot keys into random sub-keys.',
        'Batch small writes and buffer or aggregate high-frequency events before persisting them.',
        'Put a durable log such as Kafka in front of storage so bursts become a backlog, not an outage.',
        'Reduce writes through sampling, coalescing and cheaper tiers, and protect the system with backpressure, rate limits and load shedding.'
      ],
      examples: [
        null,
        { lang: 'py', name: 'Sub-keys for a hot counter', src: c`
def like(post_id):
    db.execute("UPDATE like_shards SET n = n + 1 WHERE post_id = %s AND shard = %s",
               post_id, random.randrange(16))          # 16 rows share the write load

def like_count(post_id):
    return db.scalar("SELECT SUM(n) FROM like_shards WHERE post_id = %s", post_id)
` },
        { lang: 'py', name: 'Buffer and aggregate', src: c`
# Each API server: count in memory, flush every 5 s
counts = Counter()

def on_view(video_id):
    counts[video_id] += 1

def flush():                                   # runs every 5 seconds
    batch = dict(counts)
    counts.clear()
    db.executemany("UPDATE videos SET views = views + %s WHERE id = %s",
                   [(n, vid) for vid, n in batch.items()])   # 1 write per video, not per view
` },
        { lang: 'text', name: 'Log in front of the database', src: c`
API servers → Kafka "location-updates" (absorbs bursts, 3x replicated)
           → consumers (scaled to keep lag < 5 s) → batched upserts → database
` },
        { lang: 'calc', name: 'Coalescing driver locations', src: c`
Drivers: 2M online, each sends GPS every 1 s → 2M writes/s
Only the latest position matters → keep in Redis (GEOADD overwrites)
Persist a sample every 30 s for trip history → ~67K writes/s to durable storage
` }
      ],
      tip: 'For any write-heavy problem, state the write QPS early, compare it with one node\'s capacity, and only then choose sharding, batching or a log. The number justifies the complexity.',
      warn: 'Buffering in memory trades durability for throughput: a crash loses the unflushed counts. That is acceptable for view counters, not for payments. Say which you are buffering.',
      related: ['sharding', 'kafka', 'cassandra', 'design-ad-click-aggregator']
    },
    {
      id: 'large-blobs',
      title: 'Handling Large Blobs',
      short: 'Large blobs',
      level: 2,
      tags: ['presigned url', 'multipart upload', 'resumable', 'cdn', 'object storage'],
      summary: 'Move large files (photos, videos, documents, backups) directly between clients and object storage, never through your application servers. Use presigned URLs, chunked resumable uploads, CDN delivery, and events to keep metadata in sync.',
      details: [
        'Routing a 2 GB video through your API servers ties up a connection and memory for minutes, burns bandwidth twice, and makes those servers fragile under load. Application servers should handle small control requests while object storage and CDNs move the heavy bytes.',
        '### Direct upload with presigned URLs',
        'The client asks your API for permission to upload. The API checks authorization, creates a metadata record with status `pending`, and returns a **presigned URL** that allows one PUT (or a set of part uploads) to a specific object key for a limited time. The client uploads straight to S3, GCS or Azure Blob. Your servers never touch the bytes.',
        '### Chunked, resumable uploads',
        'Large uploads over mobile networks fail often. Split the file into chunks (S3 multipart parts of 5 MB or more), upload chunks in parallel, and retry only the failed ones. Track which parts have completed (the storage service can list them, or you record them) so the client can resume after a disconnect, even days later, without starting over. Content hashes of chunks also enable deduplication and integrity checks.',
        '### Keeping metadata in sync',
        'The database must learn when the upload actually finished. Do not trust the client to report it. Instead, have the storage service emit an **ObjectCreated** event to a queue; a worker verifies the object (size, checksum, malware scan) and marks the record `uploaded`, then triggers processing (thumbnails, transcoding). A periodic job cleans up `pending` records whose uploads never completed and aborts incomplete multipart uploads.',
        '### Download and delivery',
        'Serve downloads directly from storage with presigned GET URLs, or better, through a **CDN** with signed URLs or cookies for private content. Support HTTP range requests for resuming and seeking. For video, transcode into segments at several bitrates (HLS or DASH) so players can adapt to bandwidth.'
      ],
      points: [
        'Keep large bytes off application servers; they issue permissions and track metadata only.',
        'Presigned URLs let clients upload to and download from object storage directly for a limited time.',
        'Chunked multipart uploads give parallelism, retries per chunk and resumability; chunk hashes enable dedup and integrity checks.',
        'Confirm completion from storage events, not client claims, then trigger processing and clean up abandoned uploads.',
        'Deliver through a CDN with signed URLs, range requests and, for video, adaptive bitrate segments.'
      ],
      examples: [
        null,
        { lang: 'http', name: 'Upload handshake', src: c`
POST /files  { "name": "q4-report.pdf", "size": 48211337, "sha256": "9f86d0..." }
-> 201 { "fileId": "f_812", "uploadUrl": "https://bucket.s3.amazonaws.com/f_812?X-Amz-Signature=...",
         "expiresIn": 900 }
# client PUTs the bytes to uploadUrl; the API never sees them
` },
        { lang: 'text', name: 'Resumable multipart', src: c`
file: 2.1 GB → 132 parts × 16 MB
uploaded: parts 1-87 ✓   (connection lost)
resume:  ListParts(uploadId) → 1..87 present → upload 88..132 → CompleteMultipartUpload
` },
        { lang: 'py', name: 'Completion via storage event', src: c`
def on_object_created(event):            # consumer of the S3 → SQS notification
    file = db.get_file_by_key(event.key)
    if event.size != file.expected_size:
        return mark_failed(file)
    db.execute("UPDATE files SET status = 'uploaded' WHERE id = %s", file.id)
    queue.send({"type": "generate-preview", "fileId": file.id})
` },
        { lang: 'text', name: 'Adaptive video delivery', src: c`
master.m3u8
  ├─ 1080p/playlist.m3u8 → seg_0001.ts, seg_0002.ts ... (4 s each)
  ├─ 720p/playlist.m3u8
  └─ 360p/playlist.m3u8
player switches renditions as bandwidth changes; all segments served by the CDN
` }
      ],
      tip: 'In any file-sharing or media problem, describe the presigned-URL flow in the high-level design and keep chunking and resumability for the deep dive. Interviewers expect both.',
      related: ['object-storage', 'cdn', 'design-dropbox', 'design-youtube']
    },
    {
      id: 'long-running-tasks',
      title: 'Managing Long-Running Tasks',
      short: 'Long-running tasks',
      level: 2,
      tags: ['async jobs', 'workers', 'job status', 'retries', 'heartbeats'],
      summary: 'Work that takes seconds to hours (video transcoding, report generation, bulk imports, code execution) should not run inside a web request. Accept the job, return an ID immediately, process it on workers, and report progress and results asynchronously.',
      details: [
        'HTTP requests should finish in milliseconds to a few seconds. Load balancers, gateways and clients time out long requests, and a request holding a server thread for minutes limits how many users that server can handle. Long work belongs in an **asynchronous job** pattern.',
        '### The pattern',
        'The API validates the request, writes a job record (`status = queued`), enqueues a message, and returns `202 Accepted` with a job ID. A pool of **workers** consumes the queue, updates the record to `running`, performs the work, and writes the result (or its location in object storage) with `status = succeeded` or `failed`. The client learns the outcome by **polling** a status endpoint, by receiving a **webhook** (server-to-server), or through a **push** channel such as SSE, WebSockets or a mobile notification.',
        '### Reliability',
        'Workers crash. With a queue that uses visibility timeouts or acknowledgements, an unfinished job reappears and another worker picks it up, so jobs must be **idempotent** or check whether they already completed. For very long jobs, workers send **heartbeats** (extending the visibility timeout or updating `last_heartbeat`), and a supervisor requeues jobs whose heartbeats stop. Apply **timeouts**, **retries with exponential backoff**, and a **dead-letter queue** for jobs that keep failing.',
        '### Scaling and fairness',
        'Scale workers on queue depth or age of the oldest message. Use separate queues or priorities so a flood of bulk jobs does not starve interactive ones, and per-tenant limits so one customer cannot monopolise the workers. Split huge jobs into smaller chunks (process a 10 GB import as 1,000 batches) for parallelism and finer-grained retries.',
        '### Progress and cancellation',
        'Store progress (`percent`, `processed_rows`) on the job record so users see movement. Support cancellation by setting a flag the worker checks between chunks. When a job is itself a multi-step workflow with branching and compensation, consider a workflow engine instead of hand-rolled job chains.'
      ],
      points: [
        'Return 202 with a job ID immediately; do the work on background workers fed by a queue.',
        'Report results by polling, webhooks or push (SSE, WebSockets, notifications).',
        'Make jobs idempotent; rely on visibility timeouts or acks to redeliver work from crashed workers.',
        'Use heartbeats for very long jobs, plus timeouts, exponential backoff and a dead-letter queue.',
        'Scale workers on queue depth, separate priorities and tenants, split huge jobs into chunks, and support progress and cancellation.'
      ],
      examples: [
        { lang: 'http', name: 'Submit and poll', src: c`
POST /reports  { "type": "annual-sales", "year": 2026 }
-> 202 { "jobId": "j_5521", "statusUrl": "/jobs/j_5521" }

GET /jobs/j_5521
-> 200 { "status": "running", "progress": 0.42 }
GET /jobs/j_5521
-> 200 { "status": "succeeded", "resultUrl": "https://files.example.com/r/j_5521.pdf?sig=..." }
` },
        { lang: 'http', name: 'Webhook on completion', src: c`
POST https://customer.example.com/hooks/reports      (our server → their server)
X-Signature: sha256=5d41402abc4b2a76b9719d911017c592
{ "jobId": "j_5521", "status": "succeeded", "resultUrl": "..." }
` },
        { lang: 'py', name: 'Idempotent worker', src: c`
def handle(msg):
    job = db.get_job(msg.job_id)
    if job.status == "succeeded":
        return ack(msg)                        # redelivered after a crash: already done
    db.update_job(job.id, status="running", worker=WORKER_ID)
    result_key = render_report(job)            # writes to S3 under a deterministic key
    db.update_job(job.id, status="succeeded", result_key=result_key)
    ack(msg)
` },
        { lang: 'sql', name: 'Reaping stalled jobs', src: c`
UPDATE jobs SET status = 'queued', attempts = attempts + 1
WHERE status = 'running' AND last_heartbeat < now() - INTERVAL '2 minutes'
RETURNING id;     -- republish these to the queue
` },
        null
      ],
      tip: 'When a requirement says "this can take a while", propose the job pattern explicitly: job table, queue, workers, status endpoint and notification. It is a quick win in many problems, such as code execution, video processing and exports.',
      related: ['message-queues', 'temporal', 'design-leetcode', 'design-job-scheduler']
    }
  ]
});
