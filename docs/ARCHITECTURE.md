# Architecture

Day 1 of 5. Parts marked *next* are planned, not built.

## The shape of it

```
Browser                          Server (Next.js)                    Router package                Sarvam
─────────────────────            ─────────────────────               ─────────────────────         ──────────
Particle body (three.js)
Talk box  ── audio ───────────►  /api/listen ─────────────────────►  hear                    ───►  Saaras
          ── text ────────────►  /api/coach
                                   1. word list
                                   2. safety check ───────────────►  check_safety            ───►  Prism
                                   3. coach ──────────────────────►  coach_reply             ───►  105B
                                   4. voice ──────────────────────►  speak                   ───►  Bulbul
Status table  ────────────────►  /api/status ◄─────────────────────  status()
```

*Next:* a numbers engine in plain code (recovery, load, weekly volume, protein, sleep), four agents with their own tools that can see and answer each other, and a rule-based referee with the last word.

## Folders

```
health-tracker/
├── packages/
│   └── sarvam-router/        The AI middleware. Knows nothing about health or this app
│       ├── src/
│       │   ├── index.ts      createRouter() and one function for each task
│       │   ├── routes.ts     Task → product, model, time limit, fallback, cache, cost cap
│       │   ├── router.ts     Runs a task: cache, breaker, limits, money, retries, fallback, log
│       │   ├── limiter.ts    One token bucket for each account limit
│       │   ├── breaker.ts    Rests a product that keeps failing
│       │   ├── ledger.ts     Counts credits and holds the caps
│       │   ├── cache.ts      Finds repeated questions by hash
│       │   ├── pricing.ts    What each call costs
│       │   ├── languages.ts  One place for language codes
│       │   ├── errors.ts     Every failure, and which are worth a retry
│       │   ├── http.ts       Sends one request
│       │   └── fake.ts       Stands in for Sarvam in tests and sample mode
│       └── test/
├── src/
│   ├── app/                  Pages, and the API routes under app/api
│   ├── components/           The panels beside the body
│   ├── scene/                The particle body
│   └── server/               Safety check, coaches, router setup. Never sent to the browser
├── public/                   The body's points, and its licence
├── scripts/                  Makes the body's points; scans for keys
└── docs/
```

## The router's rules

**Tasks, not models.** Moving a task to another model is a one-line change in `routes.ts`.

**Limits.** Sarvam's limits belong to the account, so all visitors share them. A token bucket can let through what it holds *plus* what it refills. If only the refill were set to 80%, a full bucket could go past the limit in its first minute. So the two together are kept at 80%, and a test checks the worst minute for every product.

**Retries.** 429, 5xx, timeouts and network failures are tried again after a random, growing pause, or after `Retry-After` if Sarvam sends one. 400, 401, 402 and 403 are never sent again. Neither is anything that would do harm twice: a phone call that times out may already be ringing.

**Fallbacks.** Only to a model that can do the same job, and every fallback is marked in the trace.

**Circuit breaker.** Five failures in a row rest a product for 30 seconds. Then one call goes through to see if it is back. Being told to slow down does not count as a failure.

**Money.** The estimated cost is set aside *before* a call and corrected after it, so calls at the same moment cannot pass a cap together. Live calls stop at 800 of 1,000 credits. There are also caps for each day and each visitor. After a timeout the money stays set aside, because the call may have been billed.

**Out of credits.** A 402 switches the router to sample mode, and every answer after that is marked as a sample.

**Logs.** The log type has no field for text or audio, so a person's words cannot be logged by mistake. Sarvam's error messages are dropped too, since they can quote the request.

## Safety

The check runs before any coach. First a list of plain words in English and Hindi, which needs no network. Then Prism, with three questions. If Prism cannot answer, no coach speaks.

In sample mode there is no real check, so only four fixed sentences get an answer. Anything else is told that nobody has read it, and is shown the helpline.

## Known gaps

- Limits, breaker and cache live in memory, and the ledger in a local file. That is right for one server and wrong for several. **Until they move to a shared database, the hosted site runs in sample mode only**, whatever its settings say.
- Nothing has been run against the real Sarvam API yet. Request shapes come from Sarvam's OpenAPI file of 25 December 2026.
- One credit is counted as one rupee. That still has to be measured.
- Managed Agents has no published price, so 5 credits are counted for each review.
- Speech goes up in one piece, after you stop talking. Live audio is *next*.
