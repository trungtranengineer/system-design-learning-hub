DN.track({
  id: 'playbook',
  title: 'Interview Playbook',
  stage: 'Interview playbook',
  blurb: 'What a system design interview is really testing, how expectations change by level, how to prepare, and a step-by-step framework for using 45 minutes well.',
  topics: [
    {
      id: 'sd-interview-overview',
      title: 'What the Interview Tests',
      short: 'What the interview tests',
      level: 1,
      tags: ['interview', 'signals', 'format'],
      summary: 'A system design interview is a structured conversation about building a large system. There is no single right answer. You are scored on how you reach a design and how well you defend it.',
      details: [
        'In a system design interview you get an open-ended prompt such as "design a URL shortener" or "design Ticketmaster" and roughly 35 to 50 minutes to turn it into a working architecture. You talk while you draw boxes and arrows on a virtual whiteboard. The interviewer plays the role of a product partner and a skeptical senior engineer.',
        '### It is not a quiz',
        'Most prompts are deliberately vague, and there are many acceptable designs. The interviewer is not checking your diagram against an answer key. They want to see how you handle ambiguity, which questions you ask, which trade-offs you notice, and whether your choices stay consistent with the requirements you agreed at the start.',
        '### The four signals',
        'Interview rubrics differ between companies, but they nearly always look for the same four things. **Problem navigation**: can you break a vague prompt into concrete requirements and focus on what matters? **Solution design**: can you produce an architecture that actually satisfies those requirements? **Technical excellence**: do you know how the building blocks behave (databases, caches, queues), including their failure modes and limits? **Communication**: can the interviewer follow your reasoning, and do you respond well to hints and pushback?',
        '### What a strong session looks like',
        'Strong candidates drive the conversation. They state requirements before drawing anything, get a simple end-to-end design working early, and then spend most of the remaining time on the two or three hardest parts of the problem. They name the trade-off whenever they make a choice ("Postgres here, because bookings need transactions; we give up some write throughput"). When the interviewer pushes, they treat it as new information rather than an attack.',
        '### Formats you may meet',
        'Product design ("design Instagram") is the most common format. Infrastructure design ("design a distributed rate limiter" or "design a job scheduler") goes lower in the stack. Some companies run an object-oriented or API-focused variant, or a "debug this architecture" exercise. The framework in this track works for all of them; only the depth on each step changes.'
      ],
      points: [
        'There is no single correct design; you are evaluated on reasoning, trade-offs and consistency with the agreed requirements.',
        'Interviewers usually score four areas: problem navigation, solution design, technical excellence and communication.',
        'Drive the session: requirements first, a simple working design early, then depth where the problem is hardest.',
        'Say the trade-off out loud every time you choose a technology or approach.',
        'Treat hints and pushback as useful information. Defend a choice with reasons, or change it gracefully.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'Typical rubric', src: c`
Problem navigation   Clarified scope? Prioritised the core use cases?
Solution design      Does the design meet the functional and non-functional requirements?
Technical excellence Accurate use of components; aware of limits and failure modes?
Communication        Easy to follow? Responsive to hints? Collaborative?
` },
        { lang: 'text', name: '45-minute session', src: c`
00-05  Requirements (functional, non-functional, a little scale)
05-10  Core entities + API
10-25  High-level design that satisfies every functional requirement
25-40  Deep dives on non-functional requirements and bottlenecks
40-45  Wrap-up, questions for the interviewer
` },
        { lang: 'text', name: 'Naming the trade-off', src: c`
Weak:   "I'll use Cassandra."
Strong: "Writes outnumber reads 10:1 and we only ever query a user's
         timeline by user and time, so a wide-column store like Cassandra
         fits. We give up ad-hoc queries and multi-row transactions, and
         neither is a requirement here."
` },
        null
      ],
      tip: 'Ask your recruiter which format and rubric the company uses. Many companies publish preparation guides that state what each level is expected to show.',
      warn: 'The most common failure is not a wrong technology choice. It is jumping into boxes and arrows before agreeing what the system must do, then running out of time before the interesting parts.',
      related: ['level-expectations', 'delivery-framework', 'how-to-prepare']
    },
    {
      id: 'level-expectations',
      title: 'What Changes by Level',
      short: 'What changes by level',
      level: 2,
      tags: ['interview', 'senior', 'staff', 'leveling'],
      summary: 'The same prompt is used at every level, but the bar moves. Mid-level candidates need a sound design. Senior candidates need depth and trade-offs. Staff candidates are expected to lead the discussion and anticipate problems before they are raised.',
      details: [
        'Companies often reuse the same handful of prompts for every level, so the question tells you little about the bar. What changes is how much of the conversation you are expected to drive, how deep you go, and how much the interviewer has to help you.',
        '### Mid-level (roughly 2 to 5 years)',
        'The expectation is breadth with a working core: a design that meets the functional requirements, sensible use of standard components, and reasonable answers when the interviewer probes. It is acceptable for the interviewer to steer you toward the deep dives. You should know what a cache or a queue is for, but nobody expects you to tune Kafka partition counts from memory.',
        '### Senior',
        'Senior candidates should spend noticeably more time on depth. You pick the deep dives yourself, based on the non-functional requirements, and go into real detail: how the cache is invalidated, what happens when a node fails, how the hot partition is handled. You should compare alternatives and explain why you rejected them. The interviewer should rarely have to rescue you.',
        '### Staff and above',
        'At staff level the interviewer is checking whether you would lead this design in real life. You are expected to spot the hard problems before they are raised, push back on requirements that do not make sense, reason about operational concerns (deployment, migration, observability, cost), and show practical experience: "we tried exactly this at my last company and the fan-out queue became the bottleneck". A clean, simple design that you can justify beats an elaborate one.',
        '### Calibrate your time',
        'A useful rule of thumb: the more senior the role, the less time on the basic high-level design and the more on deep dives. A mid-level candidate might spend 15 minutes on the high-level design and 10 on deep dives. A staff candidate might sketch the core in 8 minutes and spend 20 on two or three deep dives.'
      ],
      points: [
        'Prompts are often shared across levels; the expected depth and independence are what differ.',
        'Mid-level: a correct design for the functional requirements, standard components used sensibly, with some guidance accepted.',
        'Senior: choose your own deep dives, compare alternatives, and handle failures and bottlenecks without prompting.',
        'Staff: lead the discussion, anticipate problems, challenge requirements, and bring in operational and real-world experience.',
        'Shift time from the basic design toward deep dives as the level rises.'
      ],
      table: {
        title: 'Level comparison',
        head: ['', 'Mid-level', 'Senior', 'Staff+'],
        rows: [
          ['Breadth vs depth', 'Mostly breadth', 'Balanced, real depth in places', 'Depth where it matters most'],
          ['Who drives', 'Interviewer guides deep dives', 'Candidate picks deep dives', 'Candidate leads, anticipates questions'],
          ['Trade-offs', 'Knows the main ones', 'Compares alternatives explicitly', 'Weighs cost, operations and evolution'],
          ['Experience', 'Textbook knowledge is fine', 'Some practical examples', 'Drawn from systems they have run']
        ]
      },
      tip: 'If you are interviewing for a senior role, practise the high-level design until you can do it quickly. The time you save is what you spend on depth, and depth is what separates senior from mid-level.',
      related: ['sd-interview-overview', 'deep-dives', 'how-to-prepare']
    },
    {
      id: 'how-to-prepare',
      title: 'How to Prepare',
      short: 'How to prepare',
      level: 1,
      tags: ['preparation', 'study plan', 'mock interviews'],
      summary: 'Build knowledge in layers: learn the framework, then the core concepts and key technologies, then practise full problems out loud, and finish with timed mock interviews.',
      details: [
        'System design rewards breadth, judgment and fluency, so passive reading alone does not get you there. The most efficient preparation alternates between learning concepts and practising them on real problems, out loud and against a clock.',
        '### A layered plan',
        '**1. Framework.** Learn a repeatable structure for the session (requirements, entities, API, high-level design, deep dives) so you never wonder what to do next. **2. Concepts.** Caching, sharding, replication, consistency, indexing, queues: the vocabulary behind every design decision. **3. Technologies.** Know one representative of each category well (a relational database, a key-value store, a cache, a message log, a search engine, object storage) and what it is good and bad at. **4. Patterns.** Recurring sub-problems such as real-time updates, contention, and scaling reads or writes. **5. Problems.** Work through classic prompts end to end, then compare your design with a reference.',
        '### Practise actively',
        'For each problem, set a 45-minute timer and design it yourself before reading any walkthrough. Talk out loud, draw the diagram, write the API. Then compare: what did you miss, which deep dives did you not think of, which trade-offs did you get wrong? The gap between your attempt and the reference is where the learning happens. Use this site\'s **practice mode** on problem pages to hide the deep-dive answers until you have tried them.',
        '### Mock interviews',
        'The last stage is realistic practice with another person, ideally someone who has interviewed candidates. Mocks expose problems you cannot see alone: rambling, going silent while thinking, unreadable diagrams, or getting defensive when challenged. Two or three good mocks in the final weeks are worth more than ten extra problems read silently.',
        '### Learn from real systems',
        'Engineering blog posts from companies that run large systems (see the In the Wild track) show how the textbook ideas behave under real constraints, and they give you concrete examples to mention in interviews.'
      ],
      points: [
        'Learn the delivery framework first so the session always has a next step.',
        'Study concepts, then one representative technology per category, then recurring patterns.',
        'Attempt each practice problem on your own under a timer before reading any walkthrough.',
        'Do a few mock interviews with an experienced interviewer in the final weeks.',
        'Read real engineering posts to collect concrete examples and to see trade-offs under real constraints.'
      ],
      examples: [
        null,
        { lang: 'text', name: 'One per category', src: c`
Relational DB     PostgreSQL       transactions, joins, secondary indexes
Key-value / wide  DynamoDB or Cassandra   huge write volume, simple access paths
Cache             Redis            hot reads, counters, leaderboards, locks
Log / queue       Kafka            durable event streams, fan-out, replay
Search            Elasticsearch    full-text and faceted search
Object storage    S3               files, images, video, backups
` },
        { lang: 'text', name: 'Practice loop', src: c`
1. Timer: 45 min. Design it yourself, out loud, with a diagram.
2. Read a reference walkthrough.
3. Write down: missed requirements, missed deep dives, wrong trade-offs.
4. Re-do the problem from memory two days later in 25 minutes.
` },
        null,
        null
      ],
      tip: 'Keep a personal "mistakes log" of what you missed on each practice problem. Patterns appear quickly, such as always forgetting failure handling, and fixing a pattern is worth more than covering another problem.',
      related: ['delivery-framework', 'sd-interview-overview', 'numbers-to-know']
    },
    {
      id: 'delivery-framework',
      title: 'The Delivery Framework',
      short: 'Delivery framework',
      level: 1,
      tags: ['framework', 'structure', 'time management'],
      summary: 'A fixed sequence for the session: requirements, core entities, API, optional data flow, high-level design, then deep dives. It keeps you moving, shows the interviewer a clear process, and protects time for the hard parts.',
      details: [
        'Without a structure, interviews drift. Candidates spend 20 minutes debating the database before anyone knows what the system does, or they never reach the scaling problems that carry most of the signal. A delivery framework is simply an agreed order of steps with a rough time budget for each.',
        '### The steps',
        '**Requirements (about 5 minutes).** Agree on the core features (functional requirements), the qualities the system must have (non-functional requirements), and, only if it will change your design, a quick scale estimate. **Core entities (about 2 minutes).** List the main nouns the system stores and moves: User, Event, Ticket, Booking. **API (about 5 minutes).** Define the endpoints or interface that satisfy each functional requirement. **Data flow (optional, about 5 minutes).** For pipeline-style problems such as a web crawler or an analytics system, describe the stages data passes through. **High-level design (10 to 15 minutes).** Draw components that satisfy every functional requirement, walking through each API call. **Deep dives (about 10 minutes).** Go back to the non-functional requirements and harden the design: scale, latency, consistency, failures.',
        '### Why this order works',
        'Each step produces the input for the next one. Requirements tell you which entities matter. Entities shape the API. The API gives the high-level design a checklist: every endpoint must have a path through the boxes. The non-functional requirements become the agenda for the deep dives. If the interviewer interrupts, you always know where you are and what is left.',
        '### Simple first, then improve',
        'Make the high-level design deliberately simple and correct. Do not add caches, queues and shards while you are still drawing the basic flow. Add them in the deep dives, where each one answers a specific non-functional requirement. This order also protects you: if time runs out, you have a complete design rather than half of an over-engineered one.'
      ],
      points: [
        'Requirements (~5 min): functional, non-functional, and scale only if it changes the design.',
        'Core entities (~2 min): the main nouns, without full schemas yet.',
        'API (~5 min): one or more endpoints per functional requirement.',
        'High-level design (~10-15 min): a simple design that satisfies every functional requirement, walked through endpoint by endpoint.',
        'Deep dives (~10 min): use the non-functional requirements as the agenda for scaling, latency, consistency and fault tolerance.',
        'Keep the first design simple and add complexity only to meet a stated requirement.'
      ],
      examples: [
        { lang: 'text', name: 'Requirements (Ticketmaster)', src: c`
Functional
  1. Users can view events
  2. Users can search for events
  3. Users can book tickets to events
Non-functional
  - Strong consistency for booking (no double-booked seats)
  - High availability for viewing and searching
  - Handle surges of 100x normal traffic for popular events
  - Reads far outnumber writes (~100:1)
` },
        { lang: 'text', name: 'Core entities', src: c`
Event, Venue, Performer, Ticket, Booking, User
` },
        { lang: 'http', name: 'API', src: c`
GET  /events/{eventId}                 -> Event, Venue, Performer, Ticket[]
GET  /events/search?keyword=&start=&end=   -> Partial<Event>[]
POST /bookings/{eventId}               body: { ticketIds[], paymentDetails } -> bookingId
` },
        null,
        { lang: 'text', name: 'Deep-dive agenda from the NFRs', src: c`
"No double booking"      -> seat reservation with locks / TTL holds
"100x surges"            -> virtual waiting queue, caching event pages
"Low-latency search"     -> Elasticsearch, CDN-cached popular queries
` },
        null
      ],
      tip: 'Say the plan out loud at the start: "I will start with requirements, then entities and the API, sketch a simple design, and spend the rest of the time on deep dives." It signals structure and makes interruptions easier to handle.',
      warn: 'Do not treat the time budget as a script. If the interviewer clearly wants to talk about something, follow them. The framework is a default, not a contract.',
      related: ['requirements', 'entities-and-api', 'high-level-design', 'deep-dives']
    },
    {
      id: 'requirements',
      title: 'Requirements',
      short: 'Requirements',
      level: 1,
      tags: ['functional requirements', 'non-functional requirements', 'scoping'],
      summary: 'Turn the vague prompt into a short list of things users can do (functional) and qualities the system must have (non-functional), stated with numbers where possible. Everything later is judged against this list.',
      details: [
        'The requirements step is where you show problem navigation. A prompt like "design YouTube" could mean twenty features. You and the interviewer agree on the few that matter for the next 40 minutes, and you write them down where both of you can see them.',
        '### Functional requirements',
        'Phrase functional requirements as "users should be able to..." statements, and keep the list to the top three or so. For a video platform: users can upload videos, users can watch videos, and perhaps users can search. Ask clarifying questions to choose among plausible features, and state explicitly what is out of scope (comments, recommendations, monetisation). A short list you finish beats a long list you cannot.',
        '### Non-functional requirements',
        'Non-functional requirements describe system qualities: availability, consistency, latency, throughput, durability, security, scalability. The useful ones are **specific to this system and quantified**. "The system should be scalable" says nothing. "Search results return in under 500 ms at p99" or "a seat must never be sold twice" tells you what to design for. Try to find the three to five that genuinely shape the architecture.',
        '### A checklist for non-functional requirements',
        'Walk through these quickly and keep the ones that matter: **CAP and consistency**: is it acceptable to show slightly stale data, or must everyone see the latest write? **Environment**: mobile clients on poor networks, or limited devices? **Scalability**: bursty traffic, read/write ratio, hot keys? **Latency**: which operations must be fast? **Durability**: how bad is losing data? **Security and compliance**: PII, payments, data residency? **Fault tolerance**: what happens when a region or dependency fails?',
        '### Capacity estimation, briefly',
        'Many candidates do long back-of-the-envelope calculations here by habit. Only do the maths if the result will change a decision, for example whether the data fits on one machine or whether you need to shard. Otherwise say that you will estimate when it matters, and do it in the deep dive where it informs a choice.'
      ],
      points: [
        'Write functional requirements as "users should be able to..." and keep the top three or so.',
        'State what is out of scope so neither of you wastes time on it later.',
        'Make non-functional requirements specific and quantified: p99 latency, availability target, consistency guarantee.',
        'Use a checklist (consistency, scale, latency, durability, security, fault tolerance) and keep only what shapes the design.',
        'Estimate capacity only when the number will change a design decision.'
      ],
      examples: [
        { lang: 'text', name: 'Functional (video platform)', src: c`
1. Users can upload videos
2. Users can watch (stream) videos
Out of scope: comments, likes, recommendations, live streaming
` },
        null,
        { lang: 'text', name: 'Vague vs specific', src: c`
Vague:    "The system should be fast and highly available."
Specific: "Video playback starts in < 500 ms at p99.
           Uploads may take minutes, but must never be lost.
           Availability > consistency for view counts (eventual is fine)."
` },
        { lang: 'text', name: 'Checklist pass', src: c`
Consistency   Strong for payments; eventual OK for feeds and counts
Scale         100M DAU, read:write = 100:1, celebrity hot keys
Latency       Feed load < 200 ms p99
Durability    Posts and media must never be lost
Fault tol.    Survive loss of one availability zone
` },
        { lang: 'calc', name: 'Only when it matters', src: c`
Short links: 100M new per day × 500 bytes = 50 GB/day
5 years: 50 GB × 365 × 5 ≈ 91 TB   # too big for one box: shard or use a distributed KV
` }
      ],
      tip: 'Number your requirements on the whiteboard. Later you can say "this covers FR2" or "this deep dive addresses NFR1", which makes your coverage easy to follow.',
      warn: 'Avoid generic non-functional requirements that would apply to any system. If you could paste the same list into every interview, it is not doing any work.',
      related: ['delivery-framework', 'capacity-estimation', 'cap-theorem', 'entities-and-api']
    },
    {
      id: 'capacity-estimation',
      title: 'Back-of-the-Envelope Estimation',
      short: 'Estimation',
      level: 2,
      tags: ['estimation', 'qps', 'storage', 'bandwidth'],
      summary: 'Quick order-of-magnitude arithmetic for requests per second, storage and bandwidth. Use it to answer a concrete question, such as "does this fit on one machine?", not as a ritual.',
      details: [
        'Estimation is useful when a number decides something: whether to shard, whether a cache can hold the working set, whether one server can handle the write rate, or how many machines a fleet needs. You need the right order of magnitude, not three significant figures, so round aggressively and keep the arithmetic visible.',
        '### The handful of conversions you need',
        'A day has about 100,000 seconds (86,400, rounded up). So **1 million requests per day is about 12 per second**, and 100 million per day is roughly 1,000 per second. Peak traffic is typically 2 to 10 times the average, depending on how bursty the product is. For storage, multiply the number of objects by the size of each and by the retention period, then add replication (often 3x).',
        '### Work from a question',
        'Start with the decision you are trying to make. "Can a single Postgres primary absorb the writes?" means you estimate write QPS and compare it with what one well-tuned instance can sustain (thousands to low tens of thousands of simple writes per second). "Can Redis hold all active sessions?" means you estimate the count and size of sessions and compare them with the memory of a large cache node (hundreds of GB).',
        '### Present it cleanly',
        'Write each step on one line with units, and state your assumptions: "assume 100M DAU, each user creates 2 posts a day". If an assumption turns out to be wrong, the interviewer can correct it and you can redo the line. Finish each estimate with a one-sentence conclusion, such as "so we need roughly 10 shards" or "this easily fits on one machine, so no sharding needed".'
      ],
      points: [
        'Estimate only when the result will drive a decision: sharding, caching, fleet size or bandwidth.',
        'Round aggressively: a day is about 100K seconds, so 1M requests per day is about 12 QPS.',
        'Size storage as objects × size × retention × replication, and state the assumptions you used.',
        'Compare the result with what one machine can do to decide whether you need to scale out.',
        'End every estimate with a conclusion that affects the design.'
      ],
      examples: [
        { lang: 'calc', name: 'Decision first', src: c`
Question: does the URL table need sharding?
New URLs: 1M/day × 365 × 10 years = 3.65B rows
Row size: ~500 bytes  →  3.65B × 500 B ≈ 1.8 TB
Conclusion: fits on one large instance (or a few shards), not a big-data problem
` },
        { lang: 'calc', name: 'QPS conversions', src: c`
1M/day    ≈ 12 QPS avg
100M/day  ≈ 1,200 QPS avg   → peak ≈ 5x ≈ 6,000 QPS
1B/day    ≈ 12,000 QPS avg
` },
        { lang: 'calc', name: 'Storage', src: c`
Photos: 10M uploads/day × 2 MB = 20 TB/day
1 year: 20 TB × 365 ≈ 7.3 PB     # object storage, not a database
` },
        { lang: 'calc', name: 'Compare with one machine', src: c`
Writes: 6,000 QPS peak simple inserts
One Postgres primary: ~5-20K simple writes/s (hardware dependent)
Conclusion: one primary is plausible; plan sharding only if growth is 10x
` },
        null
      ],
      tip: 'Keep a few anchor numbers in your head (see Numbers to Know). Being able to say "a single Redis node handles around 100K simple operations per second" turns estimation into a quick comparison instead of guesswork.',
      warn: 'Spending five minutes computing storage for a system whose design does not depend on it is one of the most common time sinks. If the number does not change anything, skip it and say why.',
      related: ['numbers-to-know', 'requirements', 'sharding']
    },
    {
      id: 'entities-and-api',
      title: 'Core Entities and the API',
      short: 'Entities and API',
      level: 1,
      tags: ['entities', 'api', 'rest', 'interface'],
      summary: 'List the handful of nouns the system stores, then define an endpoint for each functional requirement. The API becomes the checklist your high-level design must satisfy.',
      details: [
        'After the requirements, spend a couple of minutes naming the **core entities**: the main objects the system persists or exchanges. For a ride-sharing app these are Rider, Driver, Ride, Location and Fare. For a news feed: User, Post, Follow, Feed. You do not need full schemas yet. Fields can be added later, when you draw the database in the high-level design and know which ones you need.',
        '### Why entities come before the API',
        'Entities give you and the interviewer a shared vocabulary, and they usually map directly onto API resources and database tables. Listing them also exposes missing requirements early: if "Fare" appears, the interviewer may tell you pricing is out of scope.',
        '### Defining the API',
        'Go through the functional requirements one by one and write the endpoint (or endpoints) that satisfy each. REST over HTTP is the safe default for product designs. Mention gRPC for internal service-to-service calls where performance matters, GraphQL when clients need very different shapes of data, and WebSockets or Server-Sent Events when the server must push updates.',
        '### Small details that score points',
        'Take the user identity from the authentication token, not from the request body. A client that can send `userId` in the body can impersonate anyone. Use plural resource nouns (`/events/{id}`), cursors for paginated lists, and an idempotency key for operations that must not happen twice, such as payments or bookings. Keep the request and response types brief: name the main fields and move on.'
      ],
      points: [
        'Name the core entities (the main nouns) in a minute or two, without full schemas.',
        'Write at least one endpoint per functional requirement; this list becomes your design checklist.',
        'Default to REST; use gRPC internally, GraphQL for varied client needs, and WebSockets or SSE for server push.',
        'Derive the user from the auth token (JWT or session), never from a field in the request body.',
        'Use cursor pagination for lists and idempotency keys for operations that must not repeat.'
      ],
      examples: [
        { lang: 'text', name: 'Core entities (ride sharing)', src: c`
Rider, Driver, Ride, Location, Fare
` },
        { lang: 'http', name: 'One endpoint per requirement', src: c`
# FR1: riders get a fare estimate
POST /fare               body: { pickup, destination }        -> Fare
# FR2: riders request a ride
POST /rides              body: { fareId }                     -> Ride
# FR3: drivers accept or decline
PATCH /rides/{rideId}    body: { action: "accept" | "decline" } -> Ride
` },
        null,
        { lang: 'http', name: 'Identity from the token', src: c`
POST /posts
Authorization: Bearer eyJhbGciOi...      # server reads userId from the JWT
{ "content": "Hello" }                   # no "userId" field in the body
` },
        { lang: 'http', name: 'Pagination and idempotency', src: c`
GET  /feed?cursor=eyJ0cyI6MTcw...&limit=20   -> { items[], nextCursor }

POST /payments
Idempotency-Key: 7f9c1e0a-3b2d-4c55-9f1e-2a8b6d0c4e11
{ "orderId": "o_123", "amount": 4999, "currency": "USD" }
` }
      ],
      tip: 'Do not polish the API. Two or three lines per endpoint is enough. Interviewers care far more about the high-level design and deep dives than about whether you chose PUT or PATCH.',
      related: ['api-design', 'data-modeling', 'high-level-design']
    },
    {
      id: 'high-level-design',
      title: 'High-Level Design',
      short: 'High-level design',
      level: 2,
      tags: ['architecture', 'diagram', 'components'],
      summary: 'Draw the services, databases and other components that satisfy every functional requirement, walking through each API call in turn. Keep it simple and correct, and leave scaling for the deep dives.',
      details: [
        'The high-level design turns the API into boxes and arrows. Take the endpoints one at a time and draw what happens when a request arrives: client, then load balancer or API gateway, then a service, then storage. Talk through each step as you draw it. By the end, every endpoint should have a clear path through the diagram.',
        '### Start simple',
        'A first design usually needs only a client, an API gateway or load balancer, one or a few services, and a database. Add a component only when an endpoint needs it: object storage for file uploads, a search index for full-text search, a queue for work that does not need to finish within the request. If you catch yourself adding a cache "because systems have caches", stop and note it for the deep dives instead.',
        '### Show the data',
        'Next to the database, write the key fields of each table or collection and the main access pattern (for example "Tickets: id, eventId, seat, status, price; read by eventId"). This is where entities become a schema. It also lets you and the interviewer check that every query the API needs is efficient, which leads naturally into indexing and partitioning decisions.',
        '### Separate services only for a reason',
        'Splitting into multiple services is reasonable when parts of the system scale very differently (a read-heavy search service and a write-heavy booking service) or have different consistency needs. Otherwise one service is fine at this stage. Be ready to say why you split where you did.',
        '### Keep moving',
        'Note open questions on the side ("hot event contention: deep dive") rather than solving them on the spot. The aim is a complete, working design within about 15 minutes, so that the deep dives have something solid to improve.'
      ],
      points: [
        'Walk through the API endpoint by endpoint and draw the path each request takes.',
        'Begin with a minimal set of components and add one only when an endpoint needs it.',
        'Write key fields and access patterns next to each data store so query efficiency is visible.',
        'Split services where scaling, ownership or consistency needs differ, and say why.',
        'Park scaling and edge cases as notes for the deep dives instead of solving them now.'
      ],
      examples: [
        { lang: 'text', name: 'Endpoint walk-through', src: c`
GET /events/{id}
  Client -> API Gateway -> Event Service -> Postgres (events, venues, tickets)
POST /bookings
  Client -> API Gateway -> Booking Service -> Postgres (transaction on tickets)
                                           -> Stripe (payment)
` },
        null,
        { lang: 'sql', name: 'Schema beside the diagram', src: c`
-- Read pattern: all tickets for an event, by status
CREATE TABLE tickets (
  id        BIGINT PRIMARY KEY,
  event_id  BIGINT NOT NULL REFERENCES events(id),
  seat      TEXT NOT NULL,
  price     NUMERIC(10, 2) NOT NULL,
  status    TEXT NOT NULL CHECK (status IN ('available', 'reserved', 'booked'))
);
CREATE INDEX tickets_event_status ON tickets (event_id, status);
` },
        null,
        { lang: 'text', name: 'Parking lot', src: c`
TODO deep dives:
  - Two users booking the same seat at once
  - Surge when a popular event goes on sale
  - Search latency on keyword + date filters
` }
      ],
      tip: 'Keep the diagram tidy: clients on the left or top, data stores on the right or bottom, arrows labelled with the operation. A readable diagram is part of the communication score.',
      warn: 'Do not draw a twenty-box architecture before anything works. Interviewers see over-engineering as a sign that you are reciting a template rather than designing for these requirements.',
      related: ['delivery-framework', 'deep-dives', 'entities-and-api', 'data-modeling']
    },
    {
      id: 'deep-dives',
      title: 'Deep Dives',
      short: 'Deep dives',
      level: 2,
      tags: ['scaling', 'bottlenecks', 'trade-offs', 'fault tolerance'],
      summary: 'Return to the non-functional requirements and harden the design: remove bottlenecks, meet latency targets, guarantee consistency where it matters and survive failures. This is where senior candidates earn most of their signal.',
      details: [
        'Once the high-level design works, the deep dives make it meet the non-functional requirements. Pick the two to four biggest risks and go deep on each one: describe the problem, explore a few approaches, pick one and justify it with trade-offs. Breadth matters less here than showing you can reason through a hard sub-problem.',
        '### Choosing what to dive into',
        'Use your non-functional requirements as the agenda. "No double booking" leads to a contention deep dive. "Handle 100x surges" leads to load shedding and a waiting queue. "Feed loads in 200 ms" leads to precomputation and caching. Also look for the obvious bottleneck in your diagram: the single database receiving every write, the fan-out to millions of followers, the hot key.',
        '### A good deep-dive pattern',
        'State the problem with a concrete number ("one celebrity post would fan out to 50M timelines"). Offer a simple approach and explain where it breaks. Offer a better one and explain its cost. Commit to a choice and update the diagram. This progression shows judgment, and it gives the interviewer natural points to redirect you.',
        '### Let the interviewer steer',
        'At senior levels you should propose the deep dives yourself, but watch for hints. If the interviewer asks "what happens if this service crashes halfway through?", that is the deep dive they want, whatever you had planned. At mid-level it is normal for the interviewer to choose the topics.',
        '### Common deep-dive themes',
        'Scaling reads (caching, replicas, CDNs), scaling writes (sharding, batching, queues), contention (locks, optimistic concurrency, reservations), real-time delivery (WebSockets, pub/sub), multi-step workflows (sagas, durable execution), large files (presigned URLs, chunked uploads), and failure handling (retries, idempotency, dead-letter queues). The Patterns track covers each of these.'
      ],
      points: [
        'Pick two to four deep dives driven by the non-functional requirements and the obvious bottlenecks in your design.',
        'Quantify the problem first, then walk from a simple approach to a better one, stating trade-offs.',
        'Commit to a decision and update the diagram so the design stays coherent.',
        'Follow the interviewer\'s hints: a pointed question usually names the deep dive they want.',
        'Most deep dives are instances of a few recurring patterns: scaling reads and writes, contention, real-time updates, workflows, blobs and failures.'
      ],
      examples: [
        { lang: 'text', name: 'NFR to deep dive', src: c`
NFR: "Feed loads in < 200 ms p99"
Deep dive: precompute feeds (fan-out on write) + Redis feed cache,
           with a hybrid path for accounts with millions of followers
` },
        { lang: 'calc', name: 'Quantify first', src: c`
Celebrity post: 50M followers × 1 feed write each = 50M writes
At 100K writes/s that is ~8 minutes of fan-out for one post
→ fan-out on write is wrong for these accounts; merge at read time instead
` },
        null,
        null,
        null
      ],
      tip: 'When you finish a deep dive, connect it back to the requirement out loud: "so that satisfies NFR2, bookings are strongly consistent even under contention." It makes your coverage explicit.',
      related: ['high-level-design', 'level-expectations', 'scaling-reads', 'dealing-with-contention']
    }
  ]
});
