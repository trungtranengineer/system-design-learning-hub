DN.track({
  id: 'problems-social',
  title: 'Social and Media Problems',
  stage: 'Practice problems',
  problems: true,
  blurb: 'Feeds, photos, live comments, search, video and rankings: the problems where fan-out, read scaling, media delivery and stream aggregation dominate the conversation.',
  topics: [
    {
      id: 'design-news-feed',
      title: 'Design a News Feed',
      short: 'News feed',
      level: 2,
      tags: ['feed', 'fan-out', 'celebrity problem', 'caching'],
      summary: 'Show each user a reverse-chronological feed of posts from the accounts they follow. The central decision is when to assemble feeds: at write time, at read time, or a hybrid that treats accounts with huge followings differently.',
      details: [
        'A news feed looks simple: get the posts of everyone I follow, newest first. At the scale of billions of users, it becomes a lesson in fan-out. Assembling the feed at read time means a user who follows 2,000 accounts triggers 2,000 lookups per refresh. Assembling it at write time means one post by an account with 50 million followers triggers 50 million feed writes.',
        'A strong answer quantifies both extremes, settles on a hybrid, and then handles pagination, caching and the follow graph. Keep ranking and ads out of scope unless the interviewer brings them in.'
      ],
      design: {
        functional: [
          'Users can create posts.',
          'Users can follow and unfollow other users.',
          'Users can view a feed of posts from accounts they follow, newest first, with pagination.'
        ],
        nonFunctional: [
          'Feed loads in under 500 ms at p99.',
          'Eventual consistency is fine: a new post may take up to a minute to appear in followers\' feeds.',
          'Scale to about 2B users; some accounts have tens of millions of followers, and users may follow thousands of accounts.',
          'Highly available: reading the feed must keep working during partial failures.'
        ],
        outOfScope: ['ranking and recommendations', 'ads', 'comments and likes'],
        scale: c`
DAU: 500M; feed views: 10/user/day → 5B/day ≈ 58K reads/s (peak ~150K/s)
Posts: 1/user/day → 500M/day ≈ 6K writes/s
Average followers ~200 → fan-out on write ≈ 6K × 200 = 1.2M feed inserts/s
Celebrity: 50M followers → one post = 50M inserts (minutes of work)
`,
        entities: [
          ['User', 'Profile and settings.'],
          ['Post', 'Author, content, media references, created at.'],
          ['Follow', 'Follower and followee pair.'],
          ['Feed', 'Precomputed list of post IDs per user (a cache, rebuildable).']
        ],
        api: c`
POST /posts                     { "content": "...", "mediaIds": [] }   -> { "postId": "p_1" }
PUT  /users/{userId}/follow                                            -> 204
DELETE /users/{userId}/follow                                          -> 204
GET  /feed?cursor=1765180800:p_998&limit=20                            -> { items[], nextCursor }
`,
        hld: {
          layers: [
            ['client:Mobile / web'],
            ['edge:API gateway'],
            ['svc:Post service', 'svc:Follow service', 'svc:Feed service'],
            ['db:Posts (by author, time)', 'db:Follows (+ followee index)', 'queue:Fan-out queue', 'cache:Feed cache (Redis)'],
            ['worker:Fan-out workers']
          ],
          steps: [
            'Creating a post writes it to the posts table, partitioned by author and sorted by time, then publishes a "post created" event.',
            'Fan-out workers read the author\'s followers in pages and push the post ID onto each follower\'s precomputed feed (a capped list in Redis or a feed table).',
            'Reading the feed fetches the user\'s precomputed post IDs, merges in recent posts from any celebrity accounts they follow, hydrates post content from a post cache, and returns a page with a cursor.',
            'Follow and unfollow update the follows table, which has an index by followee so fan-out can list followers efficiently.'
          ]
        },
        deep: [
          {
            q: 'Fan-out on write, on read, or a hybrid?',
            context: 'This decision drives storage, write load and read latency.',
            options: [
              { name: 'Fan-out on read', verdict: 'weak', text: 'At read time, query recent posts for every account the user follows and merge them. No extra writes, but a user following 2,000 accounts needs 2,000 partition reads per refresh, and at 58K feed reads per second that is far too much.' },
              { name: 'Fan-out on write', verdict: 'ok', text: 'When someone posts, insert the post ID into every follower\'s feed. Reads become a single key lookup, which is great for latency. It breaks for celebrities: one post with 50M followers means 50M writes and minutes of delay, and much of the work is wasted on inactive followers.' },
              { name: 'Hybrid by follower count', verdict: 'best', text: 'Fan out on write for normal accounts. Mark accounts above a threshold (say 100K followers) as celebrities and skip their fan-out; at read time, fetch recent posts from the few celebrities the user follows and merge them with the precomputed feed. Reads stay fast, writes stay bounded, and you can also skip fan-out to users inactive for 30 days and build their feed on demand when they return.' }
            ]
          },
          {
            q: 'How do we store and paginate feeds?',
            context: 'Feeds must be fast to read and must not grow forever.',
            options: [
              { name: 'Store full post objects in each feed', verdict: 'weak', text: 'Duplicates content millions of times, and edits or deletes must touch every copy.' },
              { name: 'Capped lists of post IDs plus cursor pagination', verdict: 'best', text: 'Store only post IDs (with timestamps) in each feed, capped at a few hundred entries; older pages fall back to fan-out on read. Hydrate content from a post cache keyed by post ID. Paginate with a cursor of `(timestamp, postId)` so new posts arriving at the top do not shift pages.', code: { lang: 'redis', src: c`
ZADD feed:u_42 1765180800 p_998          # score = post time
ZREMRANGEBYRANK feed:u_42 0 -501         # keep the newest 500
ZREVRANGEBYSCORE feed:u_42 1765180800 -inf LIMIT 0 20   # page older than the cursor
` } }
            ]
          },
          {
            q: 'How do we survive a viral post that everyone reads at once?',
            context: 'Millions of feed reads hydrate the same post within seconds.',
            options: [
              { name: 'Read the post from the database each time', verdict: 'weak', text: 'One partition receives an enormous read spike.' },
              { name: 'Post cache with hot-key replication', verdict: 'best', text: 'Hydrate posts from a Redis cache with long TTLs. For detected hot posts, replicate the cache entry across several keys or nodes and keep a short-lived in-process cache on feed servers, so no single node takes the full load. Media is served by a CDN.' }
            ]
          }
        ]
      },
      points: [
        'Quantify both fan-out extremes before choosing; the numbers make the case for a hybrid.',
        'Fan out on write for normal accounts and merge celebrity posts at read time.',
        'Store capped lists of post IDs per feed and hydrate content from a post cache.',
        'Use cursor pagination on (timestamp, post ID) for stable pages.',
        'Skip fan-out for inactive users and rebuild their feeds on demand.'
      ],
      tip: 'Name the threshold and what happens at it: "accounts over roughly 100K followers are not fanned out; their posts are merged at read time." A concrete rule shows you thought it through.',
      related: ['scaling-reads', 'caching', 'design-instagram', 'message-queues']
    },
    {
      id: 'design-instagram',
      title: 'Design a Photo Sharing App (Instagram)',
      short: 'Photo sharing (Instagram)',
      level: 2,
      tags: ['media', 'feed', 'cdn', 'presigned urls', 'image processing'],
      summary: 'Users post photos and videos, follow each other, and scroll a feed. Beyond the feed fan-out, the design is about moving and serving media efficiently: direct uploads, processing into multiple sizes, and CDN delivery worldwide.',
      details: [
        'Instagram combines the news feed problem with a media-heavy workload. Every post carries one or more large files, users expect images to appear instantly as they scroll, and the audience is global. Upload and delivery paths matter as much as feed assembly.',
        'Reuse the hybrid fan-out from the news feed problem briefly, then spend deep-dive time on media: how uploads reach storage without passing through your servers, how one upload becomes several renditions, and how the right size reaches each device quickly.'
      ],
      design: {
        functional: [
          'Users can create posts with photos or videos and a caption.',
          'Users can follow other users.',
          'Users can view a chronological feed of posts from accounts they follow.'
        ],
        nonFunctional: [
          'Availability over consistency: new posts can take up to a minute to reach followers.',
          'Feed loads in under 500 ms; images render quickly anywhere in the world.',
          'Support photos up to tens of MB and videos up to a few GB.',
          'Scale to around 500M daily active users and 100M new posts per day.'
        ],
        outOfScope: ['stories, reels, direct messages', 'comments and likes', 'recommendation and explore'],
        scale: c`
Posts: 100M/day ≈ 1.2K/s; avg media 2 MB → 200 TB/day raw
Renditions (thumbnail, small, medium, large) ≈ +50% → ~300 TB/day
Feed reads: 500M × 20/day = 10B/day ≈ 115K/s → CDN serves the bytes
`,
        entities: [
          ['User', 'Profile.'],
          ['Post', 'Author, caption, media IDs, created at.'],
          ['Media', 'Original object key, renditions, dimensions, processing status.'],
          ['Follow', 'Follower and followee.'],
          ['Feed', 'Precomputed post IDs per user.']
        ],
        api: c`
POST /media                 { "contentType": "image/jpeg", "size": 4200000 }
-> 201 { "mediaId": "m_77", "uploadUrl": "https://media.s3.amazonaws.com/orig/m_77?X-Amz-Signature=..." }
POST /posts                 { "caption": "Lisbon", "mediaIds": ["m_77"] }   -> { "postId": "p_5" }
PUT  /users/{userId}/follow
GET  /feed?cursor=...&limit=20   -> posts with CDN URLs per rendition
`,
        hld: {
          layers: [
            ['client:Mobile app'],
            ['edge:API gateway', 'edge:CDN'],
            ['svc:Post service', 'svc:Media service', 'svc:Feed service'],
            ['db:Posts / follows DB', 'blob:S3 originals + renditions', 'cache:Feed + post cache'],
            ['queue:Media events', 'worker:Image / video processors', 'worker:Fan-out workers']
          ],
          steps: [
            'The app asks the media service for an upload URL; the service records the media as `pending` and returns a presigned URL. The app uploads the original directly to S3.',
            'An S3 event triggers processing workers, which validate the file, strip metadata, generate renditions (and transcode video), write them to S3, and mark the media `ready`.',
            'Creating a post references ready media IDs; the post service stores the post and triggers feed fan-out (hybrid, as in the news feed problem).',
            'The feed returns post metadata with CDN URLs for each rendition; the app picks the size that fits the screen and the CDN serves it from a nearby edge.'
          ]
        },
        deep: [
          {
            q: 'How do media uploads avoid overloading our servers?',
            context: '1,200 uploads per second averaging 2 MB, with occasional multi-GB videos.',
            options: [
              { name: 'Upload through the API service', verdict: 'weak', text: 'API servers spend their capacity relaying bytes and break on large videos.' },
              { name: 'Presigned direct uploads with multipart for video', verdict: 'best', text: 'Clients upload straight to S3 with presigned URLs; large videos use multipart uploads with per-part URLs so they can resume. Processing starts from the S3 event, not a client claim, so a post can only reference media that actually arrived and passed validation.' }
            ]
          },
          {
            q: 'How does one upload become images every device can load fast?',
            context: 'A 12-megapixel photo is far too big for a feed thumbnail on a phone.',
            options: [
              { name: 'Serve the original everywhere', verdict: 'weak', text: 'Wastes bandwidth, slows scrolling, and burns users\' data plans.' },
              { name: 'Generate renditions asynchronously', verdict: 'best', text: 'Workers produce a fixed set of sizes (thumbnail, small, medium, large) in modern formats such as WebP or AVIF with JPEG fallback, and multi-bitrate segments for video. Each rendition has a deterministic key, so reprocessing is idempotent. The app requests the rendition that matches its screen density.' }
            ]
          },
          {
            q: 'How do we serve media quickly worldwide?',
            context: 'Feed reads hit 115K per second, each with several images.',
            options: [
              { name: 'Serve media from S3 in one region', verdict: 'weak', text: 'High latency far from the region and high egress cost.' },
              { name: 'CDN in front of S3, with prefetching', verdict: 'best', text: 'Media URLs point at a CDN; renditions are immutable, so they can be cached for a long time. An origin shield collapses misses. The app prefetches images for the next few posts while the user scrolls, so they appear instantly.' }
            ]
          }
        ]
      },
      points: [
        'Upload media directly to object storage with presigned URLs; start processing from storage events.',
        'Generate immutable renditions in modern formats and let clients pick the right size.',
        'Serve all media through a CDN with long cache lifetimes and prefetch upcoming images.',
        'Reuse the hybrid fan-out from the news feed for feed assembly.',
        'Store media metadata and processing status separately from the bytes.'
      ],
      tip: 'Keep the feed discussion short if you have already covered it, and say so: "feed assembly is the same hybrid fan-out as a news feed, so let me spend the time on the media pipeline."',
      related: ['design-news-feed', 'large-blobs', 'cdn', 'object-storage']
    },
    {
      id: 'design-live-comments',
      title: 'Design Live Comments',
      short: 'Live comments',
      level: 2,
      tags: ['real-time', 'sse', 'pub/sub', 'fan-out', 'live video'],
      summary: 'Viewers of a live video post comments and see everyone else\'s comments within a second or two. The challenge is broadcasting a stream of comments to millions of concurrent viewers spread across many servers.',
      details: [
        'During a popular live stream, millions of people watch at once and thousands of comments arrive per second. Every viewer needs a near-real-time stream of new comments, and newcomers want to scroll back through recent ones. Writes are modest; the fan-out of reads is huge.',
        'The design choices are the client protocol (SSE fits naturally, because viewers mostly receive), how a new comment reaches all the servers holding viewers\' connections, and what to do when there are more comments than anyone can read.'
      ],
      design: {
        functional: [
          'Viewers can post comments on a live video.',
          'Viewers see new comments in near real time.',
          'Viewers who join late can load comments posted before they joined.'
        ],
        nonFunctional: [
          'New comments reach viewers within about 2 seconds.',
          'Support millions of concurrent viewers on a single popular video and thousands of comments per second.',
          'Availability over consistency; small ordering differences between viewers are acceptable.'
        ],
        outOfScope: ['the video streaming itself', 'reactions and emojis', 'moderation pipelines (mention briefly)'],
        scale: c`
Concurrent viewers (one big stream): 5M
Comments: 5K/s → each must reach 5M viewers = 25B deliveries/s if sent individually
→ must batch and sample; a viewer can read maybe 5-10 comments/s
`,
        entities: [
          ['Live video', 'ID, owner, status.'],
          ['Comment', 'ID (time-ordered), video ID, author, text, created at.'],
          ['Viewer connection', 'Which real-time server holds which viewer, watching which video.']
        ],
        api: c`
POST /videos/{videoId}/comments          { "text": "what a goal!" }    -> 201 { "commentId": "c_..." }
GET  /videos/{videoId}/comments?before=c_9912&limit=50                  -> older comments
GET  /videos/{videoId}/comments/stream   Accept: text/event-stream      -> SSE stream of new comments
`,
        hld: {
          layers: [
            ['client:Viewers'],
            ['edge:L7 load balancer'],
            ['svc:Comment service', 'svc:Real-time servers (SSE)'],
            ['db:Comments DB (by video, time)', 'cache:Pub/sub (channel per video)']
          ],
          steps: [
            'A viewer posts a comment over a normal HTTP request. The comment service validates it, stores it in a table partitioned by video ID and sorted by comment ID, then publishes it to the video\'s pub/sub channel.',
            'Viewers open an SSE connection to a real-time server for the video. Each real-time server subscribes to the channels of the videos its viewers are watching.',
            'When a comment is published, each subscribed real-time server forwards it to its local viewers, batching several comments per write.',
            'Late joiners load recent history from the comments table with cursor pagination, then switch to the live stream.'
          ]
        },
        deep: [
          {
            q: 'Which protocol should deliver comments to viewers?',
            context: 'Viewers receive far more than they send.',
            options: [
              { name: 'Short polling every few seconds', verdict: 'weak', text: 'Millions of viewers polling every 2 seconds means millions of requests per second, mostly empty or redundant, plus up to 2 seconds of added delay.' },
              { name: 'WebSockets', verdict: 'ok', text: 'Works well and gives low latency, but bidirectional connections are more than needed; posting is rare and works fine over plain HTTP.' },
              { name: 'Server-Sent Events', verdict: 'best', text: 'SSE streams comments from server to client over plain HTTP, reconnects automatically, and resumes from `Last-Event-ID`. Posting uses ordinary POST requests. It is simpler to operate through proxies and load balancers than WebSockets.' }
            ]
          },
          {
            q: 'How does a new comment reach viewers spread across thousands of servers?',
            context: 'A video\'s viewers are connected to many different real-time servers.',
            options: [
              { name: 'Every server subscribes to every video', verdict: 'weak', text: 'Each server receives every comment for every live video, most of which none of its viewers want. It does not scale with the number of streams.' },
              { name: 'Subscribe per video on demand', verdict: 'ok', text: 'A server subscribes to a video\'s channel when its first viewer of that video connects and unsubscribes when the last leaves. Much better, but a popular video still has viewers on nearly every server.' },
              { name: 'Route viewers by video with consistent hashing', verdict: 'best', text: 'The load balancer routes viewers to real-time servers by hashing the video ID, so a video\'s viewers concentrate on a small, dedicated set of servers. Each server subscribes only to its videos, and pub/sub traffic per comment is proportional to the servers for that video rather than the whole fleet. Very popular videos get more servers by hashing to a group.' }
            ]
          },
          {
            q: 'What if comments arrive faster than anyone can read them?',
            context: 'At 5K comments per second, no human can read the stream.',
            options: [
              { name: 'Deliver every comment to everyone', verdict: 'weak', text: 'Billions of tiny messages per second, a firehose nobody can read, and clients that cannot keep up.' },
              { name: 'Batch, sample and prioritise', verdict: 'best', text: 'Real-time servers send one batch every few hundred milliseconds instead of one message per comment. Above a readable rate, sample the stream per viewer, prioritising comments from friends, the creator and highly reacted comments. Everything is still stored, so the full history is available on scroll-back.' }
            ]
          }
        ]
      },
      points: [
        'Post comments over HTTP; stream them to viewers with SSE.',
        'Store comments partitioned by video and ordered by time-sortable ID for history and catch-up.',
        'Use pub/sub per video, and route viewers by video ID so each comment reaches only the relevant servers.',
        'Batch deliveries and sample overwhelming streams per viewer; keep the full history in storage.',
        'Clients resume with Last-Event-ID or the last comment ID after reconnecting.'
      ],
      tip: 'Do the 25 billion deliveries per second calculation out loud. It instantly justifies batching and sampling, and it is a memorable moment in the interview.',
      related: ['realtime-updates', 'networking-essentials', 'design-whatsapp', 'redis']
    },
    {
      id: 'design-post-search',
      title: 'Design Post Search',
      short: 'Post search',
      level: 3,
      tags: ['search', 'inverted index', 'ranking', 'indexing pipeline'],
      summary: 'Let users search billions of social posts by keyword and sort results by recency or popularity, with new posts and likes reflected within a minute. The core is building and updating an inverted index at very high write rates.',
      details: [
        'Search over social content differs from document search: the corpus grows by a billion posts a day, popularity (likes) changes constantly, and most queries care about recent content. Saying "use Elasticsearch" is a reasonable start, but interviewers usually want you to explain how the index works and how it stays fresh under heavy write load.',
        'Work through how posts become index entries, how two sort orders (recency and likes) are served, how multi-word queries are answered, and how likes, which far outnumber posts, are folded in without overwhelming the index.'
      ],
      design: {
        functional: [
          'Users can create and like posts.',
          'Users can search posts by one or more keywords.',
          'Results can be sorted by recency or by number of likes.'
        ],
        nonFunctional: [
          'Search returns in under 500 ms.',
          'New posts are searchable within about a minute; like counts can lag slightly.',
          'Scale: about 1B new posts and 10B likes per day; all historical posts are searchable.',
          'Availability over consistency.'
        ],
        outOfScope: ['personalised ranking', 'fuzzy matching and typo correction', 'privacy filtering details (mention as a filter step)'],
        scale: c`
Posts: 1B/day ≈ 12K/s, ~10 indexable terms each → 120K index inserts/s
Likes: 10B/day ≈ 115K/s → updating every term's score per like ≈ 1.2M index updates/s ✗
Searches: ~1B/day ≈ 12K/s, heavily skewed to popular and recent queries
`,
        entities: [
          ['Post', 'ID (time-ordered), author, text, created at, like count.'],
          ['Like', 'User and post.'],
          ['Index entry', 'Term → posting list of post IDs, ordered by time and separately by likes.']
        ],
        api: c`
POST /posts                    { "text": "Trying the new Kafka release" }
POST /posts/{postId}/likes
GET  /search?q=kafka+release&sort=recent&cursor=...   -> { results[], nextCursor }
GET  /search?q=kafka&sort=likes
`,
        hld: {
          layers: [
            ['client:Users'],
            ['edge:API gateway'],
            ['svc:Post service', 'svc:Like service', 'svc:Search service'],
            ['db:Posts DB', 'queue:Kafka (posts, likes)', 'cache:Query cache'],
            ['worker:Indexers', 'search:Inverted index (sharded by term)', 'blob:Cold index segments']
          ],
          steps: [
            'Posts and likes are stored by their services and published to Kafka.',
            'Indexers tokenise each new post (lowercase, strip punctuation, optional stemming) and add the post ID to each term\'s posting lists: one ordered by time, one ordered by like count.',
            'The search service tokenises the query, reads the posting lists for each term from the right index shards, intersects them for multi-term queries, and hydrates the top results from a post cache.',
            'Popular queries are cached for a few seconds; older index segments live on cheaper storage and are searched only when the user pages deep.'
          ]
        },
        deep: [
          {
            q: 'How do we build the index?',
            context: 'Billions of posts; queries must not scan text.',
            options: [
              { name: 'SQL `LIKE \'%term%\'` on the posts table', verdict: 'weak', text: 'A leading wildcard cannot use a B-tree index, so every query scans the table.' },
              { name: 'Elasticsearch', verdict: 'ok', text: 'A distributed inverted index with relevance scoring, fed from Kafka. A valid answer, but you still need to explain sharding, refresh behaviour and how high-churn like counts are handled.' },
              { name: 'Custom inverted index sharded by term', verdict: 'best', text: 'For each term keep two posting lists: post IDs by creation time, and post IDs scored by likes, for example in Redis sorted sets or a key-value store, sharded by term hash. Very common terms get extra sub-shards. Recent data stays in memory; older segments move to disk or blob storage. This makes the read path, the update path and the costs explicit.', code: { lang: 'redis', src: c`
ZADD idx:recent:kafka 1765180800 p_981      # score = created time
ZADD idx:likes:kafka 0 p_981                 # score = like count (updated in batches)
ZREVRANGE idx:recent:kafka 0 49              # newest 50 posts containing "kafka"
` } }
            ]
          },
          {
            q: 'How do we keep "sort by likes" fresh at 115K likes per second?',
            context: 'Each like would update the post\'s score in the list of every term it contains.',
            options: [
              { name: 'Update every term\'s score on every like', verdict: 'weak', text: 'Over a million index writes per second, concentrated on viral posts.' },
              { name: 'Batch like counts and update in steps', verdict: 'best', text: 'Aggregate likes per post in a stream processor and push index updates periodically, or only when a post crosses a threshold (10, 100, 1,000 likes, and so on). At query time, fetch more candidates than needed from the likes list and re-rank them using exact current counts from the like counter. Ordering stays approximately right, writes drop by orders of magnitude, and the top results are exact.' }
            ]
          },
          {
            q: 'How do we answer multi-word queries quickly?',
            context: '"kafka release" needs posts containing both terms.',
            options: [
              { name: 'Fetch both full posting lists and intersect', verdict: 'ok', text: 'Correct, but posting lists for common words can hold billions of entries.' },
              { name: 'Bounded intersection plus caching', verdict: 'best', text: 'Start from the rarest term\'s list and check membership in the others, walking in sort order and stopping once you have a page of results. Optionally index common bigrams ("kafka release") as their own terms. Cache results for popular queries with a short TTL, which absorbs most traffic during trending events.' }
            ]
          }
        ]
      },
      points: [
        'An inverted index maps each term to posting lists; keep one ordered by time and one by likes.',
        'Shard the index by term, sub-shard very common terms, and tier old segments to cheaper storage.',
        'Feed the index from Kafka so posting and liking stay decoupled from indexing.',
        'Batch like-count updates and re-rank top candidates with exact counts at query time.',
        'Intersect from the rarest term, stop early, and cache popular queries briefly.'
      ],
      tip: 'If the interviewer says "assume no Elasticsearch", it means "explain the inverted index". Draw term → posting list, show the two sort orders, and talk about the write volume.',
      related: ['elasticsearch', 'database-indexing', 'kafka', 'scaling-writes']
    },
    {
      id: 'design-youtube',
      title: 'Design a Video Platform (YouTube)',
      short: 'Video platform (YouTube)',
      level: 2,
      tags: ['video', 'transcoding', 'adaptive bitrate', 'cdn', 'resumable upload'],
      summary: 'Users upload videos and millions stream them on every kind of device and network. The interesting parts are resumable uploads of huge files, a parallel transcoding pipeline, and adaptive-bitrate streaming through a CDN.',
      details: [
        'Video platforms move enormous amounts of data in both directions. Uploads can be tens of gigabytes. Each upload must be processed into many resolutions and formats. Playback must start quickly and adapt to bandwidth that changes from second to second.',
        'Keep search, recommendations, comments and monetisation out of scope. Focus on the upload path, the processing pipeline and the playback path, and make it clear which component handles the heavy bytes at each step.'
      ],
      design: {
        functional: [
          'Users can upload videos.',
          'Users can watch videos, with playback quality adapting to their network.'
        ],
        nonFunctional: [
          'Support uploads of very large files (tens of GB), resumable after interruptions.',
          'Playback starts within about 2 seconds and adapts smoothly to bandwidth.',
          'Availability over consistency: a new video may take minutes to become watchable.',
          'Scale: about 1M uploads and 1B+ views per day.'
        ],
        outOfScope: ['search and recommendations', 'comments and likes', 'live streaming', 'ads and monetisation'],
        scale: c`
Uploads: 1M/day × 500 MB avg = 500 TB/day raw
Renditions (~6 bitrates) roughly double storage → ~1 PB/day
Views: 1B/day; avg 5 min at 3 Mbps ≈ 110 MB/view → ~110 PB/day egress → CDN essential
`,
        entities: [
          ['User', 'Uploader and viewer.'],
          ['Video', 'Metadata: title, description, uploader, status, duration.'],
          ['Rendition / manifest', 'Per resolution: segment list and playlist location in object storage.']
        ],
        api: c`
POST /videos                 { "title": "Alps timelapse", "size": 21474836480 }
-> 201 { "videoId": "v_3", "uploadId": "...", "partUrls": [...] }        # presigned multipart
POST /videos/{videoId}/complete   { "parts": [{ "n": 1, "etag": "..." }, ...] }
GET  /videos/{videoId}            -> { metadata, "manifestUrl": "https://cdn.example.com/v_3/master.m3u8" }
`,
        hld: {
          layers: [
            ['client:Uploader', 'client:Viewer player'],
            ['edge:API gateway', 'edge:CDN'],
            ['svc:Video service'],
            ['db:Video metadata DB', 'blob:S3 raw uploads', 'blob:S3 segments + manifests'],
            ['queue:Processing workflow', 'worker:Transcoding workers']
          ],
          steps: [
            'The uploader requests a multipart upload and receives presigned part URLs; parts go straight to S3 in parallel and can resume after failures.',
            'Upload completion starts a processing workflow: split the video into chunks, transcode chunks in parallel into several resolutions and bitrates, package them as HLS or DASH segments, and write manifests.',
            'When all renditions are ready, the video service marks the video as published.',
            'The player fetches metadata and the master manifest, then requests segments from the CDN, switching bitrate every few seconds based on measured bandwidth.'
          ]
        },
        deep: [
          {
            q: 'How do we accept uploads of tens of gigabytes?',
            context: 'Uploads take a long time and networks drop.',
            options: [
              { name: 'POST the file to the API', verdict: 'weak', text: 'Servers relay terabytes, requests time out, and any interruption restarts the upload.' },
              { name: 'Presigned multipart, resumable uploads', verdict: 'best', text: 'Split the file into parts (say 16 to 64 MB), upload them in parallel straight to S3, and record completed parts so the client can resume. The API only issues URLs and records progress.' }
            ]
          },
          {
            q: 'How do we transcode quickly?',
            context: 'Transcoding a two-hour 4K video into six renditions on one machine can take hours.',
            options: [
              { name: 'One worker transcodes the whole file', verdict: 'weak', text: 'Slow, and a crash near the end wastes all the work.' },
              { name: 'Split into segments and transcode in parallel', verdict: 'best', text: 'Split the source at keyframes into short chunks, fan out (chunk, rendition) tasks to many workers, then stitch and package. A workflow engine or DAG orchestrator tracks each step, retries failed tasks individually, and records progress. Processing time drops from hours to minutes, and failures cost only one chunk.' }
            ]
          },
          {
            q: 'How does playback start fast and stay smooth on any network?',
            context: 'Viewers range from fibre to congested mobile networks.',
            options: [
              { name: 'Download the whole file before playing', verdict: 'weak', text: 'Long waits, wasted bandwidth for viewers who stop early, and no adaptation.' },
              { name: 'Adaptive bitrate streaming via CDN', verdict: 'best', text: 'Encode several renditions split into segments of a few seconds, listed in HLS or DASH manifests. The player starts with a low bitrate for a fast start, measures throughput, and switches renditions between segments. Segments are immutable and cached on the CDN, so popular videos never touch the origin; long-tail videos are fetched from S3 through an origin shield.', code: { lang: 'text', src: c`
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p/playlist.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720
720p/playlist.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p/playlist.m3u8
` } }
            ]
          }
        ]
      },
      points: [
        'Presigned multipart uploads keep huge files off your servers and make them resumable.',
        'Split videos into chunks and transcode in parallel under a workflow orchestrator.',
        'Package renditions as HLS or DASH segments with manifests for adaptive bitrate playback.',
        'Serve segments from a CDN; immutable segments cache perfectly for popular videos.',
        'Track processing status separately so videos publish only when all renditions are ready.'
      ],
      tip: 'Estimate egress. At around 100 PB per day, it is obvious why video platforms depend on CDNs and even place cache servers inside ISP networks.',
      related: ['large-blobs', 'cdn', 'object-storage', 'multi-step-processes']
    },
    {
      id: 'design-top-k',
      title: 'Design Top-K Videos',
      short: 'Top-K videos',
      level: 3,
      tags: ['stream processing', 'top-k', 'sliding windows', 'heaps', 'kafka'],
      summary: 'Return the most-viewed videos over the last hour, day, month and all time, from a stream of hundreds of thousands of view events per second, with results no more than about a minute old.',
      details: [
        'Top-K is a stream-aggregation problem. Every view is an event; the system must count views per video over several time windows and continuously maintain the K largest. Storing every view in a database and running `ORDER BY count DESC` does not work at this volume.',
        'The deep dives are counting at high throughput, maintaining sliding windows exactly, and combining partial top-K lists from many partitions. Mention approximate techniques (Count-Min Sketch) as an option if memory or accuracy requirements allow.'
      ],
      design: {
        functional: [
          'Clients can query the top K most-viewed videos (K up to 1,000) for the last hour, last day, last month and all time.',
          'Each result includes the video\'s view count for that window.'
        ],
        nonFunctional: [
          'Results reflect views from up to about a minute ago.',
          'Queries return in under 100 ms.',
          'Counts are exact for the windows offered (no sampling).',
          'Scale to about 70B views per day across billions of videos.'
        ],
        outOfScope: ['arbitrary time ranges', 'per-region or per-category rankings (mention as an extension)', 'bot and fraud filtering'],
        scale: c`
Views: 70B/day ≈ 800K/s avg, ~2M/s peak
Videos: ~4B → counters: 4B × 8 B ≈ 32 GB per window (fits across a few machines)
Queries: cacheable; results change at most once per minute
`,
        entities: [
          ['View event', 'Video ID and timestamp.'],
          ['Video counts', 'Per video, per window.'],
          ['Top-K list', 'Per window, the K highest videos and counts.']
        ],
        api: c`
GET /views/top?window=1h&k=100
-> 200 { "window": "1h", "asOf": "2026-12-08T10:41:00Z",
         "videos": [{ "videoId": "v_9", "views": 1834412 }, ...] }
`,
        hld: {
          layers: [
            ['client:Players (view events)'],
            ['svc:View ingestion'],
            ['queue:Kafka (keyed by video ID)'],
            ['worker:Counters (Flink, per partition)'],
            ['cache:Top-K cache (Redis)', 'db:Counts snapshots'],
            ['svc:Top-K API']
          ],
          steps: [
            'Players report views to the ingestion service, which publishes them to Kafka keyed by video ID, so all views of one video land in one partition.',
            'Each stream-processing task owns a set of partitions. It keeps per-video counts for each window and a local top-K heap per window, updated as counts change.',
            'Every few seconds each task emits its local top-K lists; an aggregator merges them into global top-K lists per window and writes them to Redis.',
            'The API serves results straight from Redis; counts are checkpointed so tasks can recover.'
          ]
        },
        deep: [
          {
            q: 'How do we count 800K views per second?',
            context: 'Each view must be counted exactly in several windows.',
            options: [
              { name: 'Increment a database row per view', verdict: 'weak', text: 'Hundreds of thousands of row updates per second, concentrated on popular videos, overwhelm any single database.' },
              { name: 'Partitioned stream counting with batching', verdict: 'best', text: 'Key the Kafka topic by video ID so each video\'s views go to exactly one processing task, which counts in memory (checkpointed for recovery). Because each task sees all views for its videos, its counts are complete and no cross-task coordination is needed. Add partitions and tasks to scale.' }
            ]
          },
          {
            q: 'How do we maintain sliding windows such as "last hour"?',
            context: 'Views must enter and leave each window at the right time.',
            options: [
              { name: 'Recompute from raw events every minute', verdict: 'weak', text: 'Re-reading an hour, a day or a month of events each minute is enormously wasteful.' },
              { name: 'Per-minute buckets with add and expire', verdict: 'best', text: 'Count each video\'s views in per-minute buckets. A window\'s count is the sum of its buckets: as a minute enters the window its counts are added, and as a minute falls off its counts are subtracted. Equivalently, consume the stream twice: once to add each view at its event time, and once with an offset of the window length to subtract it. Coarser buckets (hours, days) keep the month window cheap.' }
            ]
          },
          {
            q: 'How do we find the global top K?',
            context: 'Counts are spread across many tasks.',
            options: [
              { name: 'Sort all videos globally on each query', verdict: 'weak', text: 'Billions of entries sorted per query is impossible at 100 ms.' },
              { name: 'Local heaps, global merge, cached result', verdict: 'best', text: 'Each task keeps a min-heap of its K largest videos per window. Because a video lives in exactly one task, the global top K must be among the union of local top-K lists, so merging P lists of K entries gives the exact answer. Run the merge every few seconds and cache it; queries never touch the counters.', code: { lang: 'py', src: c`
def global_top_k(local_lists, k):
    # each local list: [(views, video_id), ...] of size <= k, from a disjoint set of videos
    return heapq.nlargest(k, itertools.chain.from_iterable(local_lists))
` } },
              { name: 'Count-Min Sketch with a heap', verdict: 'ok', text: 'If exact counts are not required and memory is tight, a sketch per window plus a heap of heavy hitters gives approximate top K in fixed memory. State the trade-off.' }
            ]
          }
        ]
      },
      points: [
        'Partition view events by video ID so each processing task owns complete counts for its videos.',
        'Use per-minute (and coarser) buckets that are added and expired to maintain sliding windows.',
        'Keep local top-K heaps per task; merging them gives the exact global top K.',
        'Precompute results every few seconds and serve them from a cache.',
        'Offer Count-Min Sketch plus a heap when approximate answers are acceptable.'
      ],
      tip: 'Clarify early whether counts must be exact and whether windows are sliding or fixed (calendar hours). The answers change the design significantly, and asking shows good problem navigation.',
      related: ['flink', 'kafka', 'big-data-structures', 'design-ad-click-aggregator']
    },
    {
      id: 'design-news-aggregator',
      title: 'Design a News Aggregator (Google News)',
      short: 'News aggregator',
      level: 2,
      tags: ['ingestion', 'crawling', 'deduplication', 'caching', 'feeds'],
      summary: 'Collect articles from thousands of publishers, group duplicate coverage of the same story, and serve fresh category and regional feeds to millions of readers, with spikes during breaking news.',
      details: [
        'A news aggregator has two halves with very different shapes. **Ingestion** is a background pipeline that discovers new articles from publishers (feeds, sitemaps, crawling), extracts and normalises them, and groups articles about the same story. **Serving** is a read-heavy path where millions of users load the same few feeds, so caching does most of the work.',
        'Good deep dives: how to discover new articles quickly without hammering publishers, how to serve feeds fast and survive breaking-news spikes, and how to cluster duplicate coverage.'
      ],
      design: {
        functional: [
          'Users can view a feed of recent articles, filtered by category and region.',
          'Users can open an article, which takes them to the publisher\'s site.',
          'Coverage of the same story from different publishers is grouped together.'
        ],
        nonFunctional: [
          'Freshness: new articles appear within about 30 minutes of publication (faster for major publishers).',
          'Feeds load in under 200 ms.',
          'Handle traffic spikes of 10x during breaking news.',
          'Availability over consistency.'
        ],
        outOfScope: ['personalised recommendations', 'paywalls and subscriptions', 'comments'],
        scale: c`
Publishers: 50K; new articles: ~2M/day ≈ 25/s (ingestion is small)
Readers: 100M DAU × 10 feed loads = 1B/day ≈ 12K/s avg, 120K/s during breaking news
Distinct feeds: ~50 regions × 20 categories = 1,000 → extremely cacheable
`,
        entities: [
          ['Publisher', 'Feed URLs, crawl schedule, region, reliability.'],
          ['Article', 'URL, title, snippet, thumbnail, publisher, published time, categories, story ID.'],
          ['Story', 'A cluster of articles covering the same event.']
        ],
        api: c`
GET /feed?region=us&category=technology&cursor=...   -> { stories: [{ storyId, headline, articles[] }], nextCursor }
GET /articles/{articleId}/open                        -> 302 Location: https://publisher.example/story
`,
        hld: {
          layers: [
            ['ext:Publisher feeds and sites'],
            ['worker:Fetch scheduler + fetchers', 'worker:Parse / classify / cluster'],
            ['db:Articles + stories DB', 'blob:Thumbnails (S3)'],
            ['worker:Feed builder', 'cache:Feed cache (Redis)'],
            ['edge:CDN', 'svc:Feed service'],
            ['client:Readers']
          ],
          steps: [
            'A scheduler decides when to check each publisher, based on how often it publishes; fetchers pull RSS or Atom feeds and sitemaps, and receive push notifications where publishers support them.',
            'New articles are fetched, parsed into title, snippet and image, classified by category and region, and assigned to a story cluster; thumbnails are resized into S3.',
            'A feed builder maintains a sorted list of story IDs per region and category in Redis whenever articles arrive.',
            'The feed service reads those lists, hydrates stories from a cache, and returns responses that the CDN caches for a short time.'
          ]
        },
        deep: [
          {
            q: 'How do we discover new articles quickly from 50,000 publishers?',
            context: 'Some publish every minute, others once a week.',
            options: [
              { name: 'Crawl every publisher\'s homepage every few minutes', verdict: 'weak', text: 'Wasteful for slow publishers, heavy on everyone, and parsing homepages is brittle.' },
              { name: 'Poll RSS feeds on a fixed schedule', verdict: 'ok', text: 'Feeds are structured and cheap to parse. A fixed interval is either too slow for busy publishers or wasteful for quiet ones.' },
              { name: 'Push where available, adaptive polling elsewhere', verdict: 'best', text: 'Subscribe to push notifications (WebSub) from publishers that support them. For the rest, poll feeds at an interval adapted to each publisher\'s observed publishing rate, using conditional requests (`If-Modified-Since`, ETags) so unchanged feeds cost almost nothing. Respect robots.txt and per-publisher rate limits.' }
            ]
          },
          {
            q: 'How do feeds stay fast during a breaking-news spike?',
            context: 'Traffic jumps tenfold within minutes, almost all for the same few feeds.',
            options: [
              { name: 'Query the database for each feed request', verdict: 'weak', text: 'Sorting recent articles per request at 120K QPS overloads the database exactly when it matters most.' },
              { name: 'Precomputed lists plus CDN caching', verdict: 'best', text: 'Keep each feed as a precomputed sorted set of story IDs in Redis, updated on ingestion. Feed responses are identical for everyone in the same region and category, so cache them at the CDN for 30 to 60 seconds with `stale-while-revalidate`. A spike then mostly hits the CDN, and request coalescing prevents stampedes on expiry.' }
            ]
          },
          {
            q: 'How do we group coverage of the same story?',
            context: 'Hundreds of outlets publish their own article about the same event.',
            options: [
              { name: 'Exact URL or title matching', verdict: 'weak', text: 'Different outlets use different headlines, so almost nothing groups.' },
              { name: 'Near-duplicate detection on text', verdict: 'best', text: 'Compute a similarity signature for each article (MinHash or SimHash over title and lead text, or a text embedding) and compare it with recent story clusters, for example those from the last 48 hours in the same category. Join the closest cluster above a threshold, or start a new one. Pick the cluster headline from the most authoritative or earliest source.' }
            ]
          }
        ]
      },
      points: [
        'Separate a modest ingestion pipeline from a very read-heavy serving path.',
        'Discover articles with push where possible and adaptive, conditional polling elsewhere.',
        'Precompute feeds per region and category, and cache responses at the CDN with short TTLs.',
        'Cluster duplicate coverage with MinHash, SimHash or embeddings against recent stories.',
        'Use stale-while-revalidate and request coalescing to absorb breaking-news spikes.'
      ],
      tip: 'Point out how few distinct feeds there are (regions times categories). It makes the CDN caching argument immediately convincing.',
      related: ['design-web-crawler', 'cdn', 'scaling-reads', 'vector-databases']
    },
    {
      id: 'design-tinder',
      title: 'Design a Dating App (Tinder)',
      short: 'Dating app (Tinder)',
      level: 2,
      tags: ['geo search', 'matching', 'consistency', 'bloom filter', 'precomputation'],
      summary: 'Show users a stack of nearby profiles matching their preferences, record swipes, and detect mutual likes instantly and exactly once. It mixes geospatial search, high write volume and a small but strict consistency requirement.',
      details: [
        'Users set preferences (age range, distance, gender), then swipe through a stack of candidates. A right swipe from both sides creates a match, and both users must be notified, even if they swiped within milliseconds of each other. Swipes are frequent: tens of thousands per second at scale.',
        'The deep dives are making match detection correct under concurrency, serving the candidate stack quickly, and never showing a profile the user has already swiped on.'
      ],
      design: {
        functional: [
          'Users can create a profile and set preferences (age, distance, interests).',
          'Users can view a stack of nearby candidates that match their preferences.',
          'Users can swipe right (like) or left (pass) on each candidate.',
          'Users are notified when a mutual like creates a match.'
        ],
        nonFunctional: [
          'Match detection is strongly consistent: a mutual like always produces exactly one match, notified to both.',
          'The candidate stack loads in under 300 ms.',
          'Scale: about 20M daily users and 2B swipes per day.',
          'Users never see the same profile twice.'
        ],
        outOfScope: ['chat after matching', 'ranking and recommendation models', 'payments and premium features'],
        scale: c`
Swipes: 20M users × 100/day = 2B/day ≈ 23K writes/s
Swipe record ~50 B → 100 GB/day → partitioned store
Stack loads: 20M × 10/day = 200M/day ≈ 2.3K/s
`,
        entities: [
          ['Profile', 'User, photos, bio, age, gender, location.'],
          ['Preferences', 'Age range, maximum distance, interested-in.'],
          ['Swipe', 'Swiper, target, decision, time.'],
          ['Match', 'The two users and when they matched.']
        ],
        api: c`
GET  /candidates?lat=40.71&lng=-74.00   -> Profile[] (next stack)
POST /swipes   { "targetUserId": "u_88", "decision": "like" }   -> { "matched": true }
GET  /matches                           -> Match[]
`,
        hld: {
          layers: [
            ['client:Mobile app'],
            ['edge:API gateway'],
            ['svc:Profile service', 'svc:Candidate service', 'svc:Swipe service'],
            ['db:Profiles DB', 'search:Geo index (Elasticsearch)', 'cache:Stack cache', 'db:Swipes (by user pair)'],
            ['ext:Push notifications']
          ],
          steps: [
            'Profiles and preferences live in a database; locations and filterable attributes are indexed in a geo-capable search index.',
            'The candidate service queries the geo index with the user\'s location and preferences, removes already-swiped profiles, and caches a stack of candidates.',
            'A swipe goes to the swipe service, which records it and atomically checks whether the other user already liked back.',
            'On a match, a match record is created and both users get a push notification.'
          ]
        },
        deep: [
          {
            q: 'How do we detect matches exactly once, even when both swipe at the same moment?',
            context: 'If A and B like each other within milliseconds, both requests may see "no like from the other side yet".',
            options: [
              { name: 'Write my swipe, then read the other user\'s swipe', verdict: 'weak', text: 'Two concurrent requests can each write first and read before the other\'s write is visible, so the match is missed; or both can detect it and create two matches.' },
              { name: 'Atomic check-and-set on a per-pair record', verdict: 'best', text: 'Store both directions of a pair in one record keyed by the sorted pair `(min(A,B), max(A,B))`, so all writes for the pair hit the same partition. A single atomic operation (a Redis Lua script, or a conditional update in DynamoDB or a relational database) records my like and returns whether the other side already liked. Exactly one of the two requests sees both likes and creates the match.', code: { lang: 'lua', src: c`
-- KEYS[1] = swipe:{lowId}:{highId}; ARGV[1] = my side ("low" or "high")
redis.call('HSET', KEYS[1], ARGV[1], 'like')
local other = (ARGV[1] == 'low') and 'high' or 'low'
if redis.call('HGET', KEYS[1], other) == 'like' then
  if redis.call('HSETNX', KEYS[1], 'matched', '1') == 1 then
    return 1      -- this request creates the match
  end
end
return 0
` } }
            ]
          },
          {
            q: 'How do we load the candidate stack quickly?',
            context: 'Candidates depend on location, several filters and swipe history.',
            options: [
              { name: 'Query the database with filters on every request', verdict: 'ok', text: 'Works with a geo index, but repeating a filtered geo query plus history filtering on every stack load is slower and costlier than needed.' },
              { name: 'Precompute and cache stacks', verdict: 'best', text: 'Query the geo index (location plus age and gender filters) to build a stack of, say, 200 candidates, filter out swiped profiles, and cache it per user. The app pulls batches of 20 from the cache; a background job refills the stack when it runs low or when the user moves significantly.' }
            ]
          },
          {
            q: 'How do we never show an already-swiped profile?',
            context: 'Active users accumulate tens of thousands of swipes.',
            options: [
              { name: 'Query swipe history for every candidate', verdict: 'ok', text: 'Accurate, but many lookups per stack build.' },
              { name: 'Per-user Bloom filter of swiped IDs', verdict: 'best', text: 'Keep a Bloom filter of swiped user IDs per user (kilobytes each), cached alongside the stack. Candidates in the filter are skipped. A false positive means occasionally skipping someone new, which is acceptable; a false negative cannot happen, so repeats never appear. Rebuild the filter from the swipes table if lost.' }
            ]
          }
        ]
      },
      points: [
        'Key swipes by the sorted user pair and detect matches with one atomic check-and-set.',
        'Use a geo-capable index with preference filters to find candidates.',
        'Precompute candidate stacks per user and refill them in the background.',
        'Filter out swiped profiles with a per-user Bloom filter.',
        'Notify both users on a match via push; the match record is the source of truth.'
      ],
      tip: 'The concurrency bug in match detection is the heart of this problem. Draw the two concurrent requests and show how the per-pair atomic operation makes exactly one of them win.',
      related: ['proximity-search', 'dealing-with-contention', 'big-data-structures', 'redis']
    }
  ]
});
