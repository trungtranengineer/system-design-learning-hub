DN.track({
  id: 'problems-commerce',
  title: 'Commerce, Finance and Data Problems',
  stage: 'Practice problems',
  problems: true,
  blurb: 'Ticketing, auctions, flash sales, payments, trading, price tracking, ad analytics and metrics: problems where correctness under contention, money, and high-volume aggregation take centre stage.',
  topics: [
    {
      id: 'design-ticketmaster',
      title: 'Design a Ticket Booking System (Ticketmaster)',
      short: 'Ticketing (Ticketmaster)',
      level: 2,
      tags: ['booking', 'contention', 'seat holds', 'waiting room', 'search'],
      summary: 'Users browse and search events and book specific seats. Booking must never sell a seat twice, even when millions of fans arrive the second a popular show goes on sale.',
      details: [
        'Ticketing combines three very different workloads: browsing event pages (read-heavy, cacheable), searching events (needs a search index), and booking seats (contended, strongly consistent). Popular on-sales turn the booking path into an extreme contention problem: far more buyers than seats, all arriving at once.',
        'The deep dives are holding seats while a buyer pays, controlling the surge with a virtual waiting room, and fast search. Separating the paths lets each be scaled and made consistent in its own way.'
      ],
      design: {
        functional: [
          'Users can view events, including the venue and available seats.',
          'Users can search events by keyword, date and location.',
          'Users can book tickets: choose seats, then pay.'
        ],
        nonFunctional: [
          'Strong consistency for booking: a seat is never sold twice.',
          'High availability for viewing and searching.',
          'Handle surges of millions of users for a single popular event.',
          'Search returns in under 500 ms; reads outnumber writes by about 100:1.'
        ],
        outOfScope: ['ticket resale and transfers', 'dynamic pricing', 'venue management tools'],
        scale: c`
Popular on-sale: 10M users for 50K seats in the first minutes
Event page views at peak: ~1M/min ≈ 17K/s for one event → cache and CDN
Bookings: ≤ 50K successful for that event; attempts far higher
`,
        entities: [
          ['Event', 'Name, date, venue, performer, description.'],
          ['Venue', 'Location and seat map.'],
          ['Performer', 'Artist or team.'],
          ['Ticket', 'Event, seat, price, status (available, reserved, booked).'],
          ['Booking', 'User, tickets, total, status, payment reference.']
        ],
        api: c`
GET  /events/{eventId}                       -> Event + Venue + Performer + seat availability
GET  /events/search?keyword=&start=&end=&lat=&lng=&cursor=
POST /bookings/reserve   { "ticketIds": ["t_1", "t_2"] }   -> { "bookingId": "b_9", "expiresAt": "..." } | 409
PUT  /bookings/{bookingId}/confirm   { "paymentToken": "tok_..." }   -> Booking (confirmed)
`,
        hld: {
          layers: [
            ['client:Web / mobile'],
            ['edge:CDN', 'edge:API gateway + waiting room'],
            ['svc:Event service', 'svc:Search service', 'svc:Booking service'],
            ['db:Postgres (events, tickets, bookings)', 'search:Elasticsearch', 'cache:Redis (seat holds, cache)', 'ext:Payment provider']
          ],
          steps: [
            'Event pages are served from the event service and cached heavily (CDN plus Redis), with seat availability fetched separately and refreshed often.',
            'Search queries go to Elasticsearch, kept in sync with Postgres through CDC.',
            'Reserving seats creates a temporary hold that expires in about 10 minutes and creates a pending booking.',
            'Confirming charges the card through the payment provider; on success, the tickets are marked booked in a transaction that checks the hold is still valid.'
          ]
        },
        deep: [
          {
            q: 'How do we hold seats while the buyer pays?',
            context: 'Checkout takes minutes; other buyers must not grab the same seats meanwhile, and abandoned holds must free up.',
            options: [
              { name: 'Lock the ticket rows for the whole checkout', verdict: 'weak', text: 'A database transaction held open for minutes ties up connections and locks; if the client vanishes, the lock lingers until a timeout.' },
              { name: 'Status plus expiry column', verdict: 'ok', text: 'Set `status = reserved, reserved_until = now() + 10 min` with a conditional update; queries treat expired reservations as available, and a sweeper cleans them up. Correct, but every availability query must account for expiry.' },
              { name: 'Redis hold with TTL, confirmed in the database', verdict: 'best', text: 'Reserve with `SET hold:{ticketId} {userId} NX EX 600` for each seat; whoever wins holds the seat, and expiry releases it automatically. Availability = booked in the database minus held in Redis. Confirmation runs a database transaction that marks tickets booked only if they are not already booked, so even if Redis loses a hold, the database never double-sells.', code: { lang: 'sql', src: c`
-- on confirm, after payment succeeds
UPDATE tickets SET status = 'booked', booking_id = $1
WHERE id = ANY($2) AND status = 'available';
-- affected rows must equal the number of tickets, otherwise roll back and refund
` } }
            ]
          },
          {
            q: 'How do we survive a surge of millions of buyers?',
            context: '10 million people arrive for 50,000 seats within minutes.',
            options: [
              { name: 'Let everyone hit the booking service', verdict: 'weak', text: 'The booking service and database collapse under contention, and the experience is random errors.' },
              { name: 'Virtual waiting room', verdict: 'best', text: 'For high-demand events, put users in a queue before they can reach seat selection. Admit them in batches sized to what the booking path can handle (and to the seats remaining), and tell waiting users their position through SSE or polling. Admitted users get a signed token that the booking service requires. When seats run out, everyone left in the queue is told immediately.' }
            ]
          },
          {
            q: 'How do we make event search fast?',
            context: 'Search combines keywords, dates and location over many events.',
            options: [
              { name: 'SQL LIKE queries on the events table', verdict: 'weak', text: 'Full scans on every search.' },
              { name: 'Elasticsearch fed by CDC, with caching', verdict: 'best', text: 'Index events in Elasticsearch (text fields, date ranges, geo point) and keep it in sync via CDC from Postgres. Cache popular queries for a short time; results for trending searches can even be cached at the CDN.' }
            ]
          }
        ]
      },
      points: [
        'Separate viewing (cached), searching (search index) and booking (strongly consistent) paths.',
        'Hold seats with a TTL (in Redis or as a status plus expiry) instead of long database locks.',
        'Confirm bookings with a conditional update in the database so double-selling is impossible.',
        'Use a virtual waiting room with signed admission tokens for high-demand on-sales.',
        'Index events in Elasticsearch via CDC and cache popular queries.'
      ],
      tip: 'Mention that the database is the final guard even when Redis holds seats. Interviewers often probe "what if Redis fails?", and that sentence answers it.',
      related: ['dealing-with-contention', 'elasticsearch', 'design-flash-sale', 'redis']
    },
    {
      id: 'design-online-auction',
      title: 'Design an Online Auction (eBay)',
      short: 'Online auction',
      level: 2,
      tags: ['bidding', 'consistency', 'real-time', 'kafka', 'scheduling'],
      summary: 'Sellers list items with an end time; buyers place bids that must exceed the current highest; everyone watching sees the latest bid in real time, and the auction closes exactly on time.',
      details: [
        'Auctions are a contention problem with an audience. Bids on a single item must be processed in a well-defined order so the highest valid bid always wins, every bid must be recorded durably for disputes, and thousands of watchers want to see the current price instantly, especially in the last seconds when bidding spikes.',
        'The deep dives are consistent bid acceptance, durability under bursts, real-time updates and closing auctions at precisely the right moment.'
      ],
      design: {
        functional: [
          'Sellers can create an auction with a starting price and an end time.',
          'Buyers can place bids; a bid is accepted only if it is higher than the current highest bid.',
          'Users can view an auction and see the current highest bid update in real time.',
          'When the auction ends, the highest bidder wins.'
        ],
        nonFunctional: [
          'Strong consistency for bids: the accepted highest bid is always correct.',
          'Every bid, accepted or rejected, is recorded durably.',
          'Viewers see new bids within about 1 second.',
          'Scale to 10M concurrent auctions and bursts of bids in final seconds.'
        ],
        outOfScope: ['payments and shipping', 'automatic proxy bidding (mention as an extension)', 'search and recommendations'],
        scale: c`
Bids: 100M/day ≈ 1.2K/s avg; a hot auction may get 100s/s in its final minute
Watchers: up to 100K on a hot auction
`,
        entities: [
          ['Auction', 'Item, seller, starting price, end time, status, current highest bid and bidder.'],
          ['Item', 'Description and images.'],
          ['Bid', 'Auction, bidder, amount, time, accepted or rejected.'],
          ['User', 'Seller or buyer.']
        ],
        api: c`
POST /auctions        { "item": {...}, "startingPrice": 100, "endTime": "2026-12-15T18:00:00Z" }
POST /auctions/{auctionId}/bids   { "amount": 250 }    -> 201 { "accepted": true } | 409 { "currentHighest": 260 }
GET  /auctions/{auctionId}
GET  /auctions/{auctionId}/stream  Accept: text/event-stream   -> highest-bid updates
`,
        hld: {
          layers: [
            ['client:Bidders and watchers'],
            ['edge:API gateway'],
            ['svc:Auction service', 'svc:Bid service', 'svc:Real-time servers (SSE)'],
            ['queue:Kafka bids (keyed by auction)', 'db:Auctions + bids DB', 'cache:Pub/sub per auction'],
            ['worker:Auction closer (scheduled)']
          ],
          steps: [
            'Sellers create auctions; a scheduled task is registered for each end time.',
            'A bid is written to a Kafka topic keyed by auction ID (durable immediately) and processed by the consumer that owns that partition, in order.',
            'The processor compares the bid with the current highest, updates the auction with a conditional write if it wins, records every bid in the bids table, and publishes the new highest bid.',
            'Real-time servers push updates to watchers over SSE. At the end time, the closer marks the auction closed and records the winner; bids arriving after the end are rejected.'
          ]
        },
        deep: [
          {
            q: 'How do we accept bids consistently?',
            context: 'Two bids arrive at the same moment; only the higher one may become the highest.',
            options: [
              { name: 'Read the current highest, then insert if greater', verdict: 'weak', text: 'Classic read-then-write race: both bids can read the same old maximum and both be accepted as highest.' },
              { name: 'Lock the auction row while checking', verdict: 'ok', text: '`SELECT ... FOR UPDATE` serialises bids per auction. Correct, but lock waits pile up on hot auctions.' },
              { name: 'Conditional update on the auction\'s highest bid', verdict: 'best', text: 'Update the auction only if the new amount beats the stored maximum, in one atomic statement, and record the bid either way. No explicit lock, and the database guarantees only the higher bid wins.', code: { lang: 'sql', src: c`
UPDATE auctions
SET max_bid = $2, max_bidder = $3, version = version + 1
WHERE id = $1 AND max_bid < $2 AND status = 'open' AND end_time > now();
-- 1 row → accepted; 0 rows → outbid, closed or ended
INSERT INTO bids (auction_id, bidder_id, amount, accepted) VALUES ($1, $3, $2, <rows = 1>);
` } }
            ]
          },
          {
            q: 'How do we never lose a bid during a last-minute burst?',
            context: 'Hundreds of bids per second on one auction in its final minute.',
            options: [
              { name: 'Write directly to the database and hope it keeps up', verdict: 'ok', text: 'Usually fine, but a slow database during a burst means rejected or timed-out bids at the worst moment.' },
              { name: 'Durable log first, ordered processing per auction', verdict: 'best', text: 'Append each bid to Kafka keyed by auction ID and acknowledge receipt once it is replicated. One consumer per partition processes each auction\'s bids in order (a single writer per auction), so there is no contention at all. If the database slows down, bids wait in the log rather than being lost. The client is told accepted or outbid as soon as its bid is processed, typically within milliseconds.' }
            ]
          },
          {
            q: 'How do watchers see new bids in real time?',
            context: 'Up to 100K watchers on a single hot auction.',
            options: [
              { name: 'Clients poll every few seconds', verdict: 'ok', text: 'Simple, but laggy and expensive at scale.' },
              { name: 'SSE with pub/sub per auction', verdict: 'best', text: 'The bid processor publishes each new highest bid to the auction\'s channel; real-time servers subscribed to that channel push it to watchers over SSE. Clients reconnect and fetch the current state on resume.' }
            ]
          },
          {
            q: 'How do we close auctions exactly on time?',
            context: 'Bids received after the end time must not win.',
            options: [
              { name: 'Cron job scanning for ended auctions every minute', verdict: 'ok', text: 'Auctions close up to a minute late unless every bid also checks the end time.' },
              { name: 'Server-side end-time check plus a scheduled closer', verdict: 'best', text: 'The acceptance condition includes `end_time > now()` using the database or processor clock, so late bids are rejected at the exact moment regardless of when the closer runs. A delay queue or job scheduler fires at the end time to mark the auction closed, determine the winner and notify users. Optionally, extend the end time when a bid arrives in the final seconds to discourage sniping.' }
            ]
          }
        ]
      },
      points: [
        'Accept bids with a conditional update on the auction\'s maximum, or a single writer per auction.',
        'Write bids to a durable log keyed by auction to absorb bursts and keep strict ordering.',
        'Record every bid, accepted or not, for auditing and disputes.',
        'Push highest-bid updates over SSE via per-auction pub/sub.',
        'Enforce the end time in the acceptance check, and close auctions with a scheduled task.'
      ],
      tip: 'Clarify whether the winner pays their own bid or the second-highest price plus an increment (as eBay\'s proxy bidding effectively does). It changes what you store, and asking shows product awareness.',
      related: ['dealing-with-contention', 'kafka', 'realtime-updates', 'design-job-scheduler']
    },
    {
      id: 'design-flash-sale',
      title: 'Design a Flash Sale System',
      short: 'Flash sale',
      level: 3,
      tags: ['contention', 'inventory', 'redis', 'waiting room', 'load shedding'],
      summary: 'Sell a small, fixed stock of a product to a crowd that is a thousand times larger, all arriving in the same second, without overselling, while keeping the rest of the site up and the process fair.',
      details: [
        'A flash sale is contention taken to the extreme: perhaps 10,000 units and several million buyers clicking "buy" the instant the sale opens. The database row holding the stock count becomes the hottest object in the system. Most requests will fail, and the job is to make them fail quickly, fairly and cheaply.',
        'The design shapes traffic before it reaches inventory: static pages from the CDN, a waiting room or token gate, an atomic stock counter in memory, asynchronous order creation, and reservations that expire if payment does not complete.'
      ],
      design: {
        functional: [
          'Users can view the sale page and see when the sale opens.',
          'Users can attempt to buy the sale item once it opens (limit one per user).',
          'Successful buyers complete payment within a time limit; unpaid reservations return to stock.',
          'Users see clearly when the item is sold out.'
        ],
        nonFunctional: [
          'Never oversell.',
          'Handle millions of requests in the first seconds without affecting the rest of the site.',
          'Respond to purchase attempts within a second or two (success, queued or sold out).',
          'Fairness: roughly first come, first served; resist bots.'
        ],
        outOfScope: ['the general catalogue and cart', 'shipping and fulfilment'],
        scale: c`
Stock: 10K units; interested users: 5M
First second: up to 1M purchase attempts/s → 99% must fail fast
Successful orders: 10K → trivial for the order database once traffic is shaped
`,
        entities: [
          ['Sale', 'Product, start time, stock, per-user limit.'],
          ['Inventory counter', 'Remaining units (in Redis during the sale).'],
          ['Reservation', 'User, sale, expiry; converted to an order on payment.'],
          ['Order', 'User, product, payment status.']
        ],
        api: c`
GET  /sales/{saleId}                       -> static details (CDN-cached), opensAt
POST /sales/{saleId}/attempts              (requires admission token)
-> 202 { "status": "reserved", "reservationId": "r_5", "payBy": "..." }
-> 409 { "status": "sold_out" } | 429 { "status": "try_again" }
POST /orders   { "reservationId": "r_5", "paymentToken": "tok_..." }
`,
        hld: {
          layers: [
            ['client:Buyers'],
            ['edge:CDN (static sale page)', 'edge:Gateway (rate limits, waiting room)'],
            ['svc:Sale service', 'svc:Order service'],
            ['cache:Redis (stock, per-user flags)', 'queue:Reservation queue', 'db:Orders DB'],
            ['ext:Payment provider']
          ],
          steps: [
            'The sale page is static and served by the CDN; a countdown runs on the client. The rest of the site runs on separate capacity.',
            'At opening, the gateway rate-limits per user and IP and admits users through a waiting room in batches, issuing signed admission tokens.',
            'The sale service runs one atomic Redis script: check the user has not bought, decrement stock if positive, record the reservation with a TTL. If stock is zero, it answers sold out instantly.',
            'Reservations are written asynchronously to the orders database via a queue. The buyer pays; on success the order is confirmed; on expiry, stock is returned to the counter.'
          ]
        },
        deep: [
          {
            q: 'How do we absorb the first-second surge?',
            context: 'A million requests per second hit one product.',
            options: [
              { name: 'Let requests reach the application and database', verdict: 'weak', text: 'The database collapses under lock contention and the whole site goes down with it.' },
              { name: 'Static pages, rate limits and a waiting room', verdict: 'best', text: 'Serve everything that does not need the server (page, images, countdown) from the CDN. Rate limit per user and IP at the edge, and admit users from a waiting room in batches the inventory service can handle. Once stock is gone, the edge itself can return sold out from a cached flag, so late traffic never reaches the backend.' }
            ]
          },
          {
            q: 'How do we decrement stock without overselling at very high throughput?',
            context: 'Thousands of admitted buyers per second compete for the same counter.',
            options: [
              { name: 'Row lock on the inventory row in the database', verdict: 'weak', text: 'Correct, but every request queues on the same row lock, so throughput is a few hundred to a few thousand per second at best, and latency explodes.' },
              { name: 'Atomic Redis script, orders written asynchronously', verdict: 'best', text: 'Keep the sale stock in Redis and run a Lua script that atomically enforces the per-user limit and decrements stock only when it is positive. Redis handles this at very high rates. Winners get a reservation immediately; order rows are created asynchronously from a queue. The database later reconciles with Redis, and its own constraints remain the final check.', code: { lang: 'lua', src: c`
-- KEYS[1] = stock:{sale}, KEYS[2] = bought:{sale}; ARGV[1] = userId
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then
  return -1                          -- already bought
end
local left = tonumber(redis.call('GET', KEYS[1]) or '0')
if left <= 0 then
  return 0                           -- sold out
end
redis.call('DECR', KEYS[1])
redis.call('SADD', KEYS[2], ARGV[1])
return 1                             -- reserved
` } }
            ]
          },
          {
            q: 'What happens when a winner never pays?',
            context: 'Some reservations will be abandoned.',
            options: [
              { name: 'Keep the unit reserved forever', verdict: 'weak', text: 'Stock is lost and the sale ends with unsold units.' },
              { name: 'Time-limited reservations that return stock', verdict: 'best', text: 'Each reservation has a payment deadline (for example 10 minutes). A delay queue or sweeper fires at the deadline; if unpaid, it increments the stock counter and frees the user flag, so queued users can take the unit. Payment confirmation and expiry use a conditional state change so a late payment and an expiry cannot both succeed.' }
            ]
          },
          {
            q: 'How do we keep it fair and resist bots?',
            context: 'Scripts can fire thousands of requests at the opening instant.',
            options: [
              { name: 'No special handling', verdict: 'weak', text: 'Bots buy most of the stock.' },
              { name: 'Identity limits, challenges and randomised admission', verdict: 'best', text: 'Require logged-in, verified accounts with one purchase per account, add a challenge (CAPTCHA) before entering the waiting room, and randomise order among users who arrive before opening so millisecond advantages do not matter. Signed admission tokens prevent skipping the queue.' }
            ]
          }
        ]
      },
      points: [
        'Shape traffic before it reaches inventory: CDN pages, edge rate limits, a waiting room and cached sold-out flags.',
        'Decrement stock atomically in Redis with a script that also enforces per-user limits.',
        'Create orders asynchronously; reconcile with the database, whose constraints remain the final guard.',
        'Expire unpaid reservations and return their stock with a conditional state change.',
        'Use verified accounts, challenges and randomised admission for fairness.'
      ],
      tip: 'Say early that almost every request will fail, and that the goal is to make failures fast and cheap. It reframes the problem in the way interviewers want.',
      related: ['dealing-with-contention', 'design-ticketmaster', 'redis', 'design-rate-limiter']
    },
    {
      id: 'design-payment-system',
      title: 'Design a Payment System',
      short: 'Payment system',
      level: 3,
      tags: ['payments', 'idempotency', 'ledger', 'reconciliation', 'webhooks'],
      summary: 'Let merchants charge customers\' cards through an API, guaranteeing that no payment is ever lost or charged twice, every movement of money is recorded in a ledger, and merchants are reliably notified of outcomes.',
      details: [
        'A payment system (in the style of Stripe or Adyen) sits between merchants and card networks or acquiring banks. The volume is moderate compared with social products; the bar for correctness is far higher. Network failures happen mid-payment, external processors time out without saying whether the charge succeeded, and merchants retry. None of that may produce a double charge or a lost payment.',
        'The design centres on idempotency, an explicit payment state machine, handling unknown outcomes, a double-entry ledger, reconciliation with external records, reliable webhooks and keeping card data in a small, isolated, compliant zone.'
      ],
      design: {
        functional: [
          'Merchants can create a payment for an amount and currency and confirm it with a customer\'s payment method.',
          'Merchants can check a payment\'s status.',
          'Merchants receive webhooks when a payment succeeds, fails or is refunded.',
          'Merchants can refund payments fully or partially.'
        ],
        nonFunctional: [
          'Never charge twice, and never lose a payment (correctness over latency).',
          'Complete audit trail of every money movement.',
          'High availability (99.99%) for the payment API.',
          'Security and compliance: card numbers handled only in an isolated, PCI-compliant zone.',
          'Scale to about 10K payments per second at peak.'
        ],
        outOfScope: ['merchant onboarding and KYC', 'fraud models (mention as a step)', 'payouts to merchants'],
        entities: [
          ['Merchant', 'Account and API keys.'],
          ['Payment', 'Amount, currency, status (created, processing, succeeded, failed, refunded), idempotency key.'],
          ['Attempt', 'One call to an external processor, with its request, response and outcome.'],
          ['Ledger entry', 'Immutable debit or credit to an account, grouped into balanced transactions.'],
          ['Webhook event', 'Event type, payload, delivery attempts.']
        ],
        api: c`
POST /v1/payments
Idempotency-Key: ord_981_attempt_1
{ "amount": 4999, "currency": "usd", "paymentMethod": "pm_tok_8f2", "description": "Order 981" }
-> 201 { "id": "pay_77", "status": "processing" }

GET  /v1/payments/pay_77                -> { "status": "succeeded", ... }
POST /v1/refunds  { "payment": "pay_77", "amount": 1000 }   (Idempotency-Key required)
# Webhook to merchant
POST https://merchant.example/webhooks  Stripe-Signature-style HMAC header
{ "type": "payment.succeeded", "data": { "id": "pay_77" } }
`,
        hld: {
          layers: [
            ['client:Merchant servers'],
            ['edge:API gateway (auth, rate limits)'],
            ['svc:Payment service', 'svc:Card vault (PCI zone)', 'svc:Webhook dispatcher'],
            ['db:Payments + ledger (Postgres)', 'queue:Outbox → Kafka'],
            ['ext:Card networks / acquirers', 'worker:Reconciliation jobs']
          ],
          steps: [
            'Card details are tokenised by the vault (collected client-side), so the main services only handle tokens.',
            'The payment service checks the idempotency key, creates the payment in `processing`, and records an attempt before calling the external processor with its own idempotency reference.',
            'On a definite answer, it updates the payment state and writes balanced ledger entries in the same transaction, plus an outbox event.',
            'The outbox feeds Kafka; the webhook dispatcher delivers signed events with retries. Reconciliation jobs compare internal records with processor settlement files daily.'
          ]
        },
        deep: [
          {
            q: 'How do we prevent double charges when merchants retry?',
            context: 'A merchant\'s request times out on their side after we charged the card; they retry.',
            options: [
              { name: 'Trust merchants not to retry', verdict: 'weak', text: 'Retries are inevitable; double charges follow.' },
              { name: 'Idempotency keys stored with the result', verdict: 'best', text: 'Require an `Idempotency-Key` on every mutating request. Store the key with a hash of the request and, once finished, the response. A retry with the same key returns the stored response without re-executing; a retry with the same key but different parameters is rejected. A unique constraint on (merchant, key) makes this safe under concurrent retries.', code: { lang: 'sql', src: c`
INSERT INTO idempotency_keys (merchant_id, key, request_hash, status)
VALUES ($1, $2, $3, 'in_progress')
ON CONFLICT (merchant_id, key) DO NOTHING
RETURNING key;    -- no row → a previous request owns this key: return its stored response
` } }
            ]
          },
          {
            q: 'What do we do when the processor times out and the outcome is unknown?',
            context: 'The charge may or may not have happened at the bank.',
            options: [
              { name: 'Retry the charge immediately', verdict: 'weak', text: 'If the first attempt succeeded, the customer is charged twice.' },
              { name: 'Mark as failed', verdict: 'weak', text: 'If it actually succeeded, the merchant thinks it failed and the money is in limbo.' },
              { name: 'Keep it pending and resolve it explicitly', verdict: 'best', text: 'Leave the payment in `processing` with the attempt marked `unknown`. Query the processor for the status of that specific attempt (using the reference we sent), or retry with the same processor-level idempotency reference so the bank deduplicates. A background resolver retries until there is a definite answer, and daily reconciliation with settlement files catches anything left. Merchants see `processing` until then.' }
            ]
          },
          {
            q: 'How do we record money movements correctly?',
            context: 'Balances must be explainable and auditable years later.',
            options: [
              { name: 'Update a balance column in place', verdict: 'weak', text: 'No history, lost updates under concurrency, and no way to prove how a balance arose.' },
              { name: 'Append-only double-entry ledger', verdict: 'best', text: 'Every money movement is a transaction of immutable entries whose debits and credits sum to zero, for example debit the customer funding account and credit the merchant pending balance. Balances are derived by summing entries (with cached running totals). Errors are fixed by new reversing entries, never edits. This gives a complete audit trail and makes reconciliation possible.' }
            ]
          },
          {
            q: 'How do merchants reliably learn about outcomes?',
            context: 'Merchant endpoints are sometimes down or slow.',
            options: [
              { name: 'Call the webhook once inside the payment flow', verdict: 'weak', text: 'A slow merchant endpoint slows payments, and a failed call loses the event.' },
              { name: 'Outbox plus a webhook dispatcher with retries', verdict: 'best', text: 'Write the event to an outbox table in the same transaction as the state change, relay it to Kafka, and let a dispatcher deliver it with exponential backoff for up to a few days, signing each payload with an HMAC so merchants can verify it. Merchants can also poll the payment status or list events, so webhooks are a convenience rather than the only channel.' }
            ]
          }
        ]
      },
      points: [
        'Require idempotency keys and store responses so retries never repeat side effects.',
        'Model payments as a state machine; unknown processor outcomes stay pending until resolved, never retried blindly.',
        'Record money in an append-only, balanced double-entry ledger.',
        'Reconcile internal records against processor settlement files regularly.',
        'Publish events with an outbox and deliver signed webhooks with retries.',
        'Keep card data in a small, isolated vault and pass tokens everywhere else.'
      ],
      tip: 'Use the word "unknown" deliberately. Explaining how you handle a timeout where you do not know whether money moved is the single most important part of this interview.',
      related: ['api-design', 'multi-step-processes', 'temporal', 'change-data-capture']
    },
    {
      id: 'design-robinhood',
      title: 'Design a Stock Trading App (Robinhood)',
      short: 'Trading app (Robinhood)',
      level: 3,
      tags: ['market data', 'sse', 'orders', 'external systems', 'consistency'],
      summary: 'Stream live stock prices to millions of users and let them place, track and cancel orders that are executed by an external exchange or broker, without ever losing or duplicating an order.',
      details: [
        'A retail brokerage app does not match trades itself; it routes orders to exchanges or market makers. That makes the core challenge integrating with an external system that confirms asynchronously, while keeping the user\'s view of their orders accurate. Separately, market data must be fanned out to millions of screens with sub-second latency, and traffic spikes sharply at market open.',
        'The deep dives are real-time price delivery, reliable order submission and state tracking, and the race between cancellations and fills.'
      ],
      design: {
        functional: [
          'Users can see live prices for stocks they view or follow.',
          'Users can place market and limit orders.',
          'Users can cancel open orders.',
          'Users can view their orders, fills and positions.'
        ],
        nonFunctional: [
          'Price updates reach users within a few hundred milliseconds.',
          'Orders are never lost or submitted twice; order state is eventually exact.',
          'High availability, especially at market open, with sharp traffic spikes.',
          'Scale to about 20M users and thousands of orders per second at peak.'
        ],
        outOfScope: ['options and crypto', 'margin and risk engines', 'building a matching engine'],
        scale: c`
Symbols: ~10K actively traded; market data updates: up to millions/s across all symbols
Concurrent app users at open: ~5M, each watching ~10 symbols
Orders at open: ~10K/s for a few minutes
`,
        entities: [
          ['User', 'Account, buying power.'],
          ['Symbol', 'Ticker and metadata.'],
          ['Quote', 'Latest price per symbol (ephemeral).'],
          ['Order', 'User, symbol, side, type, quantity, limit price, status, client order ID, exchange order ID.'],
          ['Fill and position', 'Executions and resulting holdings.']
        ],
        api: c`
GET    /quotes?symbols=AAPL,MSFT
GET    /quotes/stream?symbols=AAPL,MSFT     Accept: text/event-stream
POST   /orders   Idempotency-Key: 3b1e...   { "symbol": "AAPL", "side": "buy", "type": "limit", "qty": 5, "limitPrice": 187.50 }
-> 202 { "orderId": "o_1", "status": "pending" }
DELETE /orders/{orderId}                    -> 202 { "status": "cancel_requested" }
GET    /orders?status=open
`,
        hld: {
          layers: [
            ['ext:Market data feed', 'client:Mobile / web'],
            ['worker:Price processor', 'edge:API gateway'],
            ['cache:Redis (latest quotes, pub/sub)', 'svc:SSE quote servers', 'svc:Order service'],
            ['db:Orders + positions (Postgres)', 'svc:Order gateway (FIX)'],
            ['ext:Exchanges / brokers']
          ],
          steps: [
            'A price processor consumes the market data feed, keeps the latest quote per symbol in Redis, and publishes updates to per-symbol channels.',
            'Clients open an SSE stream for the symbols on screen; quote servers subscribe to just those symbols and forward updates, conflated to a few per second.',
            'Placing an order stores it as `pending` with a client order ID, then the order gateway submits it to the exchange over FIX.',
            'Execution reports (acknowledged, partially filled, filled, cancelled, rejected) flow back and update order status and positions idempotently; users are notified.'
          ]
        },
        deep: [
          {
            q: 'How do we deliver live prices to millions of users?',
            context: 'Each user watches a handful of symbols; some symbols update hundreds of times per second.',
            options: [
              { name: 'Clients poll quotes every second', verdict: 'weak', text: 'Millions of requests per second, mostly returning unchanged data, with up to a second of lag.' },
              { name: 'SSE with per-symbol subscriptions and conflation', verdict: 'best', text: 'Quote servers subscribe only to the symbols their connected clients watch. Rather than forwarding every tick, they conflate: send the latest price for each symbol at most a few times per second per client, which is all a human can see. This cuts fan-out traffic by orders of magnitude while keeping latency low.' }
            ]
          },
          {
            q: 'How do we make order submission reliable?',
            context: 'The exchange connection can drop after we send an order but before we hear back.',
            options: [
              { name: 'Send the order, then save it if the exchange accepts', verdict: 'weak', text: 'A crash after sending leaves an order live at the exchange that we have no record of.' },
              { name: 'Persist first, submit with a client order ID, reconcile', verdict: 'best', text: 'Save the order as `pending` with a unique client order ID before sending it. The exchange deduplicates by that ID, so resending after a timeout is safe. If the outcome is unknown, query the exchange by client order ID. Execution reports are processed idempotently (keyed by exchange execution ID), and end-of-day reconciliation compares our records with the broker\'s.' }
            ]
          },
          {
            q: 'What if a cancel races with a fill?',
            context: 'The user taps cancel just as the order executes.',
            options: [
              { name: 'Mark the order cancelled immediately', verdict: 'weak', text: 'If the exchange filled it first, the user sees "cancelled" but owns the shares.' },
              { name: 'Cancel is a request; the exchange decides', verdict: 'best', text: 'Set the order to `cancel_requested` and send a cancel to the exchange. The final state comes only from the exchange\'s execution report, which may say cancelled, filled or partially filled then cancelled. The UI shows the pending state until then.' }
            ]
          }
        ]
      },
      points: [
        'Stream quotes over SSE, subscribe servers per symbol, and conflate updates to what humans can see.',
        'Persist orders before submitting, and use client order IDs so resubmission is safe.',
        'Treat the exchange as the source of truth for fills and cancels; process execution reports idempotently.',
        'Model cancel as a request whose result arrives asynchronously.',
        'Pre-scale for market open and reconcile daily with the broker.'
      ],
      tip: 'Point out early that the app routes orders rather than matching them. It moves the conversation to the integration problems that the interviewer actually cares about.',
      related: ['realtime-updates', 'design-payment-system', 'multi-step-processes', 'redis']
    },
    {
      id: 'design-price-tracker',
      title: 'Design a Price Tracking Service',
      short: 'Price tracker',
      level: 2,
      tags: ['crawling', 'time series', 'alerts', 'prioritisation', 'browser extension'],
      summary: 'Track prices of hundreds of millions of products on a large retailer, show price-history charts, and alert users when a product drops below their target price, despite strict limits on how fast you can fetch pages.',
      details: [
        'A price tracker (in the spirit of camelcamelcamel or Keepa) watches products on a retailer you do not control. You cannot fetch every page every hour, because the retailer limits crawl rates. The design has to decide which products to check how often, store price history efficiently, and match price changes against millions of alert thresholds.',
        'A browser extension can contribute prices observed by users while they shop, which helps freshness for popular products but needs validation.'
      ],
      design: {
        functional: [
          'Users can view a product\'s price history as a chart.',
          'Users can create alerts that notify them when a product\'s price falls below a target.',
          'A browser extension shows price history on product pages.'
        ],
        nonFunctional: [
          'Alerts fire within about an hour of a qualifying price drop for watched products.',
          'Price history loads in under 500 ms.',
          'Respect the retailer\'s crawl rate limits.',
          'Scale: about 500M products, 10M users with alerts.'
        ],
        outOfScope: ['multiple retailers (mention as an extension)', 'affiliate revenue', 'price predictions'],
        scale: c`
Products: 500M; crawl budget: ~1K pages/s ≈ 86M/day → each product once per ~6 days on average ✗ for watched items
Products with alerts: ~20M → must be crawled far more often than the rest
Price changes are rare: most crawls see no change
`,
        entities: [
          ['Product', 'Retailer ID, title, current price, crawl priority, last checked.'],
          ['Price point', 'Product, price, time (stored only on change).'],
          ['Alert', 'User, product, target price, status.'],
          ['User', 'Account and notification settings.']
        ],
        api: c`
GET    /products/{productId}/history?range=1y   -> [{ "t": "2026-11-28", "price": 79.99 }, ...]
POST   /alerts   { "productId": "B0C9...", "targetPrice": 59.99 }   -> { "alertId": "al_1" }
DELETE /alerts/{alertId}
POST   /observations   { "productId": "B0C9...", "price": 64.99 }     # from the browser extension
`,
        hld: {
          layers: [
            ['client:Web / extension'],
            ['edge:API gateway'],
            ['svc:Product + history service', 'svc:Alert service', 'worker:Crawl scheduler + crawlers'],
            ['db:Price history (time series / wide-column)', 'db:Alerts DB', 'queue:Price-change events'],
            ['worker:Alert matcher', 'svc:Notification service']
          ],
          steps: [
            'A crawl scheduler ranks products by priority (number of alerts, views, volatility) and feeds crawlers within the retailer\'s rate limit.',
            'Crawlers and validated extension observations update the current price; when it changes, a price point is appended and a price-change event is published.',
            'The alert matcher consumes price changes, finds alerts for that product whose target is at or above the new price, and sends notifications once per alert.',
            'History charts read a product\'s price points from the history store, cached for popular products.'
          ]
        },
        deep: [
          {
            q: 'How do we keep prices fresh under a strict crawl budget?',
            context: '500M products, but only about 86M fetches per day allowed.',
            options: [
              { name: 'Crawl all products round-robin', verdict: 'weak', text: 'Each product is checked about once a week, so most alerts fire days late.' },
              { name: 'Priority-based adaptive crawling plus crowdsourcing', verdict: 'best', text: 'Score each product by demand (active alerts, page views) and volatility (how often its price changed recently), and crawl high scores often (hourly) and the long tail rarely. Add prices reported by extension users as they browse: cross-check them (several matching reports, or a confirming crawl) before triggering alerts, since reports can be wrong or malicious.' }
            ]
          },
          {
            q: 'How do we store price history efficiently?',
            context: 'Most crawls see an unchanged price.',
            options: [
              { name: 'One row per crawl', verdict: 'ok', text: 'Simple, but stores the same price repeatedly; billions of redundant rows.' },
              { name: 'Store changes only, partitioned by product', verdict: 'best', text: 'Append a price point only when the price differs from the last one, in a store partitioned by product and sorted by time (Cassandra, DynamoDB or a time-series database). A chart is a single-partition range read, and storage shrinks dramatically. Precompute daily min and max for long ranges.' }
            ]
          },
          {
            q: 'How do we match price changes against millions of alerts?',
            context: 'One price drop may satisfy thousands of alerts on a popular product.',
            options: [
              { name: 'Scan all alerts on every price change', verdict: 'weak', text: '10M alerts scanned per change is far too slow.' },
              { name: 'Alerts indexed by product and target price', verdict: 'best', text: 'Index alerts by `(product_id, target_price)`. On a price change to P, a range query returns alerts for that product with `target_price >= P` that are still active. Mark them notified in the same step so a later crawl does not notify again, and batch notifications.', code: { lang: 'sql', src: c`
UPDATE alerts SET status = 'notified', notified_at = now()
WHERE product_id = $1 AND target_price >= $2 AND status = 'active'
RETURNING user_id, target_price;     -- send one notification per returned row
` } }
            ]
          }
        ]
      },
      points: [
        'Allocate a fixed crawl budget by demand and volatility rather than crawling uniformly.',
        'Use crowdsourced prices from the extension, validated before they trigger alerts.',
        'Store only price changes, partitioned by product and sorted by time.',
        'Index alerts by product and target price and mark them notified atomically.',
        'Publish price-change events so alert matching is decoupled from crawling.'
      ],
      tip: 'The crawl budget arithmetic (500M products versus about 86M fetches per day) is the insight that drives the design. Do it early.',
      related: ['design-web-crawler', 'time-series-databases', 'design-notification-system', 'database-indexing']
    },
    {
      id: 'design-ad-click-aggregator',
      title: 'Design an Ad Click Aggregator',
      short: 'Ad click aggregator',
      level: 3,
      tags: ['stream processing', 'kafka', 'flink', 'olap', 'exactly-once', 'reconciliation'],
      summary: 'Record every ad click, redirect the user to the advertiser, and give advertisers near-real-time click counts per ad at minute granularity, with counts accurate enough to bill on.',
      details: [
        'Ad clicks are money: advertisers pay per click, so every click must be counted exactly once, and fraudulent or duplicate clicks filtered out. At the same time advertisers want dashboards that update within a minute, queried across arbitrary time ranges.',
        'The standard design streams click events through Kafka into a stream processor that aggregates per ad per minute, writes results to an analytical (OLAP) store for fast queries, and keeps raw events in a data lake for batch reconciliation.'
      ],
      design: {
        functional: [
          'Users who click an ad are redirected to the advertiser\'s site.',
          'Advertisers can query click counts per ad over time, at minute granularity and above.'
        ],
        nonFunctional: [
          'Scale: about 10K clicks per second on average, with peaks several times higher.',
          'Metrics queries return in under 1 second; data is at most about a minute behind.',
          'Counts are accurate: no lost clicks, duplicates removed (they are billed).',
          'Fault-tolerant: no data loss when components fail.'
        ],
        outOfScope: ['ad serving and auction', 'conversion tracking', 'advanced fraud models (mention filtering)'],
        scale: c`
Clicks: 10K/s avg (~860M/day), 50K/s peak
Raw event ~200 B → ~170 GB/day to the data lake
Aggregates: 10M ads × 1,440 minutes/day = up to 14B rows/day (sparse in practice); roll up to hours and days
`,
        entities: [
          ['Ad', 'Advertiser, target URL.'],
          ['Click event', 'Impression ID, ad ID, user or device, timestamp.'],
          ['Aggregate', 'Ad ID, minute, click count, unique users.']
        ],
        api: c`
GET /ads/{adId}/click?impression=imp_9f2c...&sig=...   -> 302 Location: https://advertiser.example/landing
GET /ads/{adId}/metrics?from=2026-12-08T00:00Z&to=2026-12-08T12:00Z&granularity=minute
-> { "points": [{ "t": "2026-12-08T00:00Z", "clicks": 412, "uniqueUsers": 398 }, ...] }
`,
        hld: {
          layers: [
            ['client:Users clicking ads', 'client:Advertiser dashboards'],
            ['svc:Click service (redirect)', 'svc:Metrics query service'],
            ['queue:Kafka clicks (keyed by ad ID)', 'db:OLAP store (ClickHouse / Pinot)'],
            ['worker:Flink aggregation (1-min windows)', 'blob:Data lake (raw clicks)'],
            ['worker:Batch reconciliation (daily)']
          ],
          steps: [
            'The click service validates the signed impression, publishes the click event to Kafka, and immediately redirects the user (302).',
            'Flink consumes the topic, deduplicates by impression ID, filters obvious bot traffic, and counts clicks per ad in one-minute event-time windows.',
            'Window results are written to the OLAP store with idempotent upserts keyed by (ad, minute); rollups to hour and day are maintained for long ranges.',
            'Raw events are also archived to the data lake; a daily batch job recomputes counts and corrects any discrepancies in the OLAP store.'
          ]
        },
        deep: [
          {
            q: 'How do we aggregate clicks in near real time?',
            context: 'Advertisers want minute-level counts within about a minute.',
            options: [
              { name: 'Insert each click into a database and COUNT on query', verdict: 'weak', text: 'Tens of thousands of inserts per second plus heavy aggregation queries over billions of rows.' },
              { name: 'Hourly batch jobs over raw logs', verdict: 'ok', text: 'Accurate and simple, but dashboards are an hour or more behind.' },
              { name: 'Stream processing with windowed aggregation', verdict: 'best', text: 'Kafka feeds Flink, which keeps per-ad counts in one-minute tumbling windows using event time and watermarks (so late clicks land in the right minute), and flushes each window to the OLAP store. Queries read pre-aggregated rows, so they are fast for any range.' }
            ]
          },
          {
            q: 'How do we make sure counts are exact enough to bill?',
            context: 'Failures, retries and replays must not lose or double-count clicks.',
            options: [
              { name: 'Rely on the stream alone', verdict: 'ok', text: 'With Kafka replication, Flink checkpoints and idempotent upserts keyed by (ad, minute), the stream is close to exactly once, but bugs, late data and edge cases still creep in.' },
              { name: 'Stream for freshness, batch for truth', verdict: 'best', text: 'Keep the streaming path for near-real-time numbers and archive every raw click to a data lake. A daily batch job recomputes the counts from raw data and overwrites the stream\'s results where they differ. Billing uses the reconciled numbers. Kafka with replication factor 3 and `acks=all` ensures raw events are not lost in between.' }
            ]
          },
          {
            q: 'How do we filter duplicate and fraudulent clicks?',
            context: 'Double-clicks, retried redirects and bots all inflate counts.',
            options: [
              { name: 'Count every request', verdict: 'weak', text: 'Advertisers are billed for duplicates and bot traffic.' },
              { name: 'Signed impressions and deduplication by impression ID', verdict: 'best', text: 'Each ad impression carries a signed, unique impression ID generated at serve time. The click service rejects unsigned or tampered IDs, and Flink keeps a keyed state of seen impression IDs (with a TTL of the dedup window) so only the first click per impression counts. Basic bot filters (known bad agents, impossible rates per device) run in the same job; deeper fraud analysis happens in batch.' }
            ]
          },
          {
            q: 'What about a very hot ad?',
            context: 'Partitioning by ad ID sends a viral ad\'s clicks to one partition.',
            options: [
              { name: 'Keep a single partition per ad', verdict: 'ok', text: 'Fine for most ads, but one viral campaign can overload a partition and its consumer.' },
              { name: 'Salt hot ad keys', verdict: 'best', text: 'For ads above a click-rate threshold, append a random suffix (`ad_42:0` to `ad_42:9`) to spread their events over several partitions, aggregate each sub-key, then sum the sub-keys in a second, tiny aggregation step before writing.' }
            ]
          }
        ]
      },
      points: [
        'Publish clicks to Kafka and redirect immediately; never block the user on counting.',
        'Aggregate in Flink with one-minute event-time windows and write idempotently to an OLAP store.',
        'Archive raw events and reconcile with a daily batch job; bill on reconciled numbers.',
        'Deduplicate by signed impression ID and filter obvious bots in the stream.',
        'Salt hot ad keys across partitions and merge sub-aggregates.'
      ],
      tip: 'Mention the stream-plus-batch reconciliation explicitly. When money depends on counts, interviewers expect a source of truth beyond the real-time path.',
      related: ['flink', 'kafka', 'design-top-k', 'scaling-writes']
    },
    {
      id: 'design-metrics-monitoring',
      title: 'Design a Metrics Monitoring System',
      short: 'Metrics monitoring',
      level: 3,
      tags: ['time series', 'ingestion', 'alerting', 'downsampling', 'cardinality'],
      summary: 'Collect metrics from hundreds of thousands of hosts, store them efficiently, power dashboards over hours to months of data, and fire alerts within a minute when thresholds are crossed.',
      details: [
        'A monitoring platform (in the spirit of Datadog or a Prometheus-based stack) ingests a constant firehose of small time-series points, must never fall over even when the systems it watches are failing, and answers both "last 15 minutes, 10-second resolution" and "last year, daily resolution" queries quickly.',
        'The deep dives are scalable ingestion, time-series storage with downsampling and retention, fast queries, and alert evaluation.'
      ],
      design: {
        functional: [
          'Agents on hosts and services send metrics (name, labels, value, timestamp).',
          'Users can query metrics and build dashboards with charts.',
          'Users can define alert rules (for example, error rate above 5% for 5 minutes) and receive notifications.'
        ],
        nonFunctional: [
          'Ingest about 5M points per second without losing data, even during incidents.',
          'Dashboard queries over recent data return in under 2 seconds.',
          'Alerts fire within about 1 minute of the condition becoming true.',
          'Retain data for 15 months, with lower resolution for older data.'
        ],
        outOfScope: ['logs and traces', 'anomaly-detection models', 'agent implementation details'],
        scale: c`
Hosts: 500K × 100 metrics every 10 s → 5M points/s
Raw: 5M × 16 B ≈ 80 MB/s ≈ 7 TB/day uncompressed; ~1.5 B/point compressed → ~650 GB/day
Retention: raw 15 days, 1-min rollups 3 months, 1-hour rollups 15 months
`,
        entities: [
          ['Series', 'Metric name plus label set.'],
          ['Data point', 'Series, timestamp, value.'],
          ['Dashboard', 'Saved queries and layout.'],
          ['Alert rule', 'Query expression, threshold, duration, notification channels.'],
          ['Alert state', 'Per rule and series: ok, pending, firing, resolved.']
        ],
        api: c`
POST /v1/ingest        (batched, compressed)  [{ "metric": "http_errors", "labels": { "service": "cart" }, "ts": 1765180800, "value": 3 }, ...]
GET  /v1/query?expr=sum(rate(http_errors{service="cart"}[5m]))&from=-1h&step=30s
POST /v1/alerts        { "expr": "error_rate{service=\"cart\"} > 0.05", "for": "5m", "notify": ["pagerduty:team-cart"] }
`,
        hld: {
          layers: [
            ['client:Agents on hosts'],
            ['edge:Ingestion gateways'],
            ['queue:Kafka (by series hash)'],
            ['worker:TSDB writers', 'worker:Stream alert evaluator'],
            ['db:Time-series storage (hot SSD, cold S3)', 'worker:Downsampler'],
            ['svc:Query service + cache', 'svc:Notification service']
          ],
          steps: [
            'Agents batch and compress points and send them to stateless ingestion gateways, which validate them, enforce per-tenant limits and write to Kafka partitioned by series hash.',
            'TSDB writers consume their partitions, build compressed in-memory blocks per series, and flush time-partitioned blocks to SSD; older blocks move to object storage.',
            'A downsampler builds 1-minute and 1-hour rollups (min, max, sum, count) and retention jobs delete expired raw blocks.',
            'The query service fans a query out to the relevant shards and time blocks, choosing rollups for long ranges, merges results and caches them; the alert evaluator checks rules continuously and sends notifications on state changes.'
          ]
        },
        deep: [
          {
            q: 'How do we ingest 5M points per second reliably?',
            context: 'Traffic spikes precisely when monitored systems are in trouble.',
            options: [
              { name: 'Agents write directly to the database', verdict: 'weak', text: 'Hundreds of thousands of connections and per-point writes overwhelm storage; any storage hiccup drops data.' },
              { name: 'Batched agents, stateless gateways, Kafka buffer, sharded writers', verdict: 'best', text: 'Agents batch and compress every few seconds and buffer locally if the gateway is unreachable. Gateways write to Kafka, which absorbs bursts and storage slowdowns. Writers consume partitions keyed by series hash, so each series always goes to the same writer and can be compressed efficiently. Scale gateways and writers horizontally.' }
            ]
          },
          {
            q: 'How do we store months of data affordably?',
            context: 'Raw data would be petabytes per year.',
            options: [
              { name: 'A relational table with one row per point', verdict: 'weak', text: 'Huge indexes, no compression, slow range scans.' },
              { name: 'Compressed time-partitioned blocks with rollups and tiers', verdict: 'best', text: 'Store each series in time blocks (for example 2 hours) using delta-of-delta timestamps and XOR-compressed values, around 1 to 2 bytes per point. Keep recent blocks on SSD and older ones in object storage. Downsample older data into 1-minute and 1-hour rollups and delete raw data after its retention period.' }
            ]
          },
          {
            q: 'How do we make dashboard queries fast?',
            context: 'A "last 30 days" chart across 1,000 hosts could touch billions of raw points.',
            options: [
              { name: 'Always scan raw points', verdict: 'weak', text: 'Long-range queries are slow and expensive.' },
              { name: 'Pick resolution by range, fan out, and cache', verdict: 'best', text: 'Choose the coarsest resolution that still gives enough points for the chart (raw for the last hour, 1-minute rollups for a week, 1-hour rollups for months). Fan the query out in parallel to the shards holding the series, merge partial aggregates, and cache results for completed time ranges, so dashboards that refresh every 30 seconds only compute the newest slice.' }
            ]
          },
          {
            q: 'How do alerts fire within a minute without hammering storage?',
            context: 'Tens of thousands of rules, each evaluated continuously.',
            options: [
              { name: 'Run every rule as a query every minute', verdict: 'ok', text: 'Simple and common, but the query load grows with the number of rules and competes with dashboards.' },
              { name: 'Evaluate on the ingestion stream', verdict: 'best', text: 'An alert evaluator consumes the same Kafka stream, keeps the small windowed state each rule needs per series (for example a 5-minute rate), and evaluates as points arrive. Rules are sharded across evaluator instances by series. A state machine (ok, pending for the duration, firing, resolved) prevents flapping, and notifications are deduplicated and grouped.' }
            ]
          }
        ]
      },
      points: [
        'Batch at the agent, buffer in Kafka and shard writers by series for robust high-volume ingestion.',
        'Store compressed, time-partitioned blocks; tier old data to object storage.',
        'Downsample into rollups and apply retention per resolution.',
        'Choose query resolution by time range, fan out across shards and cache completed ranges.',
        'Evaluate alerts on the stream with a pending, firing and resolved state machine; limit label cardinality per tenant.'
      ],
      tip: 'Mention that the monitoring system must stay up when everything else is down. That justifies the buffering, the separate infrastructure and the agent-side retries.',
      related: ['time-series-databases', 'kafka', 'design-ad-click-aggregator', 'scaling-writes']
    }
  ]
});
