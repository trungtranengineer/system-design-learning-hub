DN.track({
  id: 'problems-classic',
  title: 'Classic Problems',
  stage: 'Practice problems',
  problems: true,
  blurb: 'The problems most often used to open a system design loop: a URL shortener, a rate limiter, file sync, an online judge, a web crawler, a distributed cache, a job scheduler and a notification system.',
  topics: [
    {
      id: 'design-bitly',
      title: 'Design a URL Shortener (Bitly)',
      short: 'URL shortener (Bitly)',
      level: 1,
      tags: ['url shortener', 'read-heavy', 'caching', 'id generation'],
      summary: 'Turn long URLs into short links and redirect anyone who opens them. A small, read-heavy system whose interesting parts are generating unique short codes and making redirects fast at scale.',
      details: [
        'A URL shortener accepts a long URL and returns a short one such as `sho.rt/x7Kp2`. Anyone who opens the short link is redirected to the original. It is the classic warm-up problem: the functionality is tiny, so the conversation goes straight to the core trade-offs of read-heavy systems.',
        'The two hard questions are how to generate short codes that are unique, short and not guessable in sequence, and how to serve redirects with very low latency when reads outnumber writes by a thousand to one. A good answer also covers what happens when a component fails, since a dead link service breaks links all over the internet.'
      ],
      design: {
        functional: [
          'Users can create a short URL from a long URL, optionally with a custom alias and an expiry date.',
          'Anyone opening a short URL is redirected to the original long URL.'
        ],
        nonFunctional: [
          'Short codes are unique; one code never maps to two URLs.',
          'Redirects are fast: under 100 ms at p99, ideally a few milliseconds of server time.',
          'Redirects are highly available (availability over consistency); a new link may take a moment to work everywhere.',
          'Scale to around 1B stored links and 100M+ redirects per day.'
        ],
        outOfScope: ['click analytics dashboards', 'user account management', 'spam and malware link detection'],
        scale: c`
New links: 10M/day ≈ 115 writes/s
Redirects: 1B/day ≈ 12K reads/s avg, ~50K/s peak   → read:write ≈ 100:1 or more
Storage: 10M × 365 × 5 years × 500 B ≈ 9 TB          → modest; a few DB nodes or one DynamoDB table
Code space: base62, 7 chars = 62^7 ≈ 3.5 trillion    → plenty
`,
        entities: [
          ['URL mapping', 'Short code (primary key), long URL, owner, created at, expires at.'],
          ['User', 'Optional owner of links, identified from the auth token.']
        ],
        api: c`
POST /urls
{ "longUrl": "https://example.com/a/very/long/path?x=1", "customAlias": "spring-sale", "expiresAt": "2027-01-31" }
-> 201 { "shortUrl": "https://sho.rt/spring-sale" }

GET /{shortCode}
-> 302 Found   Location: https://example.com/a/very/long/path?x=1
-> 404 Not Found (unknown or expired)
`,
        hld: {
          layers: [
            ['client:Browser / app'],
            ['edge:Load balancer'],
            ['svc:Write service', 'svc:Redirect service'],
            ['cache:Redis (code → URL)', 'cache:Redis counter', 'db:URL database']
          ],
          steps: [
            '**Create**: the write service validates the URL, gets a unique code (from the counter, or the custom alias after checking it is free), and inserts the mapping with a uniqueness constraint on the code.',
            '**Redirect**: the redirect service looks up the code in Redis; on a miss it reads the database, fills the cache with a TTL, and returns `302` with the long URL in the `Location` header.',
            'Expired links are filtered at read time (check `expires_at`) and cleaned up by a background job.',
            'Read and write paths are separate services so the redirect fleet can scale independently of the much smaller write traffic.'
          ]
        },
        deep: [
          {
            q: 'How do we generate short codes that are unique and short?',
            context: 'Codes must never collide, should stay around 6 to 8 characters, and ideally should not reveal how many links exist.',
            options: [
              { name: 'Hash the long URL and truncate', verdict: 'weak', text: 'Take MD5 or SHA-256 of the URL and keep the first 7 base62 characters. Truncation makes collisions inevitable at scale, so every insert still needs a collision check and retry, and the same URL always maps to the same code, which breaks per-user links and custom expiries.' },
              { name: 'Random code with a uniqueness check', verdict: 'ok', text: 'Generate 7 random base62 characters and insert with a unique constraint, retrying on conflict. Simple and unguessable, and collisions stay rare while the code space is mostly empty, but every write risks an extra round trip and the retry rate rises as the space fills.' },
              { name: 'Global counter encoded in base62', verdict: 'best', text: 'Keep a counter (Redis `INCR`, or a database sequence) and base62-encode the next value. Codes are unique by construction with no collision checks. To avoid one hot counter, each write server reserves a block of 1,000 IDs at a time and hands them out locally. If sequential codes are a concern, scramble the number with a reversible bijection (for example a Feistel cipher) before encoding.', code: { lang: 'py', src: c`
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def base62(n):
    s = ""
    while n:
        n, r = divmod(n, 62)
        s = ALPHABET[r] + s
    return s or "0"

# each write server reserves a block: INCRBY url:counter 1000 → hands out ids locally
code = base62(scramble(next_id()))     # scramble = reversible permutation, hides ordering
` } }
            ]
          },
          {
            q: 'How do we keep redirects fast at 50K requests per second?',
            context: 'Redirects dominate traffic and sit on the critical path of every click.',
            options: [
              { name: 'Read the database on every redirect', verdict: 'weak', text: 'A primary-key lookup is fast, but 50K QPS at peak on one database is wasteful and adds milliseconds per click. It also couples redirect availability to database health.' },
              { name: 'Database indexes plus read replicas', verdict: 'ok', text: 'Replicas spread the reads and the code is the primary key, so lookups stay cheap. This scales, but each redirect still costs a network hop to a database and a few milliseconds.' },
              { name: 'Redis cache in front, with CDN or edge caching', verdict: 'best', text: 'Link popularity is highly skewed, so a Redis cache keyed by code serves the vast majority of redirects in under a millisecond. Mappings never change after creation, so long TTLs are safe (bounded by the expiry date). For the hottest links, edge caching at a CDN can serve the redirect without reaching the origin. Return `302` rather than `301` if you want every click to reach your servers for analytics or expiry; `301` lets browsers cache the redirect permanently.' }
            ]
          },
          {
            q: 'How do we keep the service available when parts of it fail?',
            context: 'A broken shortener breaks links embedded in emails, documents and websites everywhere.',
            options: [
              { name: 'Single region, single database', verdict: 'weak', text: 'Any database or regional outage takes down every redirect.' },
              { name: 'Replicated storage and stateless services across zones', verdict: 'best', text: 'Run stateless redirect services in several availability zones behind the load balancer, use a replicated database (or DynamoDB global tables for multi-region reads), and keep the cache replicated. The counter is the one stateful write dependency; block allocation means write servers can keep issuing codes for a while even if the counter is briefly unavailable, and redirects do not depend on it at all.' }
            ]
          }
        ]
      },
      points: [
        'Separate the redirect path from the write path; redirects outnumber writes by 100x or more.',
        'A counter encoded in base62, allocated in blocks per server, gives unique codes without collision checks.',
        'Mappings are immutable, so cache them aggressively with long TTLs; Redis and edge caches serve most redirects.',
        'Use 302 when every click must reach your servers; 301 offloads traffic to browser caches but loses control.',
        'Redirect availability matters more than instant visibility of new links.'
      ],
      tip: 'Base62 arithmetic is a nice touch: 7 characters give about 3.5 trillion codes, which comfortably covers billions of links. Say it in one sentence and move on.',
      related: ['caching', 'data-modeling', 'scaling-reads', 'redis']
    },
    {
      id: 'design-rate-limiter',
      title: 'Design a Distributed Rate Limiter',
      short: 'Rate limiter',
      level: 2,
      tags: ['rate limiting', 'token bucket', 'redis', 'api gateway'],
      summary: 'Limit how many requests each client can make in a time window, consistently across a fleet of servers, while adding only a millisecond or so to each request.',
      details: [
        'Rate limiting protects services from abuse, runaway clients and accidental overload, and it enforces fair use and paid quotas. A single-server limiter is a simple counter. The interview version is distributed: dozens of gateway instances must agree on how many requests a client has made, without a slow central bottleneck.',
        'The design choices are which algorithm to use (fixed window, sliding window, token bucket), where the counters live, how to keep check-and-increment atomic under concurrency, and what to do when the counter store itself is unavailable.'
      ],
      design: {
        functional: [
          'Identify each client by user ID, API key or IP address, and limit requests according to configurable rules (for example 100 requests per minute per API key).',
          'Rejected requests receive `429 Too Many Requests` with headers telling the client when to retry.',
          'Rules can differ per endpoint and per customer tier, and can change without a deploy.'
        ],
        nonFunctional: [
          'Low overhead: under 2 ms added latency per request.',
          'Scale to around 1M requests per second across the fleet.',
          'Highly available: a limiter outage must not take down the API (decide fail-open vs fail-closed per rule).',
          'Approximate accuracy is acceptable; small overshoots under races are tolerable.'
        ],
        outOfScope: ['DDoS mitigation at the network layer', 'billing for usage'],
        entities: [
          ['Rule', 'Which clients and endpoints it matches, the limit, the window, and the algorithm.'],
          ['Client identity', 'The key being limited: user ID, API key or IP.'],
          ['Bucket / counter', 'Current state per client and rule, held in Redis.']
        ],
        api: c`
# Internal check, called by the gateway middleware for every request
isAllowed(clientKey, ruleId) -> { allowed: bool, remaining: int, resetAt: epochSeconds }

# What the API client sees when limited
HTTP/1.1 429 Too Many Requests
Retry-After: 12
RateLimit-Limit: 100
RateLimit-Remaining: 0
RateLimit-Reset: 12
`,
        hld: {
          layers: [
            ['client:API clients'],
            ['edge:API gateway + rate-limit middleware'],
            ['cache:Redis cluster (buckets)', 'db:Rules store', 'svc:Backend services']
          ],
          steps: [
            'The gateway extracts the client key (API key from the header, user ID from the token, or IP) and finds the matching rules, cached in memory and refreshed from the rules store.',
            'For each rule it runs one atomic script on the Redis shard that owns the client key, which updates the bucket and returns allowed or rejected.',
            'Allowed requests continue to the backend; rejected ones get a `429` with `Retry-After` and `RateLimit-*` headers.',
            'Rule changes are written to the rules store and picked up by gateways within seconds.'
          ]
        },
        deep: [
          {
            q: 'Which rate-limiting algorithm should we use?',
            context: 'The algorithm decides how bursts are treated, how accurate the limit is at window edges, and how much memory each client costs.',
            options: [
              { name: 'Fixed window counter', verdict: 'ok', text: 'Count requests per client per calendar window (`rate:{key}:{minute}`) with `INCR` and `EXPIRE`. Very cheap, but a client can send 2x the limit across a window boundary (100 at 12:00:59 and 100 at 12:01:00).' },
              { name: 'Sliding window log', verdict: 'weak', text: 'Store every request timestamp in a sorted set and count those in the last window. Exact, but memory grows with the limit (100K entries for a 100K-per-hour limit) for every client.' },
              { name: 'Sliding window counter or token bucket', verdict: 'best', text: 'A **sliding window counter** weights the previous window\'s count by how much of it overlaps the current window: accurate enough, two counters per client. A **token bucket** stores tokens and a last-refill time; tokens refill at a steady rate up to a capacity, and each request takes one. It allows controlled bursts and smooth average rates, and is widely used. Both fit in a few bytes per client.', code: { lang: 'lua', src: c`
-- Token bucket. KEYS[1] = bucket key; ARGV = capacity, refill_per_sec, now (seconds, float)
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap, rate, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) * rate)
local allowed = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('EXPIRE', KEYS[1], math.ceil(cap / rate) * 2)
return { allowed, math.floor(tokens) }
` } }
            ]
          },
          {
            q: 'Where should counter state live so all gateways agree?',
            context: 'Requests from one client arrive at many gateway instances.',
            options: [
              { name: 'In memory on each gateway', verdict: 'weak', text: 'No network hop, but each of N gateways allows the full limit, so the client effectively gets N times the limit, and the number changes as the fleet scales.' },
              { name: 'Central Redis with atomic scripts', verdict: 'best', text: 'All gateways run the same Lua script against Redis, so check-and-update is atomic and the count is global. Shard the Redis cluster by client key so load spreads evenly; each check is one round trip of well under a millisecond in the same zone. Pipeline checks when several rules apply.' },
              { name: 'Local pre-limit plus periodic sync', verdict: 'ok', text: 'At very high rates, each gateway keeps a local allowance and synchronises with Redis every few hundred milliseconds. Fewer Redis calls, at the cost of some inaccuracy. Useful for very hot clients or as a second layer.' }
            ]
          },
          {
            q: 'What happens when Redis is slow or down?',
            context: 'The limiter sits in front of every request, so its failure mode becomes the API\'s failure mode.',
            options: [
              { name: 'Block until Redis answers', verdict: 'weak', text: 'A Redis incident turns into a full API outage, and slow Redis responses add latency to every call.' },
              { name: 'Short timeout with a per-rule fail-open or fail-closed policy', verdict: 'best', text: 'Give the Redis call a tight timeout (a few milliseconds). On timeout, fail **open** for general traffic, so legitimate users are not blocked by an infrastructure problem, but fail **closed** for sensitive rules such as login attempts or costly operations. Run Redis with replicas and automatic failover, and fall back to a conservative local limiter during an outage. Alert on the fallback rate.' }
            ]
          }
        ]
      },
      points: [
        'Token bucket or sliding window counter gives good accuracy and burst control in a few bytes per client.',
        'Keep counters in a shared Redis cluster, sharded by client key, and update them with one atomic Lua script.',
        'Return 429 with Retry-After and RateLimit headers so well-behaved clients back off.',
        'Bound the limiter\'s latency with tight timeouts and decide fail-open or fail-closed per rule.',
        'Layer local pre-limits in front of Redis only when request rates make central checks too expensive.'
      ],
      tip: 'Clarify early whether the limiter is a library inside each service, a gateway feature, or a standalone service. The gateway middleware option is usually the cleanest to discuss.',
      related: ['redis', 'api-gateway', 'design-distributed-cache', 'load-balancing']
    },
    {
      id: 'design-dropbox',
      title: 'Design a File Sync Service (Dropbox)',
      short: 'File sync (Dropbox)',
      level: 2,
      tags: ['file storage', 'sync', 'large files', 'presigned urls', 'chunking'],
      summary: 'Let users upload, download and share files, and keep them in sync across devices. The core challenges are moving very large files reliably and propagating changes to every device quickly.',
      details: [
        'Users drop files into a folder on their laptop and expect them to appear on their phone and their colleague\'s machine moments later. Files can be tiny text documents or 50 GB videos. Networks drop. Two devices may edit the same file.',
        'The design splits naturally into a **metadata** plane (who owns which file, versions, sharing, change history) and a **data** plane (the bytes, stored in object storage). The interesting deep dives are uploading large files efficiently and resumably, syncing changes to devices quickly, and handling sharing.'
      ],
      design: {
        functional: [
          'Users can upload files from any device.',
          'Users can download files to any device.',
          'Users can share files with other users and see files shared with them.',
          'Files sync automatically across a user\'s devices.'
        ],
        nonFunctional: [
          'Availability over consistency: a change may take a few seconds to reach other devices.',
          'Support files up to 50 GB, with resumable uploads.',
          'Durability: uploaded files are never lost.',
          'Low latency for sync notifications and fast transfers (use parallelism, avoid re-uploading unchanged data).'
        ],
        outOfScope: ['real-time collaborative editing inside a file', 'file previews and search', 'storage quotas and billing'],
        entities: [
          ['File', 'Metadata: id, owner, path or name, size, content hash, version, status, chunk list.'],
          ['Chunk', 'A piece of a file (for example 4 to 16 MB) stored in object storage, identified by its hash.'],
          ['Share', 'Grants a user access to a file or folder.'],
          ['Change', 'An entry in a per-user change log used by devices to sync.']
        ],
        api: c`
POST /files                { "name": "trip.mp4", "size": 2147483648, "chunkHashes": ["a1f3...", ...] }
-> 201 { "fileId": "f_77", "uploadUrls": { "a1f3...": "https://s3...?sig=...", ... } }   # only missing chunks

GET  /files/{fileId}        -> { metadata, "downloadUrls": [...] }                       # presigned
POST /files/{fileId}/shares { "userIds": ["u_9"] }
GET  /changes?cursor=c_1182 -> { "changes": [...], "nextCursor": "c_1190" }               # sync
`,
        hld: {
          layers: [
            ['client:Desktop / mobile sync client'],
            ['edge:API gateway', 'edge:CDN'],
            ['svc:File service', 'svc:Sync / notification service'],
            ['db:Metadata DB', 'blob:S3 (chunks)', 'queue:Change events']
          ],
          steps: [
            '**Upload**: the client splits the file into chunks, hashes them, and sends metadata; the file service records the file as `uploading` and returns presigned URLs for chunks the system does not already have.',
            'The client uploads chunks directly to S3 in parallel. S3 events (or a final client call verified against S3) mark the file `uploaded` and append a change entry for the owner and every user it is shared with.',
            '**Download**: the client requests metadata and receives presigned or CDN URLs for each chunk, downloading them in parallel and reassembling the file.',
            '**Sync**: each device keeps a cursor into its user\'s change log. It holds a long-poll or WebSocket connection to the sync service, is told when new changes exist, then calls `/changes?cursor=` and downloads what changed.'
          ]
        },
        deep: [
          {
            q: 'How do we upload very large files reliably?',
            context: 'A 50 GB upload over home Wi-Fi takes hours and will be interrupted.',
            options: [
              { name: 'Upload through the API servers in one request', verdict: 'weak', text: 'Ties up API servers and memory for hours, request size limits and timeouts break it, and any interruption restarts from zero.' },
              { name: 'Single presigned PUT to S3', verdict: 'ok', text: 'Keeps bytes off the servers, but a single PUT is limited to 5 GB and still restarts from scratch when interrupted.' },
              { name: 'Chunked, resumable uploads with presigned part URLs', verdict: 'best', text: 'Split the file into chunks, upload them in parallel via multipart upload with a presigned URL per part, and track which chunks are complete. After an interruption the client asks which chunks are missing and resumes. Chunk hashes double as integrity checks, and the file becomes `uploaded` only after every chunk is verified.' }
            ]
          },
          {
            q: 'How do we avoid re-uploading data that has not changed?',
            context: 'Editing one paragraph in a 2 GB file should not upload 2 GB again.',
            options: [
              { name: 'Re-upload the whole file on every change', verdict: 'weak', text: 'Simple but wasteful, and slow for large files.' },
              { name: 'Fixed-size chunks with content hashes', verdict: 'ok', text: 'Only chunks whose hashes changed are uploaded. Works well for appends, but inserting bytes near the start shifts every later chunk boundary, so all of them change.' },
              { name: 'Content-defined chunking plus deduplication', verdict: 'best', text: 'Choose chunk boundaries with a rolling hash over the content, so an insertion only changes the chunks around it. Store chunks by hash: identical chunks (in the same file\'s versions, or across users) are stored once and never re-uploaded. The server responds with upload URLs only for unknown hashes.' }
            ]
          },
          {
            q: 'How do devices learn about changes quickly?',
            context: 'Users expect a file saved on one device to appear on others within seconds.',
            options: [
              { name: 'Poll for all files every few minutes', verdict: 'weak', text: 'Slow, and listing a large account repeatedly is expensive.' },
              { name: 'Poll a change log with a cursor', verdict: 'ok', text: 'Each device asks "what changed since cursor X?" every 30 seconds. Efficient, but adds up to 30 seconds of delay and many empty requests.' },
              { name: 'Change log plus push notification', verdict: 'best', text: 'Keep the cursor-based change log as the source of truth, and add a lightweight push: devices hold a long-poll or WebSocket connection, and the sync service signals "new changes" when an entry is appended for that user. The device then fetches the delta. If the push is missed, the next poll or reconnect catches up.' }
            ]
          },
          {
            q: 'What happens when two devices edit the same file offline?',
            context: 'Both devices reconnect with different new versions based on the same old version.',
            options: [
              { name: 'Last write wins', verdict: 'weak', text: 'Silently discards one person\'s work.' },
              { name: 'Version check with conflicted copies', verdict: 'best', text: 'Each upload states the version it was based on. The server accepts the first one (version N to N+1) and rejects the second with a conflict; the client saves its version as "file (conflicted copy from Laptop).ext" so nothing is lost and the user resolves it.' }
            ]
          }
        ]
      },
      points: [
        'Separate the metadata plane (database) from the data plane (object storage and CDN).',
        'Use chunked multipart uploads with presigned URLs for parallel, resumable transfers.',
        'Content-defined chunking plus storage by hash avoids re-uploading unchanged or duplicate data.',
        'Sync with a per-user change log and cursor, plus push signals for low latency.',
        'Detect concurrent edits with version checks and keep conflicted copies rather than losing data.'
      ],
      tip: 'Mention that the file only becomes visible after the server verifies all chunks (via storage events or a checked completion call). Trusting the client to say "done" is a common gap.',
      related: ['large-blobs', 'object-storage', 'realtime-updates', 'cdn']
    },
    {
      id: 'design-leetcode',
      title: 'Design an Online Judge (LeetCode)',
      short: 'Online judge (LeetCode)',
      level: 2,
      tags: ['code execution', 'sandboxing', 'queues', 'leaderboard', 'contests'],
      summary: 'Users browse coding problems, submit solutions, and get results within seconds; during contests a live leaderboard ranks thousands of participants. The core challenges are running untrusted code safely and absorbing contest spikes.',
      details: [
        'An online judge stores a catalogue of problems with hidden test cases, compiles and runs user-submitted code in many languages, compares output with expected results, and reports verdicts such as Accepted or Time Limit Exceeded. Competitions add a burst of submissions in the first minutes and a leaderboard everyone refreshes constantly.',
        'Two deep dives matter most: **isolation**, because you are executing arbitrary code written by strangers on your servers, and **elastic execution capacity**, because contest traffic is far above the daily average. The leaderboard is a nice third, solved neatly with a Redis sorted set.'
      ],
      design: {
        functional: [
          'Users can browse and view coding problems.',
          'Users can submit a solution in one of several languages and see the result.',
          'Users can join contests and view a live leaderboard.'
        ],
        nonFunctional: [
          'Submitted code runs in strict isolation: no access to other users\' data, the network or the host.',
          'Results return within about 5 seconds of submission under normal load.',
          'Handle contests with 100K participants submitting in bursts.',
          'Problem browsing stays available even when the execution fleet is saturated.'
        ],
        outOfScope: ['authoring tools for problems', 'discussion forums', 'payments and premium content'],
        entities: [
          ['Problem', 'Statement, constraints, starter code per language, hidden test cases (stored in object storage).'],
          ['Submission', 'User, problem, language, code, status, verdict, runtime, memory.'],
          ['Contest', 'Problems, start and end times, participants.'],
          ['Leaderboard', 'Score and penalty per participant per contest.']
        ],
        api: c`
GET  /problems?page=1&tag=graphs        -> Problem summaries
GET  /problems/{problemId}              -> Problem (statement, starter code)
POST /problems/{problemId}/submissions  { "language": "python", "code": "def solve(...): ..." }
-> 202 { "submissionId": "s_9921" }
GET  /submissions/{submissionId}        -> { "status": "running" | "accepted" | "wrong_answer" | ..., "runtimeMs": 41 }
GET  /contests/{contestId}/leaderboard?top=100
`,
        hld: {
          layers: [
            ['client:Web client'],
            ['edge:API gateway'],
            ['svc:Problem service', 'svc:Submission service', 'svc:Leaderboard service'],
            ['db:Postgres', 'queue:Submission queue', 'cache:Redis sorted sets'],
            ['worker:Execution workers (sandboxes)', 'blob:S3 test cases']
          ],
          steps: [
            'Problem pages are served by the problem service from Postgres, cached heavily since they rarely change.',
            'A submission is stored with status `queued` and placed on a queue; the API returns a submission ID immediately.',
            'Execution workers pull submissions, fetch test cases (cached locally), run the code inside a sandbox with CPU, memory and time limits, and write the verdict back.',
            'Clients poll the submission status every second or so (or receive it over SSE). Accepted contest submissions update the participant\'s score in a Redis sorted set.'
          ]
        },
        deep: [
          {
            q: 'How do we run untrusted code safely?',
            context: 'Submissions can try to read files, open network connections, fork-bomb, or exploit the kernel.',
            options: [
              { name: 'Run code directly on the worker host', verdict: 'weak', text: 'One malicious submission can read other users\' code, steal credentials, or take over the machine.' },
              { name: 'Containers with strict limits', verdict: 'ok', text: 'Run each submission in a fresh container with no network, a read-only file system, a non-root user, seccomp syscall filtering, and cgroup limits on CPU, memory and process count, plus a wall-clock timeout. Good isolation for most threats, but containers share the host kernel, so a kernel exploit can escape.' },
              { name: 'Lightweight VMs or a user-space kernel', verdict: 'best', text: 'Use microVMs such as Firecracker, or gVisor\'s user-space kernel, to get VM-level isolation with fast startup. Keep a warm pool of sandboxes per language so startup does not add seconds, apply the same resource limits and no-network policy, and destroy each sandbox after use.' }
            ]
          },
          {
            q: 'How do we handle a contest spike of thousands of submissions per minute?',
            context: 'Execution is CPU-heavy and each run takes up to a few seconds.',
            options: [
              { name: 'Execute synchronously inside the API request', verdict: 'weak', text: 'API servers block for seconds per request, run out of threads, and the whole site slows down, including problem browsing.' },
              { name: 'Queue plus autoscaled workers', verdict: 'best', text: 'The queue absorbs bursts; the worker fleet autoscales on queue depth, pre-scaled before scheduled contests. Separate queues give contest submissions priority over practice submissions. Users see "queued" for a moment rather than errors, and the problem-browsing path is unaffected.' }
            ]
          },
          {
            q: 'How do we serve a live leaderboard to 100K participants?',
            context: 'Everyone refreshes the leaderboard repeatedly during the contest.',
            options: [
              { name: 'Compute rankings with SQL on each request', verdict: 'weak', text: 'An aggregate over all submissions, sorted, on every refresh by 100K users overwhelms the database.' },
              { name: 'Redis sorted set per contest', verdict: 'best', text: 'Encode score and penalty into one sortable number (more problems solved first, then less penalty time) and `ZADD` it on each accepted submission. `ZREVRANGE` returns the top N and `ZREVRANK` a user\'s rank, both in logarithmic time. Cache the top-100 response for a second or two, and let clients poll every few seconds.', code: { lang: 'redis', src: c`
# score = solved * 1e7 - penaltySeconds  (more solved first, then lower penalty)
ZADD contest:42:board 29998200 user:17
ZREVRANGE contest:42:board 0 99 WITHSCORES
ZREVRANK contest:42:board user:17
` } }
            ]
          }
        ]
      },
      points: [
        'Return a submission ID immediately and execute asynchronously from a queue.',
        'Isolate untrusted code with microVMs or gVisor (or hardened containers), no network, and strict CPU, memory and time limits.',
        'Autoscale workers on queue depth, pre-scale for contests, and prioritise contest submissions.',
        'Keep problem browsing on a separate, cached path so execution load never affects it.',
        'A Redis sorted set with a combined score and penalty serves contest leaderboards cheaply.'
      ],
      tip: 'List the concrete isolation controls (no network, read-only filesystem, seccomp, cgroups, timeouts, non-root). Specific controls score much better than "run it in Docker".',
      related: ['long-running-tasks', 'message-queues', 'redis', 'design-job-scheduler']
    },
    {
      id: 'design-web-crawler',
      title: 'Design a Web Crawler',
      short: 'Web crawler',
      level: 3,
      tags: ['crawler', 'pipeline', 'politeness', 'bloom filter', 'fault tolerance'],
      summary: 'Fetch billions of web pages, extract their text and links, and keep discovering new pages, while staying polite to every website and surviving constant failures.',
      details: [
        'A crawler starts from seed URLs, downloads each page, extracts text for downstream use (search indexing, model training) and new links to visit, and repeats. The scale is large: billions of pages in a few days means tens of thousands of fetches per second, so the system is a distributed pipeline rather than a single program.',
        'There is no user-facing API, so the delivery framework adapts: describe the pipeline stages and data flow instead. The deep dives are fault tolerance across stages, politeness (robots.txt and per-domain rate limits), avoiding duplicate work, and reaching the throughput target.'
      ],
      design: {
        functional: [
          'Crawl the web starting from a set of seed URLs.',
          'Extract text from each page and store it for downstream processing.',
          'Discover new URLs from page links and add them to the crawl.'
        ],
        nonFunctional: [
          'Politeness: obey robots.txt and limit the request rate per domain.',
          'Fault tolerance: worker crashes, timeouts and bad pages must not lose progress.',
          'Scale: crawl about 10B pages in 5 days.',
          'Efficiency: avoid fetching the same URL or the same content repeatedly.'
        ],
        outOfScope: ['ranking and search serving', 'rendering JavaScript-heavy pages (mention as an extension)', 'recrawl scheduling for freshness'],
        scale: c`
10B pages / (5 days × 86,400 s) ≈ 23K pages/s
Avg page 500 KB → 23K × 500 KB ≈ 11.5 GB/s ≈ 92 Gbps of downloads
Raw HTML: 10B × 500 KB = 5 PB (S3); extracted text maybe 10% → 0.5 PB
One crawler machine at ~400 fetches/s → ~60 machines + headroom
`,
        entities: [
          ['URL / frontier entry', 'URL, domain, depth, priority, attempts.'],
          ['Domain', 'robots.txt rules, crawl delay, last fetch time.'],
          ['Page', 'URL, fetch time, raw HTML location in S3, extracted text location, content hash.']
        ],
        api: c`
# Not a public API: a pipeline
Input:   seed URLs → frontier queue
Stage 1: fetch      frontier → HTTP GET (robots.txt + per-domain limits) → raw HTML in S3
Stage 2: parse      raw HTML → text (S3) + outgoing links
Stage 3: discover   links → normalise → dedupe → frontier
Output:  s3://crawl/text/{urlHash}.txt + page metadata rows
`,
        hld: {
          layers: [
            ['queue:Frontier queue'],
            ['worker:Fetch workers', 'cache:DNS cache', 'db:Domain metadata'],
            ['blob:S3 raw HTML', 'queue:Parse queue'],
            ['worker:Parse workers'],
            ['blob:S3 text', 'cache:URL seen-set (Bloom filter)', 'db:Page metadata']
          ],
          steps: [
            'Seed URLs enter the frontier queue. Fetch workers take URLs, check robots.txt and the domain\'s rate limit, resolve DNS through a cache, and download the page with a timeout.',
            'Raw HTML is written to S3 and a message is put on the parse queue; metadata (status, content hash) goes to the page table.',
            'Parse workers extract text to S3 and collect links, which are normalised (lowercase host, strip fragments) and checked against the seen-set.',
            'Unseen URLs are added to the seen-set and enqueued to the frontier with depth + 1; pages beyond a maximum depth or matching trap patterns are skipped.'
          ]
        },
        deep: [
          {
            q: 'How do we make the crawl fault-tolerant?',
            context: 'At 23K pages per second, timeouts, malformed HTML and crashed machines are constant.',
            options: [
              { name: 'One process per machine does fetch, parse and enqueue in memory', verdict: 'weak', text: 'A crash loses everything in flight, a slow parse blocks fetching, and there is no retry history.' },
              { name: 'Separate stages connected by durable queues', verdict: 'best', text: 'Split fetching (network-bound) from parsing (CPU-bound) so each scales independently, with S3 holding raw pages between them. Use queues with visibility timeouts (SQS) or committed offsets (Kafka) so a crashed worker\'s message is redelivered. Retry failed fetches with exponential backoff, track attempts, and send URLs that keep failing to a dead-letter queue. Because raw HTML is saved, a parser bug can be fixed and the pages reparsed without refetching.' }
            ]
          },
          {
            q: 'How do we stay polite to every website?',
            context: 'Thousands of workers could easily hammer a single small site.',
            options: [
              { name: 'Ignore it and fetch as fast as possible', verdict: 'weak', text: 'Gets the crawler blocked, overloads small sites, and violates robots.txt.' },
              { name: 'Cache robots.txt and rate-limit per domain', verdict: 'best', text: 'Fetch and cache each domain\'s robots.txt (with a TTL) and skip disallowed paths. Enforce a per-domain rate (for example one request per second, or the declared crawl delay) with a shared limiter in Redis keyed by domain. If a domain is not ready, put the URL back with a delay instead of blocking the worker. Some designs give each domain its own queue served round-robin, which spreads load naturally.', code: { lang: 'py', src: c`
def try_fetch(url):
    domain = host(url)
    rules = robots_cache.get(domain) or load_robots(domain)
    if not rules.allowed(url):
        return skip(url)
    # SET NX with a TTL = crawl delay: only one fetch per domain per window
    if not redis.set(f"crawl:next:{domain}", 1, nx=True, px=rules.delay_ms):
        return frontier.requeue(url, delay_ms=rules.delay_ms)
    return fetch(url)
` } }
            ]
          },
          {
            q: 'How do we avoid crawling the same URL or content twice?',
            context: 'Links repeat constantly across the web; 10B URLs do not fit comfortably in one machine\'s memory as a hash set.',
            options: [
              { name: 'Check a database table of seen URLs', verdict: 'ok', text: 'Accurate, and a key-value table keyed by URL hash scales, but it adds a lookup per discovered link (several per page) and a lot of write traffic.' },
              { name: 'Bloom filter for URLs plus content hashes', verdict: 'best', text: 'A Bloom filter answers "seen before?" in memory: about 1.2 GB for 1B URLs at 1% false positives (partition it by URL hash across machines for 10B). A false positive skips a few new pages, which is acceptable for a crawl. Separately, store a hash of each page\'s content (exact hash or SimHash for near-duplicates) to skip mirrored and duplicate pages.' }
            ]
          },
          {
            q: 'How do we reach 23K pages per second?',
            context: 'Fetching is mostly waiting on the network.',
            options: [
              { name: 'A few large synchronous crawlers', verdict: 'weak', text: 'Each thread spends most of its time waiting, so throughput per machine is low.' },
              { name: 'Many async fetchers with DNS caching and trap protection', verdict: 'best', text: 'Use asynchronous I/O so each machine keeps hundreds of fetches in flight, cache DNS lookups (DNS is a common hidden bottleneck), set strict timeouts and maximum page sizes, and scale fetch workers horizontally to the bandwidth target. Protect against crawler traps (infinite calendars, session IDs in URLs) with maximum depth, URL length limits and per-domain page budgets.' }
            ]
          }
        ]
      },
      points: [
        'Model the crawler as a pipeline (fetch, parse, discover) connected by durable queues, with raw HTML saved in S3.',
        'Retries with backoff, visibility timeouts and a dead-letter queue make failures routine rather than fatal.',
        'Politeness needs cached robots.txt rules and per-domain rate limits enforced across all workers.',
        'A partitioned Bloom filter dedupes URLs cheaply; content hashes skip duplicate pages.',
        'Async fetching, DNS caching and trap limits get you to tens of thousands of pages per second.'
      ],
      tip: 'Because there is no API, say up front that you will describe the data flow instead. Interviewers appreciate the adaptation of the framework.',
      related: ['big-data-structures', 'message-queues', 'object-storage', 'long-running-tasks']
    },
    {
      id: 'design-distributed-cache',
      title: 'Design a Distributed Cache',
      short: 'Distributed cache',
      level: 3,
      tags: ['cache', 'lru', 'consistent hashing', 'replication', 'hot keys'],
      summary: 'Build a Redis- or Memcached-like service: get, set and delete keys with TTLs, evict least-recently-used entries when memory is full, and spread terabytes of data across many nodes with sub-millisecond latency.',
      details: [
        'This is an infrastructure problem: you are designing the cache itself, not just using one. It starts with a single node (what data structures give constant-time gets, sets and LRU eviction?) and then scales out (how are keys spread across nodes, and what happens when a node fails?).',
        'Expect to discuss the LRU structure, TTL expiry, consistent hashing, replication and failover, and hot keys. Keep the API minimal and spend the time on these internals.'
      ],
      design: {
        functional: [
          'Clients can `set` a key with a value and an optional TTL, `get` a key, and `delete` a key.',
          'Expired keys are never returned.',
          'When memory is full, the least recently used keys are evicted.'
        ],
        nonFunctional: [
          'Very low latency: around 1 ms p99 for get and set within a data centre.',
          'Scale to about 1 TB of cached data and 1M operations per second.',
          'Highly available: losing a node must not take the cache down.',
          'Eventual consistency between replicas is acceptable.'
        ],
        outOfScope: ['persistence to disk', 'complex data types such as sorted sets', 'cross-region replication'],
        scale: c`
Data: 1 TB; usable memory per node ~64 GB → ~16 primaries (+16 replicas)
Throughput: 1M ops/s ÷ 16 primaries ≈ 62K ops/s per node   → comfortable for an in-memory server
`,
        entities: [
          ['Entry', 'Key, value, expiry time, and position in the LRU list.'],
          ['Node', 'A cache server owning a set of hash ranges, with a replica.'],
          ['Cluster map', 'Which node owns which ranges, stored in a coordination service.']
        ],
        api: c`
GET    /cache/{key}                      -> 200 value | 404
PUT    /cache/{key}  { "value": "...", "ttlSeconds": 300 }  -> 204
DELETE /cache/{key}                      -> 204
# In practice a binary protocol over TCP with client libraries, not HTTP
`,
        hld: {
          layers: [
            ['client:App servers + cache client library'],
            ['svc:Cache node 1 (primary)', 'svc:Cache node 2 (primary)', 'svc:Cache node N (primary)'],
            ['svc:Replicas', 'db:Coordination service (cluster map)']
          ],
          steps: [
            'The client library loads the cluster map, hashes each key onto a consistent-hash ring, and sends the request directly to the owning primary (no proxy hop).',
            'Each node keeps a hash map for lookups and a doubly linked list for LRU order; gets move entries to the front, and sets evict from the tail when memory is full.',
            'Primaries replicate writes asynchronously to a replica. The coordination service (etcd or ZooKeeper) tracks node health and promotes a replica when a primary fails, then publishes a new map.',
            'Clients watch the map and reroute; a miss during failover simply falls back to the database.'
          ]
        },
        deep: [
          {
            q: 'How does one node give O(1) get, set and LRU eviction?',
            context: 'A plain hash map gives fast lookups but no notion of recency.',
            options: [
              { name: 'Hash map plus scanning for the oldest entry on eviction', verdict: 'weak', text: 'Eviction becomes O(n), which is far too slow for millions of keys.' },
              { name: 'Hash map plus doubly linked list', verdict: 'best', text: 'The map points to list nodes; the list is ordered by recency. A get moves its node to the head (O(1)); a set inserts at the head and, if over memory, removes the tail (O(1)). For TTLs, check expiry lazily on each access and run a background sampler that deletes a random sample of expired keys periodically, which is how Redis bounds memory held by expired keys.', code: { lang: 'py', src: c`
class LRU:
    def __init__(self, capacity):
        self.map, self.cap = {}, capacity
        self.list = DoublyLinkedList()          # head = most recent

    def get(self, key):
        node = self.map.get(key)
        if not node or node.expires_at < now():
            return None                          # lazy expiry
        self.list.move_to_head(node)
        return node.value

    def set(self, key, value, ttl):
        if key in self.map:
            self.list.remove(self.map[key])
        node = self.list.push_head(key, value, now() + ttl)
        self.map[key] = node
        if len(self.map) > self.cap:
            tail = self.list.pop_tail()
            del self.map[tail.key]
` } }
            ]
          },
          {
            q: 'How do we spread keys across nodes?',
            context: 'Nodes are added for capacity and lost to failures; each change should disturb as few keys as possible.',
            options: [
              { name: 'hash(key) % N', verdict: 'weak', text: 'Even distribution, but changing N remaps almost every key, causing a near-total miss storm that hits the database.' },
              { name: 'Consistent hashing with virtual nodes', verdict: 'best', text: 'Place each node at ~100+ points on a hash ring; a key belongs to the next point clockwise. Adding or removing a node moves only about 1/N of keys, and virtual nodes keep load even. Clients route directly using the shared ring, avoiding a proxy hop. (Redis Cluster achieves the same with 16,384 fixed slots assigned to nodes.)' }
            ]
          },
          {
            q: 'What happens when a node fails?',
            context: 'Each node holds about 1/16 of the data.',
            options: [
              { name: 'No replication; the database absorbs the misses', verdict: 'ok', text: 'Acceptable for a pure cache if the database can handle the extra load, but losing 1/16 of the hot set can still cause a latency spike.' },
              { name: 'Async replica per primary with automatic failover', verdict: 'best', text: 'Each primary streams writes to a replica in another zone. The coordination service detects the failed primary through heartbeats, promotes the replica, and publishes a new cluster map that clients pick up. A few recent writes may be lost, which a cache can tolerate.' }
            ]
          },
          {
            q: 'How do we handle hot keys?',
            context: 'One key (a trending item) can receive more traffic than a single node can serve.',
            options: [
              { name: 'Rely on the owning node', verdict: 'weak', text: 'That node saturates while others sit idle.' },
              { name: 'Replicate hot keys and add a client-side near cache', verdict: 'best', text: 'Detect hot keys by sampling request counts. Store copies under suffixed keys spread across nodes and read a random copy, and let client libraries keep a tiny in-process cache with a TTL of a second or two for the hottest keys. Both trade a little staleness for spreading the load.' }
            ]
          }
        ]
      },
      points: [
        'A hash map plus a doubly linked list gives O(1) get, set and LRU eviction on one node.',
        'Expire keys lazily on access and with a background sampler.',
        'Consistent hashing with virtual nodes (or fixed slots) limits key movement when nodes change.',
        'Asynchronous replicas with coordinated failover keep the cache available; losing recent writes is acceptable.',
        'Detect hot keys and spread them with replicated copies and short-lived client near caches.'
      ],
      tip: 'Start by asking whether the interviewer wants the single-node internals, the distributed design, or both. Many expect you to begin with LRU and then scale out.',
      related: ['caching', 'consistent-hashing', 'redis', 'replication']
    },
    {
      id: 'design-job-scheduler',
      title: 'Design a Distributed Job Scheduler',
      short: 'Job scheduler',
      level: 3,
      tags: ['scheduler', 'cron', 'queues', 'at-least-once', 'leader election'],
      summary: 'Let users schedule tasks to run now, at a specific time, or on a recurring cron schedule, and execute them reliably within a couple of seconds of their due time, at thousands of jobs per second.',
      details: [
        'Every company eventually needs a shared scheduler: send a reminder email in three days, run a report every Monday at 9:00, retry a failed webhook in ten minutes. The system must store schedules durably, find the jobs that are due without scanning everything, hand them to workers on time, and make sure each job runs at least once even when machines fail.',
        'The key insight is to separate **job definitions** (what to run and its schedule) from **executions** (one row per run, with a due time and status), and to use a two-layer approach for finding due work: a durable store for the long term and a fast queue for the next few minutes.'
      ],
      design: {
        functional: [
          'Users can schedule a job to run immediately, at a future time, or on a recurring cron schedule.',
          'Users can view the status and history of a job\'s executions.',
          'Users can cancel a scheduled job.'
        ],
        nonFunctional: [
          'Jobs start within about 2 seconds of their scheduled time.',
          'At-least-once execution: a scheduled job is never silently skipped.',
          'Scale to about 10K job executions per second.',
          'Highly available and durable; no single point of failure.'
        ],
        outOfScope: ['complex DAG workflows between jobs', 'the business logic inside jobs'],
        scale: c`
10K executions/s ≈ 864M per day
Execution row ~200 B → ~170 GB/day of history → retain 30 days ≈ 5 TB (partition by day)
`,
        entities: [
          ['Job', 'Definition: owner, task type, payload, schedule (cron expression or timestamp), retry policy.'],
          ['Execution', 'One run of a job: job ID, due time, status, attempt, worker, timestamps, result.']
        ],
        api: c`
POST   /jobs  { "task": "send_email", "payload": {...},
                "schedule": { "type": "cron", "expression": "0 9 * * MON" } }  -> { "jobId": "j_1" }
POST   /jobs  { "task": "retry_webhook", "schedule": { "type": "at", "time": "2026-12-08T10:15:00Z" } }
GET    /jobs/{jobId}/executions?status=failed
DELETE /jobs/{jobId}
`,
        hld: {
          layers: [
            ['client:Producer services'],
            ['svc:Job API'],
            ['db:Jobs + executions DB'],
            ['svc:Scheduler (watcher)', 'queue:Due queue (SQS delay / Redis ZSET)'],
            ['worker:Workers']
          ],
          steps: [
            'Creating a job stores its definition and the first execution row with its due time (computed from the cron expression for recurring jobs).',
            'Every few minutes, the scheduler queries executions due in the next window (for example the next 5 minutes) using an index on due time, and pushes them into a delay queue set to become visible at the due time.',
            'Workers receive executions when they become visible, mark them running, execute the task, and record success or failure. On success of a recurring job, the next execution row is created.',
            'Failures are retried with backoff according to the job\'s policy; executions that exhaust retries are marked failed and sent to a dead-letter queue.'
          ]
        },
        deep: [
          {
            q: 'How do we find due jobs quickly and run them on time?',
            context: 'Millions of future executions exist; only a few thousand are due each second.',
            options: [
              { name: 'Poll the database every second for due executions', verdict: 'ok', text: 'An index on `(status, due_time)` makes the query efficient, and it works at moderate scale. At 10K per second, the polling load and lock contention between multiple pollers grow, and precision depends on the poll interval.' },
              { name: 'Two layers: database for the long term, delay queue for the near term', verdict: 'best', text: 'A scheduler loads executions due in the next few minutes and enqueues them into a queue that supports delayed delivery (SQS delay up to 15 minutes, or a Redis sorted set scored by due time). Workers receive them at the right moment, so precision is near-instant without hammering the database. Jobs created with a due time inside the current window go straight into the queue.', code: { lang: 'sql', src: c`
-- scheduler, every 2 minutes: claim the next 5-minute window
UPDATE executions SET status = 'enqueued'
WHERE status = 'scheduled' AND due_time < now() + INTERVAL '5 minutes'
RETURNING id, due_time;      -- push each to the delay queue with delay = due_time - now()
` } }
            ]
          },
          {
            q: 'How do we guarantee at-least-once execution when workers crash?',
            context: 'A worker can die halfway through a job.',
            options: [
              { name: 'Delete the message as soon as a worker picks it up', verdict: 'weak', text: 'If the worker crashes, the job is lost forever.' },
              { name: 'Visibility timeouts, heartbeats and idempotent tasks', verdict: 'best', text: 'The message stays in the queue, invisible, until the worker deletes it after success. If the worker dies, the message reappears after the visibility timeout and another worker retries. Long jobs extend the timeout with heartbeats. Because a job may run twice, tasks receive the execution ID as an idempotency key. A periodic sweeper also re-enqueues executions stuck in `enqueued` or `running` for too long.' }
            ]
          },
          {
            q: 'How does the scheduler itself scale without becoming a single point of failure?',
            context: 'One scheduler process could fall behind or crash.',
            options: [
              { name: 'A single scheduler instance', verdict: 'weak', text: 'If it dies, no new jobs are enqueued; at high volume one instance cannot keep up.' },
              { name: 'Partitioned schedulers with leader election per partition', verdict: 'best', text: 'Partition executions (for example by hash of job ID into 64 partitions). Each scheduler instance owns a set of partitions through leases in a coordination service (ZooKeeper, etcd) or a database lease table; if an instance dies, its leases expire and others take over. The atomic `UPDATE ... RETURNING` claim prevents double-enqueueing even during handover.' }
            ]
          }
        ]
      },
      points: [
        'Separate job definitions from executions; recurring jobs create their next execution on completion.',
        'Use a database for durable long-term schedules and a delay queue or sorted set for the next few minutes.',
        'Visibility timeouts, heartbeats and sweepers give at-least-once execution; tasks must be idempotent.',
        'Partition the scheduling work and assign partitions with leases or leader election to remove single points of failure.',
        'Partition execution history by day for cheap retention.'
      ],
      tip: 'Mention clock skew briefly: compare due times against the database or queue clock rather than each worker\'s local clock.',
      related: ['long-running-tasks', 'message-queues', 'zookeeper', 'design-notification-system']
    },
    {
      id: 'design-notification-system',
      title: 'Design a Notification System',
      short: 'Notification system',
      level: 2,
      tags: ['notifications', 'push', 'email', 'sms', 'fan-out', 'queues'],
      summary: 'Deliver push, email, SMS and in-app notifications to individual users or to audiences of millions, respecting preferences, provider rate limits and priorities, without losing or duplicating messages.',
      details: [
        'Most products need to tell users things: a one-time login code, an order update, a weekly digest, a marketing campaign. A shared notification platform lets product teams send through one API while it handles templates, user preferences, device tokens, retries, provider integrations (APNs, FCM, an email provider, an SMS provider) and auditing.',
        'The hard parts are broadcast fan-out (one request becomes 100 million deliveries), reliability without duplicates, keeping urgent messages fast while bulk campaigns are running, and staying within each provider\'s rate limits.'
      ],
      design: {
        functional: [
          'Services can send a notification to a user or to a segment of users, via push, email, SMS or in-app.',
          'Users can set preferences per channel and category (opt out of marketing email, quiet hours).',
          'Notifications can be scheduled for later.',
          'Senders can query the delivery status of a notification.'
        ],
        nonFunctional: [
          'Transactional notifications (login codes, alerts) are delivered within seconds.',
          'Broadcasts to 100M users complete within about an hour.',
          'At-least-once processing with deduplication, so users rarely see duplicates.',
          'Respect provider rate limits; survive provider outages.'
        ],
        outOfScope: ['the content of campaigns and audience analytics', 'building our own push or SMS infrastructure'],
        scale: c`
Broadcast: 100M users in 1 hour ≈ 28K deliveries/s per channel
Transactional: ~2K/s steady, must not queue behind broadcasts
`,
        entities: [
          ['Notification', 'Request: sender, target (users or segment), template, data, channels, priority, send time, idempotency key.'],
          ['Template', 'Per channel and locale.'],
          ['Preference', 'Per user: channels enabled per category, quiet hours.'],
          ['Device token', 'Push tokens per user device.'],
          ['Delivery', 'One attempt to one user on one channel, with status.']
        ],
        api: c`
POST /notifications
Idempotency-Key: order-981-shipped
{ "userIds": ["u_42"], "template": "order_shipped", "data": { "orderId": "981" },
  "channels": ["push", "email"], "priority": "high" }
-> 202 { "notificationId": "n_5501" }

POST /notifications  { "segmentId": "seg_all_us", "template": "holiday_sale", "priority": "low",
                       "sendAt": "2026-12-20T15:00:00Z" }
GET  /notifications/{id}               -> { "sent": 97412233, "failed": 120440, ... }
PUT  /users/{userId}/preferences       { "marketing": { "email": false }, "quietHours": "22:00-07:00" }
`,
        hld: {
          layers: [
            ['client:Producer services'],
            ['svc:Notification API'],
            ['queue:Kafka (high / low priority)'],
            ['worker:Fan-out workers', 'db:Users, prefs, tokens', 'cache:Redis (dedup, rate limits)'],
            ['queue:Per-channel queues'],
            ['worker:Channel workers', 'ext:APNs / FCM / email / SMS providers']
          ],
          steps: [
            'The API validates the request, stores the notification (deduplicated by idempotency key), and publishes it to a high- or low-priority topic. Scheduled notifications are held by the scheduler until due.',
            'Fan-out workers expand segments into user IDs in batches, load each user\'s preferences and device tokens (cached), drop channels the user opted out of, and render templates.',
            'Per-user, per-channel delivery messages go onto channel queues. Channel workers call providers within per-provider rate limits and record each delivery\'s status.',
            'Transient failures are retried with backoff; invalid tokens are removed; permanent failures are recorded and surfaced in the status API.'
          ]
        },
        deep: [
          {
            q: 'How do we send one notification to 100 million users?',
            context: 'One API request must become 100M personalised deliveries within an hour.',
            options: [
              { name: 'The API loops over all users synchronously', verdict: 'weak', text: 'The request takes hours, times out, and a crash leaves you not knowing who was notified.' },
              { name: 'Fan-out workers that expand segments in batches', verdict: 'best', text: 'The API only records the broadcast. Fan-out workers page through the segment\'s user IDs (for example 1,000 at a time), each batch becoming a task, so many workers expand in parallel and progress is checkpointed. Each batch yields per-channel delivery messages that channel workers process at the providers\' allowed rate.' }
            ]
          },
          {
            q: 'How do we avoid losing or duplicating notifications?',
            context: 'Workers crash, providers time out, and retries are inevitable.',
            options: [
              { name: 'Fire and forget', verdict: 'weak', text: 'Lost messages on any failure, with no record of what happened.' },
              { name: 'At-least-once queues plus a dedup key per delivery', verdict: 'best', text: 'Queues redeliver unacknowledged messages, so nothing is lost. Before calling a provider, the channel worker does `SET dedup:{notificationId}:{userId}:{channel} NX EX 86400` in Redis; if the key already exists, the delivery was already attempted and is skipped. Provider idempotency features, where they exist, add a second layer. Retries use exponential backoff, and messages that keep failing go to a dead-letter queue.' }
            ]
          },
          {
            q: 'How do urgent messages stay fast during a huge campaign?',
            context: 'A login code must not wait behind 100M marketing emails.',
            options: [
              { name: 'One shared queue', verdict: 'weak', text: 'Transactional messages queue behind the broadcast backlog.' },
              { name: 'Priority-separated queues and per-provider rate limiting', verdict: 'best', text: 'Use separate topics and worker pools for high and low priority, with reserved capacity for high. Rate limit per provider (token buckets in Redis) and reserve part of each provider\'s quota for transactional traffic. If a provider is degraded, fail over to a secondary provider for critical channels such as SMS login codes.' }
            ]
          }
        ]
      },
      points: [
        'Accept requests asynchronously; fan-out workers expand segments in batches.',
        'Check preferences and quiet hours at send time, using cached user settings and device tokens.',
        'At-least-once queues plus a dedup key per (notification, user, channel) prevent loss and limit duplicates.',
        'Separate priorities with their own queues and capacity so transactional messages stay fast.',
        'Rate limit per provider, retry with backoff, remove invalid tokens, and fail over critical channels.'
      ],
      tip: 'Mention that the platform calls third-party providers (APNs, FCM, an email and an SMS provider) rather than building delivery infrastructure. It keeps the scope realistic.',
      related: ['message-queues', 'design-job-scheduler', 'realtime-updates', 'design-rate-limiter']
    }
  ]
});
