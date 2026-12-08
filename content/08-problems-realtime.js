DN.track({
  id: 'problems-realtime',
  title: 'Real-time and Location Problems',
  stage: 'Practice problems',
  problems: true,
  blurb: 'Chat, collaborative editing, live games, streaming AI responses, ride hailing, local search, quick delivery and fitness tracking: problems built on persistent connections, server authority, geospatial data and mobile constraints.',
  topics: [
    {
      id: 'design-whatsapp',
      title: 'Design a Messaging App (WhatsApp)',
      short: 'Messaging (WhatsApp)',
      level: 2,
      tags: ['chat', 'websockets', 'delivery guarantees', 'offline', 'pub/sub'],
      summary: 'Deliver one-to-one and group messages in real time, and make sure messages sent while a recipient is offline reach them later, across billions of users and multiple devices each.',
      details: [
        'A messaging app needs low latency when both people are online and guaranteed delivery when they are not. Messages must not be lost, should not be duplicated, and should appear in the right order within each chat. Each user may have several devices, and each device must receive everything.',
        'The design centres on persistent WebSocket connections to a fleet of chat servers, a durable message store, a per-device inbox of undelivered messages, and a way to route a message to whichever server holds the recipient\'s connection.'
      ],
      design: {
        functional: [
          'Users can start one-to-one chats and group chats (up to about 100 members).',
          'Users can send and receive messages in real time.',
          'Users receive messages sent while they were offline (kept for up to 30 days).',
          'Users can send media attachments.'
        ],
        nonFunctional: [
          'Messages are delivered in under 500 ms when the recipient is online.',
          'Guaranteed delivery: no message is lost once the sender sees it as sent.',
          'Scale to around a billion users and tens of billions of messages per day.',
          'Messages are not kept on servers longer than necessary (deleted after delivery, or after 30 days).'
        ],
        outOfScope: ['voice and video calls', 'end-to-end encryption protocol details (mention it briefly)', 'status and stories'],
        scale: c`
Messages: 1B DAU × 40/day = 40B/day ≈ 460K/s avg, ~1M/s peak
Concurrent connections: ~300M → at ~1M per tuned server, a few hundred chat servers (plus headroom)
Undelivered storage: messages kept only until delivered (or 30 days)
`,
        entities: [
          ['User', 'Account.'],
          ['Client', 'A user\'s device; each has its own inbox.'],
          ['Chat', 'One-to-one or group, with participants.'],
          ['Message', 'ID (time-ordered), chat, sender, content or attachment reference, timestamp.'],
          ['Inbox entry', 'A pointer to a message not yet acknowledged by a specific client.']
        ],
        api: c`
# Client → server over WebSocket
WS  sendMessage   { "chatId": "c_9", "clientMsgId": "m-uuid", "content": "hi", "attachments": [] }
WS  createChat    { "participants": ["u_2", "u_3"], "name": "Trip" }
WS  ack           { "messageIds": ["msg_77", "msg_78"] }
# Server → client over WebSocket
WS  newMessage    { "messageId": "msg_77", "chatId": "c_9", "sender": "u_2", "content": "hi" }
# Attachments: presigned upload, then send the object key in a message
POST /attachments  -> { "uploadUrl": "...", "key": "att/9f2..." }
`,
        hld: {
          layers: [
            ['client:Devices'],
            ['edge:L4 load balancer'],
            ['svc:Chat servers (WebSocket)'],
            ['db:Messages + inboxes (Cassandra / DynamoDB)', 'db:Chats + participants', 'cache:Pub/sub (channel per client)', 'blob:S3 attachments'],
            ['ext:Push notifications (APNs / FCM)']
          ],
          steps: [
            'Each device keeps a WebSocket connection to a chat server. On connect, the server subscribes to that client\'s pub/sub channel and delivers anything waiting in the client\'s inbox.',
            'To send, the chat server writes the message and an inbox entry for every recipient device, then acknowledges the sender (the message is now durable).',
            'It then publishes the message to each recipient device\'s channel; the servers holding those connections push it down the socket.',
            'Recipient devices acknowledge receipt; acknowledged inbox entries are deleted. Devices that are offline get a push notification and fetch their inbox when they reconnect.'
          ]
        },
        deep: [
          {
            q: 'How does a message reach the server holding the recipient\'s connection?',
            context: 'Sender and recipient are usually connected to different chat servers.',
            options: [
              { name: 'One big chat server', verdict: 'weak', text: 'Simple routing, but a single machine cannot hold hundreds of millions of connections and is a single point of failure.' },
              { name: 'Consistent hashing of users to servers', verdict: 'ok', text: 'Route each user to a server determined by their ID, so the destination server is computable. Rebalancing on server changes forces many reconnects, and one user\'s devices must all land on the same server.' },
              { name: 'Pub/sub channel per client', verdict: 'best', text: 'Clients connect to any chat server via an L4 load balancer. Each server subscribes to the channels of its connected clients (Redis Pub/Sub, or a similar lightweight broker). Sending publishes to the recipient clients\' channels, and only the servers that hold them receive the message. The inbox, not pub/sub, guarantees delivery, so a missed publish is caught on reconnect.' }
            ]
          },
          {
            q: 'How do we guarantee delivery to offline devices?',
            context: 'Phones go offline constantly; a message must still arrive later, exactly once from the user\'s point of view.',
            options: [
              { name: 'Deliver only to connected clients', verdict: 'weak', text: 'Offline recipients never see the message.' },
              { name: 'Durable message store plus per-device inbox with acks', verdict: 'best', text: 'Persist the message and one inbox entry per recipient device before acknowledging the sender. Deliver live where possible; delete inbox entries only when the device acknowledges them. On reconnect, a device pulls its inbox. A TTL removes entries after 30 days. The client\'s `clientMsgId` makes sender retries idempotent, and recipients dedupe by message ID.', code: { lang: 'cql', src: c`
CREATE TABLE inbox (
  client_id   UUID,
  message_id  TIMEUUID,
  chat_id     UUID,
  PRIMARY KEY (client_id, message_id)
) WITH default_time_to_live = 2592000;      -- 30 days
-- delete per message on ack; reconnect = SELECT ... WHERE client_id = ?
` } }
            ]
          },
          {
            q: 'How do we handle group chats and multiple devices?',
            context: 'A message to a 100-person group, where each member has three devices, means 300 deliveries.',
            options: [
              { name: 'Copy the full message per recipient', verdict: 'ok', text: 'Simple but multiplies storage by the group size.' },
              { name: 'Store once, fan out pointers per device', verdict: 'best', text: 'Store the message once under the chat, and write a small inbox pointer per recipient device. Look up the group\'s participants and their devices from a cached table. Groups are capped (around 100 members here), which bounds fan-out per message. Each device acks independently, so a message read on the phone still reaches the laptop.' }
            ]
          }
        ]
      },
      points: [
        'Keep a WebSocket per device to a fleet of chat servers behind an L4 load balancer.',
        'Make the message durable (message plus per-device inbox entries) before acknowledging the sender.',
        'Route live messages through pub/sub channels per client; the inbox covers anything missed.',
        'Delete inbox entries on device acknowledgement; expire them after 30 days.',
        'Store group messages once and fan out small pointers per recipient device.'
      ],
      tip: 'Walk through the full lifecycle of one message, including the acks: sender to server, server to store, server to recipient, recipient ack, inbox cleanup. That sequence covers most of what interviewers probe.',
      related: ['realtime-updates', 'cassandra', 'message-queues', 'design-live-comments']
    },
    {
      id: 'design-google-docs',
      title: 'Design a Collaborative Editor (Google Docs)',
      short: 'Collaborative editor',
      level: 3,
      tags: ['collaboration', 'operational transformation', 'crdt', 'websockets', 'consistency'],
      summary: 'Several people edit the same document at once and see each other\'s changes and cursors within a fraction of a second, with everyone converging on the same final text. The core is resolving concurrent edits.',
      details: [
        'Two users type at the same moment: one inserts a word at position 10 while the other deletes characters at position 5. If each applies the other\'s edit naively, their copies diverge. A collaborative editor must apply concurrent edits so that every replica ends up identical and nobody\'s intent is lost.',
        'The main approaches are **operational transformation (OT)**, which suits a central server, and **CRDTs**, which suit peer-to-peer and offline-heavy editing. Around that sit routing all editors of a document to one server, storing an append-only operation log with periodic snapshots, and broadcasting ephemeral presence such as cursors.'
      ],
      design: {
        functional: [
          'Users can create and open documents.',
          'Multiple users can edit the same document concurrently.',
          'Users see others\' changes in real time.',
          'Users see the cursor positions and presence of other editors.'
        ],
        nonFunctional: [
          'All editors converge to the same document (eventual consistency).',
          'Edits appear for others within about 100-200 ms.',
          'Durable: acknowledged edits are never lost.',
          'Scale to millions of documents, with up to about 100 concurrent editors per document.'
        ],
        outOfScope: ['rich formatting details', 'comments and suggestions', 'access control beyond basic sharing'],
        entities: [
          ['Document', 'Metadata: owner, title, sharing, current version.'],
          ['Operation', 'An edit (insert or delete at a position), with author, base version and resulting version.'],
          ['Snapshot', 'Full document content at a version, for fast loading.'],
          ['Presence', 'Ephemeral cursor and selection per connected editor.']
        ],
        api: c`
POST /docs                      { "title": "Q1 plan" }          -> { "docId": "d_5" }
GET  /docs/{docId}               -> { metadata, snapshot, version }
WS   /docs/{docId}/session
  → { "type": "op", "baseVersion": 41, "op": { "insert": "hello", "pos": 10 } }
  → { "type": "cursor", "pos": 15 }
  ← { "type": "op", "version": 42, "author": "u_2", "op": {...} }
  ← { "type": "ack", "version": 43 }
`,
        hld: {
          layers: [
            ['client:Editors'],
            ['edge:Load balancer (route by docId)'],
            ['svc:Document service (metadata)', 'svc:Collaboration servers (WebSocket)'],
            ['db:Metadata DB', 'db:Operation log', 'blob:Snapshots', 'db:Coordination (doc → server map)']
          ],
          steps: [
            'Opening a document loads its latest snapshot plus any operations after it, then opens a WebSocket to the collaboration server that owns that document.',
            'Each local edit is applied immediately on the client and sent to the server with the version it was based on.',
            'The server transforms the operation against any operations applied since that version, assigns the next version number, appends it to the operation log, broadcasts it to all other editors and acknowledges the author.',
            'Cursor updates are broadcast but not stored. A background job periodically writes snapshots so the log can be compacted.'
          ]
        },
        deep: [
          {
            q: 'How do we resolve concurrent edits?',
            context: 'Edits made at the same time are based on different versions of the document.',
            options: [
              { name: 'Lock the document or paragraph while someone edits', verdict: 'weak', text: 'Prevents conflicts but destroys the real-time collaborative experience.' },
              { name: 'Last write wins on the whole document', verdict: 'weak', text: 'Concurrent edits silently overwrite each other.' },
              { name: 'Operational transformation with a central server', verdict: 'best', text: 'The server defines a single order of operations. When an operation arrives based on an older version, the server transforms it against every operation applied since, adjusting positions so the author\'s intent is preserved, then applies and broadcasts it. Clients transform incoming operations against their own unacknowledged ones. This is the classic approach for server-centred editors.', code: { lang: 'py', src: c`
def transform(op, applied):
    # op was made without knowing about 'applied'; adjust its position
    if applied.kind == "insert" and applied.pos <= op.pos:
        op.pos += len(applied.text)
    elif applied.kind == "delete" and applied.pos < op.pos:
        op.pos -= min(applied.length, op.pos - applied.pos)
    return op

# doc "abcdef": A inserts "XY" at 2 (v1); B, still on v0, deletes 1 char at 4
# server: transform(B.delete@4, A.insert@2) -> delete@6 → both replicas end equal
` } },
              { name: 'CRDTs', verdict: 'ok', text: 'Give every character a unique, ordered identifier so concurrent operations commute and merge without a central server. Excellent for offline-first and peer-to-peer editing (libraries such as Yjs and Automerge). They carry metadata overhead, and with a central server already present OT is simpler to reason about.' }
            ]
          },
          {
            q: 'How do all editors of one document end up on the same server?',
            context: 'OT needs one place that orders a document\'s operations.',
            options: [
              { name: 'Any server handles any editor, coordinating through the database', verdict: 'weak', text: 'Every operation needs a distributed lock or compare-and-set on the version, adding latency and contention.' },
              { name: 'Route by document ID with a coordination service', verdict: 'best', text: 'Use consistent hashing on the document ID (with the assignment kept in ZooKeeper or etcd) so all editors of a document connect to the same collaboration server, which holds the document in memory and orders its operations. If that server fails, the document is reassigned, the new owner loads the snapshot plus the log, and clients reconnect and resend unacknowledged operations.' }
            ]
          },
          {
            q: 'How do we store an ever-growing history efficiently?',
            context: 'A busy document accumulates hundreds of thousands of operations.',
            options: [
              { name: 'Store only the latest full text on every edit', verdict: 'weak', text: 'Write amplification on every keystroke, and no history for undo or versions.' },
              { name: 'Append-only operation log plus periodic snapshots', verdict: 'best', text: 'Append each operation (small, cheap) to a log keyed by document and version. Periodically write a snapshot of the full content; loading reads the snapshot plus the operations after it, and older operations can be compacted or archived for version history. Batch writes to the log every few hundred milliseconds to reduce load.' }
            ]
          }
        ]
      },
      points: [
        'Apply edits optimistically on the client, and send them with the version they were based on.',
        'A central server with operational transformation orders operations and preserves intent; CRDTs suit offline and peer-to-peer cases.',
        'Route all editors of a document to the same collaboration server via consistent hashing and a coordination service.',
        'Persist an append-only operation log and periodic snapshots for fast loads and history.',
        'Broadcast presence and cursors as ephemeral data that is never persisted.'
      ],
      tip: 'Work one concrete example of transformation (an insert before a delete) on the whiteboard. It proves you understand why naive replay diverges.',
      related: ['realtime-updates', 'consistent-hashing', 'case-figma-multiplayer', 'zookeeper']
    },
    {
      id: 'design-online-chess',
      title: 'Design an Online Chess Platform',
      short: 'Online chess',
      level: 2,
      tags: ['matchmaking', 'game state', 'websockets', 'server authority', 'clocks'],
      summary: 'Pair players of similar strength, run games in real time with legal moves enforced and fair clocks, and update ratings afterwards, for a million games at once.',
      details: [
        'Online chess has a small state per game but strict rules: moves must be legal, applied exactly once and in order, and clocks must be fair even though each player\'s network latency differs. Matchmaking adds a different challenge: pair players quickly without large rating gaps.',
        'The design uses a matchmaking service on Redis sorted sets, an authoritative game server per game reached over WebSockets, a durable move log, and server-side clocks.'
      ],
      design: {
        functional: [
          'Players can request a game for a time control and are matched with an opponent of similar rating.',
          'Players can make moves in real time; illegal moves are rejected.',
          'Each player has a game clock; running out of time loses the game.',
          'Ratings update after each game, and players can view past games.'
        ],
        nonFunctional: [
          'Moves reach the opponent in under 200 ms.',
          'Game state is strongly consistent: no illegal, lost or duplicated moves.',
          'Matchmaking usually finds an opponent within 10 seconds.',
          'Scale to about 1M concurrent games.'
        ],
        outOfScope: ['anti-cheat engine analysis', 'tournaments', 'spectator mode at scale (mention as an extension)'],
        entities: [
          ['Player', 'Rating per time control.'],
          ['Game', 'Players, time control, board state, move list, clocks, status, result.'],
          ['Move', 'Game, sequence number, move notation, server timestamp.'],
          ['Matchmaking ticket', 'Player, rating, time control, request time.']
        ],
        api: c`
POST /matchmaking      { "timeControl": "5+0" }        -> { "ticketId": "t_9" }
WS   /play                                            # matched → server sends gameStarted
  → { "type": "move", "gameId": "g_1", "seq": 14, "move": "e2e4" }
  ← { "type": "moveApplied", "seq": 14, "move": "e2e4", "clocks": { "white": 241200, "black": 255000 } }
  → { "type": "resign" } / { "type": "offerDraw" }
GET  /games/{gameId}   -> moves, result
`,
        hld: {
          layers: [
            ['client:Players'],
            ['edge:Load balancer (route by gameId)'],
            ['svc:Matchmaking service', 'svc:Game servers (WebSocket)', 'svc:Rating service'],
            ['cache:Redis (queues by rating)', 'db:Games + moves DB']
          ],
          steps: [
            'A matchmaking request adds a ticket to a Redis sorted set for the time control, scored by rating. A matcher pairs compatible tickets atomically and creates a game assigned to a game server.',
            'Both players connect to that game server, which holds the game state in memory and is the only authority for that game.',
            'For each move, the server checks it is the player\'s turn and the move is legal, updates the clocks from server timestamps, persists the move with its sequence number, and broadcasts the new state.',
            'When the game ends, the result is stored and a rating update (Elo or Glicko) is published to the rating service.'
          ]
        },
        deep: [
          {
            q: 'How do we match players quickly and fairly?',
            context: 'A fair match means similar ratings, but waiting too long is also bad.',
            options: [
              { name: 'Single FIFO queue per time control', verdict: 'weak', text: 'Fast, but pairs beginners with masters.' },
              { name: 'Sorted set by rating with a widening window', verdict: 'best', text: 'Keep tickets in a Redis sorted set per time control, scored by rating. A matcher looks for the nearest opponent within a rating window that widens with waiting time (for example ±50 at first, ±200 after 20 seconds). Pairing removes both tickets in one atomic Lua script, so a player is never matched twice.', code: { lang: 'redis', src: c`
ZADD mm:5+0 1540 player:17
ZRANGEBYSCORE mm:5+0 1490 1590 LIMIT 0 5    # candidates within ±50
# Lua: ZREM both players; succeed only if both were still present → create the game
` } }
            ]
          },
          {
            q: 'How do we keep game state consistent?',
            context: 'Both clients send moves; networks reorder and retry messages.',
            options: [
              { name: 'Trust clients and relay moves between them', verdict: 'weak', text: 'Clients can send illegal moves, cheat, or diverge after a dropped message.' },
              { name: 'Authoritative game server with sequenced, persisted moves', verdict: 'best', text: 'Exactly one server owns each game (routing by game ID). It validates every move with a rules engine and applies moves in sequence; each move carries the expected sequence number, so a duplicate or out-of-order message is rejected idempotently. Moves are persisted with a conditional write on `(gameId, seq)`, which also prevents two servers from both acting as the owner after a failover.' }
            ]
          },
          {
            q: 'How do we keep clocks fair?',
            context: 'Players have different latencies, and clients can lie.',
            options: [
              { name: 'Clients report their own remaining time', verdict: 'weak', text: 'Trivial to cheat.' },
              { name: 'Server-side clocks with lag compensation', verdict: 'best', text: 'The server deducts time from the player to move between the moment it sent the opponent\'s move and the moment it receives this player\'s move. To avoid penalising slow connections, it subtracts a small, capped allowance based on measured round-trip time. A server timer declares a loss on time, so a disconnected player cannot stop their clock.' }
            ]
          },
          {
            q: 'What happens if a game server fails mid-game?',
            context: 'Thousands of games live on each server.',
            options: [
              { name: 'Abort all games on that server', verdict: 'weak', text: 'Players lose games through no fault of their own.' },
              { name: 'Rebuild games from the move log on another server', verdict: 'best', text: 'Because every move is persisted, a new owner replays the move list to rebuild each game, restores the clocks from the last persisted timestamps, and clients reconnect to it automatically. Clocks are paused for the recovery interval to be fair.' }
            ]
          }
        ]
      },
      points: [
        'Match with Redis sorted sets by rating, widening the window with wait time; pair atomically.',
        'One authoritative server per game validates moves and orders them by sequence number.',
        'Persist each move with a conditional write so duplicates and split ownership are rejected.',
        'Run clocks on the server with capped lag compensation and server-side timeouts.',
        'Recover games after a server failure by replaying the persisted move log.'
      ],
      tip: 'Mention that the board state is tiny (a FEN string plus the move list). It explains why one server can hold many thousands of games in memory, and why replay after failure is cheap.',
      related: ['realtime-updates', 'redis', 'dealing-with-contention', 'design-leetcode']
    },
    {
      id: 'design-chatgpt',
      title: 'Design an AI Chat Assistant (ChatGPT)',
      short: 'AI chat (ChatGPT)',
      level: 3,
      tags: ['llm', 'streaming', 'sse', 'gpu scheduling', 'rate limiting'],
      summary: 'Users chat with a large language model that streams its answer token by token. The system must store conversations, stream responses reliably, and share scarce, expensive GPU capacity fairly among millions of users.',
      details: [
        'An LLM chat product looks like a messaging app, but the "other participant" is an inference cluster that takes seconds to answer and costs real money per token. GPU capacity cannot be scaled instantly, so admission control, batching, prioritisation by plan and rate limiting are central to the design.',
        'Treat the model as a black box served by an inference fleet. Focus on the request path, streaming, conversation storage and context management, and capacity management under load.'
      ],
      design: {
        functional: [
          'Users can start a conversation and send messages.',
          'Responses stream back token by token as they are generated.',
          'Users can view and continue past conversations.'
        ],
        nonFunctional: [
          'Time to first token under about 1 second under normal load.',
          'Responses complete even if the user\'s connection drops briefly.',
          'Fair use: per-user rate limits and priority by subscription tier.',
          'Scale to millions of daily users and hundreds of thousands of concurrent generations.'
        ],
        outOfScope: ['training and fine-tuning', 'tool use and browsing', 'image generation'],
        scale: c`
Messages: 100M/day ≈ 1.2K/s avg, 5K/s peak
Avg response 500 tokens at ~50 tokens/s per stream ≈ 10 s per generation
Concurrent generations at peak ≈ 5K/s × 10 s = 50K streams in flight
GPU capacity is the binding constraint, not web servers
`,
        entities: [
          ['User', 'Plan tier and quotas.'],
          ['Conversation', 'Owner, title, model, created at.'],
          ['Message', 'Conversation, role (user or assistant), content, status, token counts.'],
          ['Usage', 'Tokens consumed per user per period.']
        ],
        api: c`
POST /conversations                                   -> { "conversationId": "cv_1" }
POST /conversations/{id}/messages  { "content": "Explain consistent hashing" }
Accept: text/event-stream
-> 200 (SSE)
   data: {"messageId":"msg_9","delta":"Consistent"}
   data: {"delta":" hashing maps"}
   ...
   data: {"done":true,"usage":{"inputTokens":812,"outputTokens":431}}
GET  /conversations?cursor=...
GET  /conversations/{id}/messages
`,
        hld: {
          layers: [
            ['client:Web / mobile'],
            ['edge:API gateway (auth, rate limits)'],
            ['svc:Chat service', 'svc:Inference router / scheduler'],
            ['db:Conversation store', 'cache:Redis (quotas, stream buffers)', 'queue:Priority queues per model'],
            ['worker:GPU inference servers']
          ],
          steps: [
            'The gateway authenticates the user and checks rate limits and quotas.',
            'The chat service stores the user\'s message, builds the prompt from the conversation context, creates an assistant message with status `generating`, and submits the request to the inference router.',
            'The router places the request on a priority queue for the target model; inference servers pull requests and batch them on GPUs, emitting tokens as they are produced.',
            'Tokens stream back through the chat service to the client over SSE and are appended to a buffer; on completion the full message is saved and usage recorded.'
          ]
        },
        deep: [
          {
            q: 'How do we stream responses reliably?',
            context: 'Generations take seconds; mobile connections drop.',
            options: [
              { name: 'Return the whole response when it is finished', verdict: 'weak', text: 'Users stare at a spinner for 10 seconds or more, and long requests hit gateway timeouts.' },
              { name: 'SSE streaming with server-side persistence and resume', verdict: 'best', text: 'Stream tokens over SSE as they are produced. Generation is decoupled from the connection: tokens are appended to a buffer (Redis, then the database on completion), so if the client disconnects, generation continues and the client reconnects with `Last-Event-ID` or reloads the finished message. Users can also cancel, which stops the generation and saves GPU time.' }
            ]
          },
          {
            q: 'How do we share scarce GPUs fairly under heavy load?',
            context: 'Demand spikes faster than GPU capacity can be added.',
            options: [
              { name: 'Send each request straight to a GPU, one at a time', verdict: 'weak', text: 'GPUs sit underused processing one sequence each, and spikes overload them with no prioritisation.' },
              { name: 'Queue, batch, prioritise and shed load', verdict: 'best', text: 'Inference servers use continuous batching, adding new sequences to the running batch as others finish, to keep GPUs busy. A scheduler pulls from priority queues (paid tiers before free) and applies admission control: when queues grow past a latency budget, it rejects or defers low-priority requests with a clear message, or routes them to a smaller model. Per-user token-bucket limits stop any one user from monopolising capacity.' }
            ]
          },
          {
            q: 'How do we handle long conversations?',
            context: 'Every turn resends the conversation as context, which grows cost and eventually exceeds the model\'s context window.',
            options: [
              { name: 'Always send the full history', verdict: 'weak', text: 'Cost and latency grow every turn, and long chats eventually fail.' },
              { name: 'Trim, summarise and reuse cached prefixes', verdict: 'best', text: 'Keep recent turns verbatim and replace older ones with a running summary once the history exceeds a token budget. Inference servers cache the attention key-value state for repeated prompt prefixes (system prompt plus earlier turns), so follow-up turns in the same conversation skip recomputing the shared prefix. Route a conversation\'s requests to the same server pool when possible to benefit from that cache.' }
            ]
          }
        ]
      },
      points: [
        'Stream tokens over SSE and decouple generation from the client connection so disconnects do not lose answers.',
        'GPU capacity is the bottleneck: use continuous batching, priority queues and admission control.',
        'Rate limit per user by tokens, with priority and quotas by subscription tier.',
        'Manage context with trimming and summaries, and reuse cached prompt prefixes.',
        'Store conversations by user and conversation; save the assistant message on completion with usage.'
      ],
      tip: 'Say early that the scarce resource is GPU time, not web servers. Most of the good design choices follow from that one observation.',
      related: ['realtime-updates', 'design-rate-limiter', 'vector-databases', 'long-running-tasks']
    },
    {
      id: 'design-uber',
      title: 'Design a Ride-Hailing App (Uber)',
      short: 'Ride hailing (Uber)',
      level: 2,
      tags: ['geospatial', 'location updates', 'matching', 'locks', 'redis geo'],
      summary: 'Riders request trips; the system finds nearby available drivers, offers the ride to one driver at a time, and ensures no driver is assigned two rides. It combines high-frequency location writes with strict assignment consistency.',
      details: [
        'Millions of drivers report their location every few seconds, and riders expect a match within seconds. The two hard problems pull in different directions: location data is high-volume and only the latest value matters, while assignment needs strong guarantees so that a driver never receives two simultaneous offers or rides.',
        'Use an in-memory geo index for live locations, a relational database for rides, a short-lived lock per driver during offers, and a durable workflow so ride requests are not lost when drivers decline or time out.'
      ],
      design: {
        functional: [
          'Riders can enter a pickup and destination and get a fare estimate.',
          'Riders can request a ride based on the estimate.',
          'The system matches the rider with a nearby available driver.',
          'Drivers can accept or decline offers and navigate to pickup and destination.'
        ],
        nonFunctional: [
          'Low-latency matching: a match within about a minute, candidate search in under a second.',
          'Strong consistency for assignment: a driver gets at most one ride at a time, and a ride at most one driver.',
          'Handle high-volume location updates and demand surges in hot areas.',
          'Ride requests are never lost.'
        ],
        outOfScope: ['payments', 'ratings', 'scheduled rides', 'pooled rides'],
        scale: c`
Online drivers: 2M, updating every 5 s → 400K location writes/s
Ride requests: 20M/day ≈ 230/s avg, ~2K/s peak (concentrated in cities)
`,
        entities: [
          ['Rider', 'Account and payment reference.'],
          ['Driver', 'Vehicle, status (offline, available, on trip).'],
          ['Fare', 'Estimate for a pickup and destination pair.'],
          ['Ride', 'Rider, driver, pickup, destination, fare, status.'],
          ['Location', 'Latest position per driver (live data).']
        ],
        api: c`
POST  /fare          { "pickup": { "lat": 37.77, "lng": -122.42 }, "destination": {...} }  -> Fare
POST  /rides         { "fareId": "f_8" }                                                -> Ride (status: requested)
POST  /drivers/location  { "lat": 37.771, "lng": -122.418 }      # every few seconds
PATCH /rides/{rideId}    { "action": "accept" | "decline" }      # driver
`,
        hld: {
          layers: [
            ['client:Rider app', 'client:Driver app'],
            ['edge:API gateway'],
            ['svc:Ride service', 'svc:Matching service', 'svc:Location service'],
            ['db:Rides DB (Postgres)', 'cache:Redis GEO (driver locations)', 'cache:Redis locks', 'queue:Ride requests'],
            ['ext:Maps / ETA provider', 'ext:Push notifications']
          ],
          steps: [
            'The fare estimate calls a maps provider for distance and duration and stores the estimate.',
            'Requesting a ride creates a ride row and puts a matching request on a durable queue.',
            'Drivers send locations to the location service, which updates Redis GEO; stale drivers expire when updates stop.',
            'The matching service finds nearby available drivers, locks the best candidate, and sends an offer via push; on accept, the ride is updated atomically; on decline or timeout, it releases the lock and tries the next driver.'
          ]
        },
        deep: [
          {
            q: 'How do we handle 400K location updates per second?',
            context: 'Only the latest position per driver matters for matching.',
            options: [
              { name: 'Write every update to the rides database', verdict: 'weak', text: 'Hundreds of thousands of writes per second overwhelm a relational database, and a B-tree on latitude and longitude is a poor proximity index.' },
              { name: 'In-memory geo index with expiry', verdict: 'best', text: 'Store the latest positions in Redis with `GEOADD` (each write overwrites the previous position), sharded by region. Keep a per-driver heartbeat key with a TTL, so drivers who stop reporting drop out of matching. Reduce load further with adaptive update rates: less often when stationary or not available. Persist only sampled points asynchronously for trip history.', code: { lang: 'redis', src: c`
GEOADD drivers:sf -122.418 37.771 driver:881
SET driver:881:alive 1 EX 15
GEOSEARCH drivers:sf FROMLONLAT -122.42 37.77 BYRADIUS 3 KM ASC COUNT 20
` } }
            ]
          },
          {
            q: 'How do we prevent a driver from receiving two offers at once?',
            context: 'Several riders nearby may pick the same best driver at the same moment.',
            options: [
              { name: 'Check the driver\'s status, then send the offer', verdict: 'weak', text: 'Two matching workers can both see "available" and both send offers.' },
              { name: 'Database row lock on the driver during the offer', verdict: 'ok', text: 'Correct, but holding a transaction open for the 10 to 15 seconds a driver has to respond ties up connections.' },
              { name: 'Short-lived lock per driver with a TTL', verdict: 'best', text: 'Before offering, set `lock:driver:{id}` with `NX` and a TTL slightly longer than the offer window. Only one matcher succeeds; if the driver does not answer, the lock expires automatically. Acceptance then updates the ride with a conditional write (`WHERE status = \'requested\'`), so even a stray double acceptance cannot assign the ride twice.' }
            ]
          },
          {
            q: 'How do we make sure no ride request is lost when drivers decline or time out?',
            context: 'Matching can take several rounds of offers, and servers can restart in the middle.',
            options: [
              { name: 'Keep the matching loop in memory on one server', verdict: 'weak', text: 'A deploy or crash silently drops in-progress requests.' },
              { name: 'Durable queue or workflow per ride request', verdict: 'best', text: 'Model matching as a durable process: the request sits on a queue (or runs as a workflow in an engine such as Temporal) that tries a driver, waits for an answer with a timeout, then moves to the next candidate, widening the search radius after several declines. State survives crashes, and the rider gets "no drivers available" only after the process gives up deliberately.' }
            ]
          },
          {
            q: 'How do we handle demand surges in one area?',
            context: 'A stadium empties and thousands request rides within minutes.',
            options: [
              { name: 'One global matching service', verdict: 'weak', text: 'A hot area can overload the shared service and slow matching everywhere.' },
              { name: 'Partition matching and location data by geography', verdict: 'best', text: 'Split the map into cells (H3 hexagons or geohashes) grouped into regions, each with its own location shards and matching workers, so a surge in one city scales its own workers. Surge pricing (computed per cell from demand and supply) also reduces demand and draws drivers in.' }
            ]
          }
        ]
      },
      points: [
        'Keep live driver locations in an in-memory geo index (Redis GEO), with heartbeat TTLs and adaptive update rates.',
        'Lock a driver with a short TTL during an offer; confirm assignment with a conditional write.',
        'Run matching as a durable workflow or queue so requests survive crashes, declines and timeouts.',
        'Partition location and matching by geography to isolate surges.',
        'Use a maps provider for ETAs and fares rather than building routing.'
      ],
      tip: 'Separate the two data paths explicitly: "high-volume, latest-value-only locations go to Redis; low-volume, strongly consistent rides go to Postgres." It frames the whole design.',
      related: ['proximity-search', 'dealing-with-contention', 'redis', 'multi-step-processes']
    },
    {
      id: 'design-yelp',
      title: 'Design a Local Business Search (Yelp)',
      short: 'Local search (Yelp)',
      level: 2,
      tags: ['geo search', 'full-text', 'reviews', 'aggregates', 'read-heavy'],
      summary: 'Search businesses by name, category and location, view details and reviews, and leave one review per business. The core questions are combining geographic and text search, and keeping average ratings cheap to read.',
      details: [
        'A local search service is read-heavy: people search and browse far more than they write reviews. The dataset of businesses is modest (millions, not billions), which affects the choice between a relational database with extensions and a dedicated search engine.',
        'The deep dives are efficient location-plus-text search, computing average ratings without scanning reviews, and enforcing one review per user per business.'
      ],
      design: {
        functional: [
          'Users can search businesses by keyword, category and location (near me, or within an area).',
          'Users can view a business\'s details and reviews.',
          'Users can leave a review (rating 1 to 5 and optional text), at most one per business.'
        ],
        nonFunctional: [
          'Search returns in under 500 ms.',
          'Highly available; read-heavy (around 100:1).',
          'Scale to 100M daily users and about 10M businesses.',
          'Average ratings may lag a few seconds behind new reviews.'
        ],
        outOfScope: ['reservations and ordering', 'personalised ranking', 'photo uploads (mention presigned uploads)'],
        scale: c`
Businesses: 10M × 1 KB = 10 GB → fits in memory on one search node, replicated for throughput
Reviews: 1B total × 1 KB = 1 TB
Searches: 100M × 5/day = 500M/day ≈ 6K/s avg
`,
        entities: [
          ['Business', 'Name, category, location (lat, lng), address, hours, rating sum and count.'],
          ['Review', 'Business, user, rating, text, created at.'],
          ['User', 'Account.']
        ],
        api: c`
GET  /businesses?query=ramen&lat=40.73&lng=-73.99&radiusKm=2&category=restaurants&cursor=...
GET  /businesses/{businessId}
GET  /businesses/{businessId}/reviews?cursor=...
POST /businesses/{businessId}/reviews   { "rating": 4, "text": "Great broth" }   -> 201 | 409 (already reviewed)
`,
        hld: {
          layers: [
            ['client:Web / mobile'],
            ['edge:API gateway', 'edge:CDN'],
            ['svc:Search service', 'svc:Business service', 'svc:Review service'],
            ['search:Search index (geo + text)', 'db:Postgres (businesses, reviews)', 'cache:Business cache'],
            ['queue:CDC stream']
          ],
          steps: [
            'Businesses and reviews live in Postgres, the source of truth.',
            'Changes flow through CDC into a search index holding business name, category, location and rating.',
            'Searches go to the search index with a geo filter, text match, category filter and ranking (distance, rating, relevance).',
            'Business pages read from a cache in front of Postgres; posting a review inserts it and updates the business\'s rating aggregates in one transaction.'
          ]
        },
        deep: [
          {
            q: 'How do we search by location and text efficiently?',
            context: '"ramen within 2 km of me" combines a geo filter with text relevance.',
            options: [
              { name: 'SQL with latitude and longitude ranges and LIKE', verdict: 'weak', text: 'Two B-tree ranges cannot answer a radius query efficiently, and leading-wildcard LIKE scans the table.' },
              { name: 'PostGIS plus Postgres full-text search', verdict: 'ok', text: 'A GiST index answers radius queries and a GIN index handles text. With only 10M businesses this works well and keeps one system, though relevance ranking and faceting are more limited.' },
              { name: 'Search engine with geo and text', verdict: 'best', text: 'Elasticsearch or OpenSearch combines `geo_distance` filters, full-text relevance, category filters, facets and custom scoring (distance decay, rating boost) in one query, and scales reads by adding replicas. Feed it from Postgres via CDC so it can be rebuilt any time.', code: { lang: 'json', src: c`
{
  "query": { "function_score": {
    "query": { "bool": {
      "must":   [{ "match": { "name": "ramen" } }],
      "filter": [{ "geo_distance": { "distance": "2km", "location": { "lat": 40.73, "lon": -73.99 } } },
                 { "term": { "category": "restaurants" } }] } },
    "functions": [{ "gauss": { "location": { "origin": "40.73,-73.99", "scale": "1km" } } },
                  { "field_value_factor": { "field": "avg_rating" } }]
  } }
}
` } }
            ]
          },
          {
            q: 'How do we show average ratings cheaply?',
            context: 'Popular businesses have tens of thousands of reviews.',
            options: [
              { name: 'Compute AVG(rating) over reviews on every read', verdict: 'weak', text: 'A scan per page view for popular businesses is wasteful at read-heavy scale.' },
              { name: 'Maintain rating sum and count on the business row', verdict: 'best', text: 'Insert the review and atomically increment `rating_sum` and `rating_count` in the same transaction. The average is a division at read time, always consistent with the stored reviews, and atomic increments handle concurrent reviews without lost updates.', code: { lang: 'sql', src: c`
BEGIN;
INSERT INTO reviews (business_id, user_id, rating, text) VALUES ($1, $2, $3, $4);
UPDATE businesses SET rating_sum = rating_sum + $3, rating_count = rating_count + 1 WHERE id = $1;
COMMIT;
` } }
            ]
          },
          {
            q: 'How do we enforce one review per user per business?',
            context: 'Retries and double-clicks can submit twice.',
            options: [
              { name: 'Check in application code before inserting', verdict: 'weak', text: 'Two concurrent requests can both pass the check.' },
              { name: 'Unique constraint in the database', verdict: 'best', text: 'A unique index on `(business_id, user_id)` makes the database reject the second insert; the API returns 409 Conflict. The constraint is correct under any concurrency.' }
            ]
          }
        ]
      },
      points: [
        'Keep Postgres as the source of truth and feed a geo-plus-text search index via CDC.',
        'With about 10M businesses, PostGIS plus full-text search is viable; a search engine adds better ranking and facets.',
        'Store rating sum and count on the business, updated in the review transaction.',
        'Enforce one review per user per business with a unique constraint.',
        'Cache business pages and serve images through a CDN for the read-heavy path.'
      ],
      tip: 'Do the dataset-size estimate. Showing that 10M businesses fit in about 10 GB lets you argue persuasively that you do not need sharding for search.',
      related: ['proximity-search', 'elasticsearch', 'change-data-capture', 'postgresql']
    },
    {
      id: 'design-local-delivery',
      title: 'Design a Quick-Commerce Delivery Service',
      short: 'Local delivery (Gopuff)',
      level: 2,
      tags: ['inventory', 'availability', 'transactions', 'geo', 'caching'],
      summary: 'Customers see which products can reach them within an hour from nearby fulfilment centres, and place multi-item orders without ever overselling stock. Fast availability reads meet strictly consistent inventory writes.',
      details: [
        'A quick-commerce service runs its own small warehouses (fulfilment or distribution centres) in each city. What a customer can buy depends on where they are: an item is available only if a centre that can deliver to them within the promise window has it in stock. Availability is read constantly; orders are much rarer but must never sell stock that does not exist.',
        'The deep dives are finding which centres can serve an address, making availability queries fast, and placing multi-item orders atomically.'
      ],
      design: {
        functional: [
          'Customers can see which items are available for delivery to their location (from centres within about one hour of travel).',
          'Customers can place an order containing multiple items.'
        ],
        nonFunctional: [
          'Availability queries return in under 100 ms.',
          'Inventory is strongly consistent for orders: no overselling.',
          'Scale: about 10K fulfilment centres, 100K products, 10M orders per day, and far more availability reads.',
          'Availability may be slightly stale for browsing, but never at checkout.'
        ],
        outOfScope: ['courier dispatch and routing', 'payments', 'restocking and purchasing'],
        scale: c`
Orders: 10M/day ≈ 115/s avg, ~1K/s peak
Availability reads: ~20 per session × 50M sessions/day = 1B/day ≈ 12K/s avg
Inventory rows: 10K centres × up to 20K stocked items ≈ 200M rows
`,
        entities: [
          ['Item', 'Catalogue product.'],
          ['Fulfilment centre', 'Location and operating hours.'],
          ['Inventory', 'Centre, item, quantity on hand.'],
          ['Order', 'Customer, address, centre, items and quantities, status.']
        ],
        api: c`
GET  /availability?lat=40.72&lng=-74.00&category=snacks&cursor=...   -> [{ itemId, name, price }]
POST /orders   { "address": {...}, "items": [{ "itemId": "i_4", "qty": 2 }, { "itemId": "i_9", "qty": 1 }] }
-> 201 { "orderId": "o_1", "eta": "35 min" } | 409 { "unavailable": ["i_9"] }
`,
        hld: {
          layers: [
            ['client:Customer app'],
            ['edge:API gateway'],
            ['svc:Nearby-centres service', 'svc:Availability service', 'svc:Order service'],
            ['ext:Travel-time provider', 'cache:Centre + availability cache', 'db:Inventory DB (Postgres, by region)']
          ],
          steps: [
            'The nearby-centres service finds centres within a straight-line radius, then filters them by estimated travel time (from a maps provider, cached by area).',
            'The availability service queries inventory for those centres (from replicas or a cache) and returns items in stock at any of them.',
            'Placing an order runs one database transaction that checks and decrements inventory for every item at the chosen centre; if any item is short, nothing changes and the API returns the unavailable items.',
            'Inventory for all centres in a region lives in one database, so an order never spans databases.'
          ]
        },
        deep: [
          {
            q: 'Which centres can deliver to this address within an hour?',
            context: 'Straight-line distance ignores rivers, bridges and traffic.',
            options: [
              { name: 'Straight-line radius only', verdict: 'ok', text: 'Fast and simple, but it misjudges reachability near water or highways and breaks the delivery promise.' },
              { name: 'Radius prefilter, then travel time, cached by area', verdict: 'best', text: 'Use a geo index to pick centres within a generous radius, then ask a travel-time service for the few remaining candidates. Cache results per geohash or H3 cell of the customer location for a few minutes, since nearby addresses share the same answer and traffic changes slowly. This keeps paid API calls and latency low.' }
            ]
          },
          {
            q: 'How do we make availability queries fast?',
            context: 'Thousands of availability reads per second, each across several centres.',
            options: [
              { name: 'Query the primary database for every request', verdict: 'ok', text: 'Correct but loads the primary that also handles orders.' },
              { name: 'Read replicas plus a short-lived cache', verdict: 'best', text: 'Serve availability from read replicas and cache results per (centre set, category) for a few seconds. Slight staleness is acceptable for browsing, because the order transaction rechecks stock on the primary. Popular centre sets get very high cache hit rates.' }
            ]
          },
          {
            q: 'How do we place multi-item orders without overselling?',
            context: 'Two customers may buy the last unit of an item at the same moment, and an order is all or nothing.',
            options: [
              { name: 'Check stock in the app, then decrement each item separately', verdict: 'weak', text: 'Races oversell, and a failure midway leaves some items decremented.' },
              { name: 'Single transaction with conditional decrements', verdict: 'best', text: 'In one transaction, decrement each item with a condition that enough stock remains, and roll back if any update affects zero rows. Keeping every centre of a region in the same database makes this a local transaction rather than a distributed one.', code: { lang: 'sql', src: c`
BEGIN;
UPDATE inventory SET qty = qty - 2 WHERE centre_id = $1 AND item_id = 'i_4' AND qty >= 2;
UPDATE inventory SET qty = qty - 1 WHERE centre_id = $1 AND item_id = 'i_9' AND qty >= 1;
-- if any UPDATE affected 0 rows: ROLLBACK and report the item as unavailable
INSERT INTO orders (...) VALUES (...);
COMMIT;
` } }
            ]
          }
        ]
      },
      points: [
        'Find serving centres with a radius prefilter plus travel time, cached per area cell.',
        'Serve browsing availability from replicas and short-lived caches; recheck stock at checkout.',
        'Place orders in one transaction with conditional decrements; all items succeed or none do.',
        'Partition inventory by region so each order touches a single database.',
        'Slight staleness is fine for browsing, never for the order itself.'
      ],
      tip: 'Make the read/write split explicit: browsing tolerates staleness and scales with caches, while ordering needs one strongly consistent transaction. Many candidates apply strong consistency to everything and over-engineer.',
      related: ['dealing-with-contention', 'proximity-search', 'scaling-reads', 'postgresql']
    },
    {
      id: 'design-strava',
      title: 'Design a Fitness Tracking App (Strava)',
      short: 'Fitness tracking (Strava)',
      level: 2,
      tags: ['mobile', 'offline', 'gps', 'batching', 'object storage'],
      summary: 'Athletes record runs and rides with GPS, see live stats during the activity, and share completed activities with friends. Most of the design is about doing the right work on the phone and storing GPS tracks efficiently.',
      details: [
        'A fitness tracker records a GPS point every second or so for an hour or more, often in places with no signal. Sending every point to the server in real time would drain the battery and fail in the mountains. The phone is a capable computer: it can record, compute distance and pace, and upload later.',
        'The deep dives are where the tracking work happens, offline support, how GPS tracks are stored, and optionally leaderboards.'
      ],
      design: {
        functional: [
          'Users can start, pause and stop recording an activity (run, ride, swim).',
          'Users see live stats during the activity: distance, duration, pace, route on a map.',
          'Users can view their own completed activities and those of friends.',
          'Users can share activities with friends.'
        ],
        nonFunctional: [
          'Recording works fully offline; nothing is lost when there is no signal.',
          'Highly available; sharing is eventually consistent.',
          'Accurate stats from GPS data.',
          'Scale to about 10M concurrent activities at peak and 100M users.'
        ],
        outOfScope: ['segment leaderboards (optional deep dive)', 'social features such as kudos and comments', 'wearable integrations'],
        scale: c`
Concurrent activities: 10M, 1 GPS point/s each → 10M points/s if streamed ✗
Per activity: 1 h × 3,600 points × ~20 B ≈ 72 KB raw, ~15 KB compressed
Completed activities: 50M/day × 15 KB ≈ 750 GB/day of tracks → object storage
`,
        entities: [
          ['User', 'Profile and friends.'],
          ['Activity', 'Owner, type, status, start and end, summary stats (distance, duration, elevation).'],
          ['Track', 'Compressed sequence of GPS points for an activity.'],
          ['Friendship', 'User pairs.']
        ],
        api: c`
POST  /activities                 { "type": "run", "clientActivityId": "a-uuid" }   -> { "activityId": "act_1" }
PATCH /activities/{id}            { "state": "paused" | "resumed" | "completed" }
POST  /activities/{id}/track      (batch or final upload of compressed points, idempotent by sequence)
GET   /activities?mode=friends&cursor=...
GET   /activities/{id}            -> summary + track URL
`,
        hld: {
          layers: [
            ['client:Mobile app (local recording, stats)'],
            ['edge:API gateway'],
            ['svc:Activity service', 'svc:Social service'],
            ['db:Activities DB', 'blob:S3 tracks', 'db:Friendships', 'cache:Feed cache']
          ],
          steps: [
            'The app records GPS points locally (in an on-device database) and computes distance, pace and the route map on the device.',
            'Activity state changes are sent to the server when connectivity allows; the app retries until acknowledged.',
            'When the activity completes, the app uploads the compressed track (and periodic batches during the activity if live sharing is on). The server recomputes summary stats, stores the track in S3 and the summary in the database.',
            'Friends\' activity lists are built by reading recent activities of the user\'s friends, cached per user.'
          ]
        },
        deep: [
          {
            q: 'Where should GPS tracking and stats happen?',
            context: 'Streaming every point is expensive for the server and the battery.',
            options: [
              { name: 'Send every GPS point to the server in real time', verdict: 'weak', text: '10M writes per second, heavy battery and data use, and gaps whenever signal drops.' },
              { name: 'Record and compute on the device, upload in batches', verdict: 'best', text: 'The phone records points, filters GPS noise and computes live stats locally. It uploads the track at the end (or in batches every minute or so if friends can watch live). The server recomputes and validates the summary from the uploaded track. Server write load falls by orders of magnitude and the app works anywhere.' }
            ]
          },
          {
            q: 'How do we make recording reliable offline?',
            context: 'Long activities in remote areas, and phones that restart.',
            options: [
              { name: 'Keep points in memory until upload', verdict: 'weak', text: 'An app crash or a restarted phone loses the activity.' },
              { name: 'Durable local storage with idempotent sync', verdict: 'best', text: 'Write points to an on-device database as they are recorded, along with a queue of pending uploads. Uploads carry the client activity ID and point sequence ranges, so retries after a lost response are idempotent. The app syncs whenever connectivity returns, even days later.' }
            ]
          },
          {
            q: 'How should GPS tracks be stored?',
            context: 'Each activity has thousands of points; reads usually want the whole track.',
            options: [
              { name: 'One database row per GPS point', verdict: 'weak', text: 'Billions of tiny rows per day, large indexes, and reading a track means thousands of rows.' },
              { name: 'Compressed track blob plus summary row', verdict: 'best', text: 'Encode the track compactly (delta-encoded coordinates, or an encoded polyline), store it as one object in S3, and keep a small summary row in the database with stats and the object key. The detail page fetches the blob via a CDN; lists only need summaries.' }
            ]
          }
        ]
      },
      points: [
        'Do tracking and live stats on the device; upload tracks in batches or at the end.',
        'Persist recordings locally and sync idempotently when connectivity returns.',
        'Store each track as a compressed blob in object storage with a summary row in the database.',
        'Recompute and validate stats on the server from the uploaded track.',
        'Build friends\' activity lists from summaries, cached per user.'
      ],
      tip: 'Challenge the assumption that everything must go to the server in real time. Pushing work to the client is a mature design move that interviewers reward.',
      related: ['scaling-writes', 'object-storage', 'time-series-databases', 'design-uber']
    }
  ]
});
