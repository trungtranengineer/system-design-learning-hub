/*
 * Sources for every topic, keyed by topic id: [title, url].
 * The matching Hello Interview article comes first where one exists (this
 * site follows its curriculum outline; all text here is original), followed
 * by primary documentation, papers and engineering posts.
 * Check them with: node tools/check-links.mjs
 */
(() => {
  const HI = 'https://www.hellointerview.com/learn/system-design/';
  DN.links = {
    /* ---------- Interview Playbook ---------- */
    'sd-interview-overview': [
      ['Hello Interview: Introduction', HI + 'in-a-hurry/introduction'],
      ['System Design Primer', 'https://github.com/donnemartin/system-design-primer']
    ],
    'level-expectations': [
      ['Hello Interview: Introduction (what interviewers look for)', HI + 'in-a-hurry/introduction'],
      ['Hello Interview: How to Prepare', HI + 'in-a-hurry/how-to-prepare']
    ],
    'how-to-prepare': [
      ['Hello Interview: How to Prepare', HI + 'in-a-hurry/how-to-prepare'],
      ['Designing Data-Intensive Applications (book site)', 'https://dataintensive.net/']
    ],
    'delivery-framework': [
      ['Hello Interview: Delivery Framework', HI + 'in-a-hurry/delivery'],
      ['System Design Primer: how to approach a system design interview', 'https://github.com/donnemartin/system-design-primer#how-to-approach-a-system-design-interview-question']
    ],
    'requirements': [
      ['Hello Interview: Delivery Framework (requirements)', HI + 'in-a-hurry/delivery'],
      ['Google SRE book: Service Level Objectives', 'https://sre.google/sre-book/service-level-objectives/']
    ],
    'capacity-estimation': [
      ['Hello Interview: Delivery Framework (capacity estimation)', HI + 'in-a-hurry/delivery'],
      ['Latency numbers every programmer should know', 'https://gist.github.com/jboner/2841832']
    ],
    'entities-and-api': [
      ['Hello Interview: Delivery Framework (entities and API)', HI + 'in-a-hurry/delivery'],
      ['Google Cloud API design guide', 'https://cloud.google.com/apis/design']
    ],
    'high-level-design': [
      ['Hello Interview: Delivery Framework (high-level design)', HI + 'in-a-hurry/delivery'],
      ['System Design Primer', 'https://github.com/donnemartin/system-design-primer']
    ],
    'deep-dives': [
      ['Hello Interview: Delivery Framework (deep dives)', HI + 'in-a-hurry/delivery'],
      ['Hello Interview: Common Patterns', HI + 'in-a-hurry/patterns']
    ],

    /* ---------- Core Concepts ---------- */
    'networking-essentials': [
      ['Hello Interview: Networking Essentials', HI + 'core-concepts/networking-essentials'],
      ['MDN: An overview of HTTP', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview'],
      ['MDN: Server-sent events', 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events'],
      ['RFC 9000: QUIC', 'https://www.rfc-editor.org/rfc/rfc9000.html']
    ],
    'load-balancing': [
      ['Hello Interview: Networking Essentials (load balancing)', HI + 'core-concepts/networking-essentials'],
      ['NGINX: HTTP load balancing', 'https://nginx.org/en/docs/http/load_balancing.html'],
      ['AWS Builders\' Library: Using load shedding to avoid overload', 'https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload']
    ],
    'api-design': [
      ['Hello Interview: API Design', HI + 'core-concepts/api-design'],
      ['GraphQL: Introduction', 'https://graphql.org/learn/'],
      ['gRPC: Introduction', 'https://grpc.io/docs/what-is-grpc/introduction/'],
      ['Stripe API: Idempotent requests', 'https://docs.stripe.com/api/idempotent_requests']
    ],
    'data-modeling': [
      ['Hello Interview: Data Modeling', HI + 'core-concepts/data-modeling'],
      ['RFC 9562: UUIDs (including time-ordered UUIDv7)', 'https://www.rfc-editor.org/rfc/rfc9562.html'],
      ['Designing Data-Intensive Applications (book site)', 'https://dataintensive.net/']
    ],
    'database-indexing': [
      ['Hello Interview: Database Indexing', HI + 'core-concepts/db-indexing'],
      ['PostgreSQL: Indexes', 'https://www.postgresql.org/docs/current/indexes.html'],
      ['Use The Index, Luke', 'https://use-the-index-luke.com/'],
      ['RocksDB overview (LSM trees)', 'https://github.com/meta/rocksdb/wiki/RocksDB-Overview']
    ],
    'caching': [
      ['Hello Interview: Caching', HI + 'core-concepts/caching'],
      ['AWS Builders\' Library: Caching challenges and strategies', 'https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies'],
      ['Azure Architecture Center: Cache-Aside pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside'],
      ['Scaling Memcache at Facebook (NSDI 2013)', 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala']
    ],
    'replication': [
      ['PostgreSQL: High availability, load balancing and replication', 'https://www.postgresql.org/docs/current/high-availability.html'],
      ['Jepsen: Consistency models', 'https://jepsen.io/consistency'],
      ['Designing Data-Intensive Applications (book site)', 'https://dataintensive.net/']
    ],
    'sharding': [
      ['Hello Interview: Sharding', HI + 'core-concepts/sharding'],
      ['Azure Architecture Center: Sharding pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding'],
      ['AWS Builders\' Library: Workload isolation using shuffle-sharding', 'https://builder.aws.com/content/3F06NpJ8YeoIGP8VHTw4n81pFn8/workload-isolation-using-shuffle-sharding']
    ],
    'consistent-hashing': [
      ['Hello Interview: Consistent Hashing', HI + 'core-concepts/consistent-hashing'],
      ['Dynamo: Amazon\'s highly available key-value store (SOSP 2007)', 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf'],
      ['A fast, minimal memory, consistent hash algorithm (jump hash)', 'https://arxiv.org/abs/1406.2294']
    ],
    'cap-theorem': [
      ['Hello Interview: CAP Theorem', HI + 'core-concepts/cap-theorem'],
      ['Wikipedia: CAP theorem', 'https://en.wikipedia.org/wiki/CAP_theorem'],
      ['Wikipedia: PACELC design principle', 'https://en.wikipedia.org/wiki/PACELC_design_principle'],
      ['Jepsen: Consistency models', 'https://jepsen.io/consistency']
    ],
    'message-queues': [
      ['Azure Architecture Center: Queue-Based Load Leveling', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling'],
      ['Azure Architecture Center: Competing Consumers', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers'],
      ['Amazon SQS: Dead-letter queues', 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html'],
      ['microservices.io: Idempotent consumer', 'https://microservices.io/patterns/communication-style/idempotent-consumer.html']
    ],
    'numbers-to-know': [
      ['Hello Interview: Numbers to Know', HI + 'core-concepts/numbers-to-know'],
      ['Latency numbers every programmer should know', 'https://gist.github.com/jboner/2841832'],
      ['Interactive latency numbers by year', 'https://colin-scott.github.io/personal_website/research/interactive_latency.html']
    ],

    /* ---------- Key Technologies ---------- */
    'redis': [
      ['Hello Interview: Redis', HI + 'deep-dives/redis'],
      ['Redis: Data types', 'https://redis.io/docs/latest/develop/data-types/'],
      ['Redis Cluster specification', 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/'],
      ['Martin Kleppmann: How to do distributed locking', 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html']
    ],
    'postgresql': [
      ['Hello Interview: PostgreSQL', HI + 'deep-dives/postgres'],
      ['PostgreSQL: Concurrency control (MVCC)', 'https://www.postgresql.org/docs/current/mvcc.html'],
      ['PostgreSQL: Transaction isolation', 'https://www.postgresql.org/docs/current/transaction-iso.html'],
      ['PostgreSQL: Table partitioning', 'https://www.postgresql.org/docs/current/ddl-partitioning.html']
    ],
    'dynamodb': [
      ['Hello Interview: DynamoDB', HI + 'deep-dives/dynamodb'],
      ['Amazon DynamoDB Developer Guide: What is DynamoDB?', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Introduction.html'],
      ['Amazon DynamoDB: Global secondary indexes', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html'],
      ['Amazon DynamoDB: Best practices', 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/best-practices.html']
    ],
    'cassandra': [
      ['Hello Interview: Cassandra', HI + 'deep-dives/cassandra'],
      ['Apache Cassandra documentation', 'https://cassandra.apache.org/doc/latest/'],
      ['Dynamo: Amazon\'s highly available key-value store (SOSP 2007)', 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf']
    ],
    'elasticsearch': [
      ['Hello Interview: Elasticsearch', HI + 'deep-dives/elasticsearch'],
      ['Elasticsearch reference', 'https://www.elastic.co/docs/reference/elasticsearch'],
      ['OpenSearch documentation', 'https://docs.opensearch.org/latest/']
    ],
    'kafka': [
      ['Hello Interview: Kafka', HI + 'deep-dives/kafka'],
      ['Apache Kafka: Introduction', 'https://kafka.apache.org/intro'],
      ['Apache Kafka documentation', 'https://kafka.apache.org/documentation/']
    ],
    'object-storage': [
      ['Hello Interview: Handling Large Blobs', HI + 'patterns/large-blobs'],
      ['Amazon S3: Uploading and copying objects using multipart upload', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html'],
      ['Amazon S3: Uploading objects with presigned URLs', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html'],
      ['Amazon S3 strong consistency', 'https://aws.amazon.com/s3/consistency/']
    ],
    'cdn': [
      ['MDN Glossary: CDN', 'https://developer.mozilla.org/en-US/docs/Glossary/CDN'],
      ['MDN: HTTP caching', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching'],
      ['MDN: Cache-Control', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control']
    ],
    'api-gateway': [
      ['Hello Interview: API Gateway', HI + 'deep-dives/api-gateway'],
      ['Azure Architecture Center: API gateways', 'https://learn.microsoft.com/en-us/azure/architecture/microservices/design/gateway'],
      ['microservices.io: API gateway pattern', 'https://microservices.io/patterns/apigateway.html']
    ],
    'flink': [
      ['Hello Interview: Flink', HI + 'deep-dives/flink'],
      ['Apache Flink: Timely stream processing (event time, watermarks)', 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/'],
      ['Apache Flink: Stateful stream processing', 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/']
    ],
    'temporal': [
      ['Hello Interview: Temporal', HI + 'deep-dives/temporal'],
      ['Temporal: Workflows', 'https://docs.temporal.io/workflows'],
      ['Temporal: Activities', 'https://docs.temporal.io/activities']
    ],
    'zookeeper': [
      ['Hello Interview: ZooKeeper', HI + 'deep-dives/zookeeper'],
      ['ZooKeeper overview', 'https://zookeeper.apache.org/doc/r3.9.3/zookeeperOver.html'],
      ['ZooKeeper recipes and solutions', 'https://zookeeper.apache.org/doc/r3.9.3/recipes.html'],
      ['AWS Builders\' Library: Leader election in distributed systems', 'https://builder.aws.com/content/3Ev0vH0hfkcUizISUWYTvHibtcp/leader-election-in-distributed-systems']
    ],

    /* ---------- Common Patterns ---------- */
    'realtime-updates': [
      ['Hello Interview: Real-time Updates', HI + 'patterns/realtime-updates'],
      ['MDN: The WebSocket API', 'https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API'],
      ['MDN: Server-sent events', 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events']
    ],
    'dealing-with-contention': [
      ['Hello Interview: Dealing with Contention', HI + 'patterns/dealing-with-contention'],
      ['PostgreSQL: Explicit locking', 'https://www.postgresql.org/docs/current/explicit-locking.html'],
      ['Martin Kleppmann: How to do distributed locking', 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html']
    ],
    'multi-step-processes': [
      ['Hello Interview: Multi-step Processes', HI + 'patterns/multi-step-processes'],
      ['Azure Architecture Center: Saga pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/saga'],
      ['microservices.io: Transactional outbox', 'https://microservices.io/patterns/data/transactional-outbox.html']
    ],
    'scaling-reads': [
      ['Hello Interview: Scaling Reads', HI + 'patterns/scaling-reads'],
      ['Azure Architecture Center: Materialized View pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view'],
      ['AWS Builders\' Library: Caching challenges and strategies', 'https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies']
    ],
    'scaling-writes': [
      ['Hello Interview: Scaling Writes', HI + 'patterns/scaling-writes'],
      ['AWS Builders\' Library: Avoiding insurmountable queue backlogs', 'https://builder.aws.com/content/3EuRcgkTP1MI0c7zM8W6HL3WIqA/avoiding-insurmountable-queue-backlogs'],
      ['Azure Architecture Center: Sharding pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding']
    ],
    'large-blobs': [
      ['Hello Interview: Handling Large Blobs', HI + 'patterns/large-blobs'],
      ['Azure Architecture Center: Valet Key pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key'],
      ['Amazon S3: Multipart upload', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html']
    ],
    'long-running-tasks': [
      ['Hello Interview: Managing Long Running Tasks', HI + 'patterns/long-running-tasks'],
      ['Azure Architecture Center: Asynchronous Request-Reply pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply'],
      ['Amazon SQS: Visibility timeout', 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html']
    ],

    /* ---------- Advanced Topics ---------- */
    'proximity-search': [
      ['Hello Interview: Proximity Search', HI + 'deep-dives/proximity-search'],
      ['Redis: Geospatial indexes', 'https://redis.io/docs/latest/develop/data-types/geospatial/'],
      ['H3: hexagonal hierarchical geospatial index', 'https://h3geo.org/docs/'],
      ['PostGIS documentation', 'https://postgis.net/documentation/']
    ],
    'vector-databases': [
      ['Hello Interview: Vector Databases', HI + 'deep-dives/vector-databases'],
      ['pgvector', 'https://github.com/pgvector/pgvector'],
      ['HNSW paper: Efficient and robust approximate nearest neighbor search', 'https://arxiv.org/abs/1603.09320']
    ],
    'time-series-databases': [
      ['Hello Interview: Time Series Databases', HI + 'deep-dives/time-series-databases'],
      ['Gorilla: A fast, scalable, in-memory time series database (VLDB 2015)', 'https://www.vldb.org/pvldb/vol8/p1816-teller.pdf'],
      ['Prometheus: Storage', 'https://prometheus.io/docs/prometheus/latest/storage/']
    ],
    'big-data-structures': [
      ['Hello Interview: Data Structures for Big Data', HI + 'deep-dives/data-structures-for-big-data'],
      ['Redis: HyperLogLog', 'https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/'],
      ['Wikipedia: Bloom filter', 'https://en.wikipedia.org/wiki/Bloom_filter'],
      ['Wikipedia: Count-min sketch', 'https://en.wikipedia.org/wiki/Count%E2%80%93min_sketch']
    ],
    'change-data-capture': [
      ['Hello Interview: Change Data Capture', HI + 'deep-dives/change-data-capture'],
      ['Debezium architecture', 'https://debezium.io/documentation/reference/stable/architecture.html'],
      ['PostgreSQL: Logical decoding', 'https://www.postgresql.org/docs/current/logicaldecoding.html'],
      ['microservices.io: Transactional outbox', 'https://microservices.io/patterns/data/transactional-outbox.html']
    ],

    /* ---------- Classic Problems ---------- */
    'design-bitly': [
      ['Hello Interview: Design Bitly', HI + 'problem-breakdowns/bitly'],
      ['System Design Primer: Pastebin and URL shortener solution', 'https://github.com/donnemartin/system-design-primer/blob/master/solutions/system_design/pastebin/README.md']
    ],
    'design-rate-limiter': [
      ['Hello Interview: Design a Distributed Rate Limiter', HI + 'problem-breakdowns/distributed-rate-limiter'],
      ['Stripe: Scaling your API with rate limiters', 'https://stripe.com/blog/rate-limiters'],
      ['IETF draft: RateLimit header fields for HTTP', 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/']
    ],
    'design-dropbox': [
      ['Hello Interview: Design Dropbox', HI + 'problem-breakdowns/dropbox'],
      ['Amazon S3: Multipart upload', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html'],
      ['Azure Architecture Center: Valet Key pattern', 'https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key']
    ],
    'design-leetcode': [
      ['Hello Interview: Design LeetCode', HI + 'problem-breakdowns/leetcode'],
      ['Firecracker microVMs', 'https://firecracker-microvm.github.io/'],
      ['gVisor documentation', 'https://gvisor.dev/docs/']
    ],
    'design-web-crawler': [
      ['Hello Interview: Design a Web Crawler', HI + 'problem-breakdowns/web-crawler'],
      ['RFC 9309: Robots Exclusion Protocol', 'https://www.rfc-editor.org/rfc/rfc9309.html']
    ],
    'design-distributed-cache': [
      ['Hello Interview: Design a Distributed Cache', HI + 'problem-breakdowns/distributed-cache'],
      ['Redis Cluster specification', 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/'],
      ['Scaling Memcache at Facebook (NSDI 2013)', 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala']
    ],
    'design-job-scheduler': [
      ['Hello Interview: Design a Job Scheduler', HI + 'problem-breakdowns/job-scheduler'],
      ['Amazon SQS: Delay queues', 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html']
    ],
    'design-notification-system': [
      ['Hello Interview: Design a Notification System', HI + 'problem-breakdowns/notification-system'],
      ['Firebase Cloud Messaging', 'https://firebase.google.com/docs/cloud-messaging'],
      ['Apple: User Notifications', 'https://developer.apple.com/documentation/usernotifications']
    ],

    /* ---------- Social and Media Problems ---------- */
    'design-news-feed': [
      ['Hello Interview: Design FB News Feed', HI + 'problem-breakdowns/fb-news-feed'],
      ['TAO: Facebook\'s distributed data store for the social graph (ATC 2013)', 'https://www.usenix.org/conference/atc13/technical-sessions/presentation/bronson']
    ],
    'design-instagram': [
      ['Hello Interview: Design Instagram', HI + 'problem-breakdowns/instagram'],
      ['Amazon S3: Uploading objects with presigned URLs', 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html']
    ],
    'design-live-comments': [
      ['Hello Interview: Design FB Live Comments', HI + 'problem-breakdowns/fb-live-comments'],
      ['MDN: Server-sent events', 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events']
    ],
    'design-post-search': [
      ['Hello Interview: Design FB Post Search', HI + 'problem-breakdowns/fb-post-search'],
      ['Elasticsearch reference', 'https://www.elastic.co/docs/reference/elasticsearch']
    ],
    'design-youtube': [
      ['Hello Interview: Design YouTube', HI + 'problem-breakdowns/youtube'],
      ['Apple: HTTP Live Streaming', 'https://developer.apple.com/streaming/']
    ],
    'design-top-k': [
      ['Hello Interview: Design YouTube Top K', HI + 'problem-breakdowns/top-k'],
      ['Apache Flink: Windows', 'https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/']
    ],
    'design-news-aggregator': [
      ['Hello Interview: Design a News Aggregator', HI + 'problem-breakdowns/google-news'],
      ['W3C: WebSub', 'https://www.w3.org/TR/websub/']
    ],
    'design-tinder': [
      ['Hello Interview: Design Tinder', HI + 'problem-breakdowns/tinder'],
      ['Wikipedia: Bloom filter', 'https://en.wikipedia.org/wiki/Bloom_filter']
    ],

    /* ---------- Real-time and Location Problems ---------- */
    'design-whatsapp': [
      ['Hello Interview: Design WhatsApp', HI + 'problem-breakdowns/whatsapp'],
      ['MDN: The WebSocket API', 'https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API']
    ],
    'design-google-docs': [
      ['Hello Interview: Design Google Docs', HI + 'problem-breakdowns/google-docs'],
      ['Figma: How Figma\'s multiplayer technology works', 'https://www.figma.com/blog/how-figmas-multiplayer-technology-works/'],
      ['Yjs documentation (CRDTs)', 'https://docs.yjs.dev/']
    ],
    'design-online-chess': [
      ['Hello Interview: Design Online Chess', HI + 'problem-breakdowns/online-chess'],
      ['lichess source code', 'https://github.com/lichess-org/lila']
    ],
    'design-chatgpt': [
      ['Hello Interview: Design ChatGPT', HI + 'problem-breakdowns/chatgpt'],
      ['vLLM documentation', 'https://docs.vllm.ai/en/latest/'],
      ['MDN: Server-sent events', 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events']
    ],
    'design-uber': [
      ['Hello Interview: Design Uber', HI + 'problem-breakdowns/uber'],
      ['H3: hexagonal hierarchical geospatial index', 'https://h3geo.org/docs/'],
      ['Redis: Geospatial indexes', 'https://redis.io/docs/latest/develop/data-types/geospatial/']
    ],
    'design-yelp': [
      ['Hello Interview: Design Yelp', HI + 'problem-breakdowns/yelp'],
      ['PostGIS documentation', 'https://postgis.net/documentation/']
    ],
    'design-local-delivery': [
      ['Hello Interview: Design a Local Delivery Service', HI + 'problem-breakdowns/gopuff'],
      ['PostgreSQL: Explicit locking', 'https://www.postgresql.org/docs/current/explicit-locking.html']
    ],
    'design-strava': [
      ['Hello Interview: Design Strava', HI + 'problem-breakdowns/strava'],
      ['Google Maps: Encoded polyline algorithm', 'https://developers.google.com/maps/documentation/utilities/polylinealgorithm']
    ],

    /* ---------- Commerce, Finance and Data Problems ---------- */
    'design-ticketmaster': [
      ['Hello Interview: Design Ticketmaster', HI + 'problem-breakdowns/ticketmaster'],
      ['Cloudflare Waiting Room', 'https://developers.cloudflare.com/waiting-room/']
    ],
    'design-online-auction': [
      ['Hello Interview: Design an Online Auction', HI + 'problem-breakdowns/online-auction'],
      ['PostgreSQL: Explicit locking', 'https://www.postgresql.org/docs/current/explicit-locking.html']
    ],
    'design-flash-sale': [
      ['Hello Interview: Design a Flash Sale', HI + 'problem-breakdowns/flash-sale'],
      ['Cloudflare Waiting Room', 'https://developers.cloudflare.com/waiting-room/'],
      ['Redis: Scripting with Lua', 'https://redis.io/docs/latest/develop/interact/programmability/eval-intro/']
    ],
    'design-payment-system': [
      ['Hello Interview: Design a Payment System', HI + 'problem-breakdowns/payment-system'],
      ['Stripe: Designing robust and predictable APIs with idempotency', 'https://stripe.com/blog/idempotency'],
      ['Stripe API: Idempotent requests', 'https://docs.stripe.com/api/idempotent_requests']
    ],
    'design-robinhood': [
      ['Hello Interview: Design Robinhood', HI + 'problem-breakdowns/robinhood'],
      ['MDN: Server-sent events', 'https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events']
    ],
    'design-price-tracker': [
      ['Hello Interview: Design a Price Tracking Service', HI + 'problem-breakdowns/camelcamelcamel'],
      ['RFC 9309: Robots Exclusion Protocol', 'https://www.rfc-editor.org/rfc/rfc9309.html']
    ],
    'design-ad-click-aggregator': [
      ['Hello Interview: Design an Ad Click Aggregator', HI + 'problem-breakdowns/ad-click-aggregator'],
      ['Apache Flink: Timely stream processing', 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/']
    ],
    'design-metrics-monitoring': [
      ['Hello Interview: Design Metrics Monitoring', HI + 'problem-breakdowns/metrics-monitoring'],
      ['Prometheus: Storage', 'https://prometheus.io/docs/prometheus/latest/storage/'],
      ['Gorilla: A fast, scalable, in-memory time series database (VLDB 2015)', 'https://www.vldb.org/pvldb/vol8/p1816-teller.pdf']
    ],

    /* ---------- Case Studies ---------- */
    'case-discord-messages': [
      ['Discord: How Discord Stores Trillions of Messages', 'https://discord.com/blog/how-discord-stores-trillions-of-messages'],
      ['Discord: How Discord Stores Billions of Messages', 'https://discord.com/blog/how-discord-stores-billions-of-messages'],
      ['Hello Interview In the Wild: Discord Message Storage', HI + 'in-the-wild/discord-messages-scylladb']
    ],
    'case-figma-multiplayer': [
      ['Figma: How Figma\'s multiplayer technology works', 'https://www.figma.com/blog/how-figmas-multiplayer-technology-works/'],
      ['Figma: Rust in production at Figma', 'https://www.figma.com/blog/rust-in-production-at-figma/'],
      ['Figma: Realtime editing of ordered sequences', 'https://www.figma.com/blog/realtime-editing-of-ordered-sequences/'],
      ['Hello Interview In the Wild: Figma Multiplayer', HI + 'in-the-wild/figma-multiplayer']
    ],
    'case-slack-job-queue': [
      ['Slack Engineering: Scaling Slack\'s Job Queue', 'https://slack.engineering/scaling-slacks-job-queue/'],
      ['Hello Interview In the Wild: Slack Job Queue', HI + 'in-the-wild/slack-job-queue']
    ],
    'case-shopify-reservations': [
      ['Shopify Engineering: We replaced Redis with MySQL for inventory reservations', 'https://shopify.engineering/scaling-inventory-reservations'],
      ['37signals: Introducing Solid Queue', 'https://dev.37signals.com/introducing-solid-queue/'],
      ['Hello Interview In the Wild: Shopify Inventory Reservations', HI + 'in-the-wild/shopify-inventory-reservations']
    ],
    'case-spotify-data-lake': [
      ['Spotify Engineering: Indexing the Data Lake for Online Point Queries', 'https://engineering.atspotify.com/2026/7/indexing-the-data-lake-for-online-point-queries/'],
      ['Apache Parquet: PageIndex specification', 'https://github.com/apache/parquet-format/blob/master/PageIndex.md'],
      ['Hello Interview In the Wild: Spotify Data Lake', HI + 'in-the-wild/spotify-data-lake-point-queries']
    ],
    'case-meta-zgateway': [
      ['Engineering at Meta: ZGateway, learnings from putting a proxy in front of ZippyDB', 'https://engineering.fb.com/2026/09/03/core-infra/zgateway-proxy-zippydb-meta/'],
      ['Engineering at Meta: How we built ZippyDB (2021)', 'https://engineering.fb.com/2021/08/06/core-infra/zippydb/'],
      ['Hello Interview In the Wild: Meta ZGateway', HI + 'in-the-wild/meta-zgateway-zippydb']
    ]
  };
})();
