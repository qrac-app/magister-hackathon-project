# **magister** — Product Requirements Document (Two‑App Split) — v1.0

**One‑liner:** A web AI that answers board‑game rules with page‑level citations, fast enough to use mid‑game. Split into **Web** (client-facing) and **Admin** (operations) apps.

**Stack:** TanStack Start • Cloudflare Workers • Convex (DB, vector search, file storage, streaming) • Firecrawl (crawl/extract) • Reducto.ai (parse/chunk/citations) • OpenAI (Responses API via Cloudflare AI Gateway) • Workers AI (embeddings + reranker) • Stripe (billing)

---

## 0) Decisions (locked for MVP)

- **English‑only corpus**. If an official rulebook/FAQ/errata is not in English, **skip** ingest and record why.
- **Title‑only submissions**. Users never upload files; paid users submit a **game title** and we discover & ingest official sources.
- **Unlimited submissions** for paid users; we track **per‑game submission counts** to derive a **score** for ingest prioritization.
- **Multi‑language UX, single‑language corpus**: translate user question → **English**, run retrieval/generation in English, translate the final answer back to the user’s language (**citations remain English**). Support EN/ES/DE/FR/IT.
- **Streaming** via Convex: stream tokens to users; **batch** writes to DB.
- **Storage**: store fetched PDFs (when permitted) in **Convex File Storage**; store parsed chunks and run **Convex vector search** for retrieval.
- Two deployments: **web.magister.app** (Web) and **admin.magister.app** (Admin). Shared **Convex** project and environment.

---

## 1) Goals & Non‑Goals

### Goals

1. **Fast, trustable answers** with brief rulings and exact page/section citations.
2. **Paywall**: Free access to a Top‑10 seed set; Pro unlocks full library + title submissions.
3. **Operational visibility** in Admin: login (no signups), game **queue with scores**, and **per‑game progress** through the ingestion pipeline.
4. **Low‑overhead Web app**: minimal JS, fast SSR+streaming UX.

### Non‑Goals (MVP)

- House rules, strategy coaching, community forum ingestion.
- Mobile apps; community accounts; social features.

---

## 2) Success Metrics

**Web**

- A1: ≥ **4.5/5** answer helpfulness.
- A2: **≥ 70%** answers include page/section citations.
- A3: P95 latency **≤ 6s** cold; TTFB **≤ 2s** cached.
- M1: Free→Pro conversion **≥ 3%** in first 30 days.

**Admin**

- Q1: New submission appears in **Queue** within **≤ 10s**.
- Q2: **Progress** view accurately shows current pipeline stage and % complete for every game.
- S1: 100% of admin logins come from allow‑listed accounts; **signups disabled**.

---

## 3) Two‑App Scope

### 3.1 Web (keep it light)

**Purpose:** End‑user chat, paywall, and title submission.

**Pages**

- **Chat** (home): input, streaming answers, citations, thumbs.
- **Disambiguation** (inline chips in chat when multiple games/editions match).
- **Upgrade**: Stripe Checkout & plan status.
- **Submit a Game**: title‑only form.
- **Account (minimal)**: email, plan, usage bar.

**Constraints**

- SSR + streaming; hydrate only interactive parts.
- Target **≤ 75 KB gz** initial JS bundle.
- No client‑side indexing, no charts, no admin views.
- Cache identical `(gameId, normalized EN query, docSetVersion)` at edge.

### 3.2 Admin

**Purpose:** Operations dashboard; **no public access**.

**MVP features (explicit)**

1. **Admin login** — signups disabled; accounts seeded by ops.
2. **Queue view** — list of games with **scores**.
3. **Progress view** — per‑game pipeline state and step‑by‑step progress.

**Post‑MVP**

- Retry/bump priority; attach manual source URL.
- Error drill‑down; webhook history; audit logs.
- Free‑seed toggle; edition/alias management.

---

## 4) Architecture

```
[Web (TanStack Start on Cloudflare Workers)]
   ↕ server functions (SSR + streaming)
[Convex] — DB, vector search, file storage, actions/cron/webhooks
   ↕ actions (ingestion pipeline)
[Firecrawl + Reducto] — discover, parse, chunk, bbox citations
   ↕
[Workers AI] — embeddings (BGE‑base‑en‑v1.5), reranker
   ↕
[OpenAI via AI Gateway] — Responses API (generation)       [Stripe] — billing

[Admin (TanStack Start on Cloudflare Workers)]
   ↕ server functions
[Convex] — admin queries/mutations (read‑only MVP)
```

**Separation**

- Two Worker deployments; **shared Convex project**.
- Admin routes protected at edge and server; **no signup route** exposed.

---

## 5) Data Model (Convex)

**users**

```ts
{ _id, email, plan:'free'|'pro', stripeCustomerId?, createdAt }
```

**sessions**

```ts
{ _id, userId, gameId?, createdAt }
```

**messages**

```ts
{ _id, sessionId, role:'user'|'assistant', text, tokensIn?, tokensOut?, latencyMs?, createdAt, feedback? }
```

**games**

```ts
{ _id, bggId, name, altNames: string[],
  publisher?, year?, isFreeSeed: boolean,
  submissionCount: number, popularityScore: number,
  pipeline: {
    state: 'idle'|'queued'|'resolving'|'discovering'|'fetching'|'parsing'|'embedding'|'validating'|'done'|'error'|'skipped_non_english',
    progressPct: number, lastUpdated: number, errorMessage?: string
  }
}
```

**submissionRequests**

```ts
{ _id, userId, title, status:'queued'|'resolving'|'ingesting'|'done'|'not_found'|'skipped_non_english'|'error',
  resolvedGameId?, candidates?, detectedLang?, errorMessage?, createdAt, resolvedAt? }
```

**documents**

```ts
{ _id, gameId, type:'rulebook'|'faq'|'errata',
  edition?: { name: string, year?: number, printing?: string },
  sourceUrl, storageId?, pages, hash,
  status:'ready'|'skipped_non_english'|'error', detectedLang?: string }
```

**chunks (vector‑indexed)**

```ts
{ _id, docId, gameId, text, pageStart, pageEnd, section?, embedding: number[] }
```

**ingestJobs**

```ts
{ _id, submissionRequestId?, gameId?, step:'resolveGame'|'discoverSources'|'fetchDocs'|'parse'|'embed'|'validate'|'publish',
  status:'queued'|'running'|'done'|'error', startedAt?, finishedAt?, attempt:number, errorMessage? }
```

**entitlements**

```ts
{ _id, userId, product:'full-library'|'submit-game', status:'active'|'canceled', renewedAt?, expiresAt? }
```

**bggRanksSnapshot**

```ts
{ _id, pulledAt, topIds: number[] }
```

**adminUsers**

```ts
{ _id, email, name?, role:'admin'|'op', createdAt, lastLoginAt?, disabled:boolean }
```

**adminSessions**

```ts
{ _id, adminUserId, createdAt, expiresAt, ipHash? }
```

**Indices**

- Vector index on `chunks.embedding` scoped by `gameId` (and `edition` where applicable).
- Secondary indices on `games.popularityScore`, `submissionRequests.status`, `ingestJobs.status`.

---

## 6) Scoring & Queueing

**Score formula (tunable):**

```
score = w1 * submissionCount
      + w2 * recentQueryCount(7d)
      + w3 * freeSeedBoost
      - w4 * ingestPenalty  // large/scan PDFs, robots, OCR risk
```

- Persist `submissionCount`, update `popularityScore` on change or via cron.
- `ingestPenalty` derived during discovery (file size, OCR probability).

**Admin Queue columns**

- Game, Year, Publisher, **Score**, Submissions, Recent Queries, State, Progress %, Last Updated.

---

## 7) Flows

### 7.1 Web — Ask

1. Detect user language → translate to EN if not EN.
2. Retrieve: Convex vector search (BGE‑base‑en) + rerank (Workers AI).
3. Generate: OpenAI via Gateway; **stream** tokens; batch DB writes.
4. If needed, translate EN answer → user language (keep citations in EN).
5. Cache by `(gameId, normalized EN query, docSetVersion)`.

### 7.2 Web — Submit a Game (title‑only)

1. Pro user enters title → create `submissionRequest` (queued).
2. Resolver worker: BGG `search` → `thing` → upsert/link `game`.
3. Discovery: Firecrawl on publisher domain (prefer official sources).
4. Fetch+Parse: Reducto; detect language → **skip non‑EN** with status.
5. Chunk & embed → write `chunks`; mark document `ready`; set `pipeline='done'` `progressPct=100`.
6. Notify user; game becomes queryable.

### 7.3 Admin — Login (signups disabled)

- Allow‑listed emails only; optional OIDC/Google SSO.
- On success: set secure, HttpOnly session cookie; 12h expiry.

### 7.4 Admin — Queue View

- Read from `games` sorted by `popularityScore desc, lastUpdated desc`.
- Live updates via Convex reactive queries.

### 7.5 Admin — Progress View

- Show pipeline timeline (steps, durations), current state/progress.
- Show discovered docs, detectedLang, sizes, parse stats.
- If error: show `errorMessage`. _(Retry/bump in post‑MVP.)_

---

## 8) Web App “Lightness”

- One primary route for chat; avoid large client libraries.
- Lazy‑load Stripe/translation only when needed.
- CSS via minimal system; no component framework bloat.
- Accessibility (WCAG AA); keyboard‑first.
- Keep history to last **20** messages per session.

---

## 9) Pricing & Policy

- **Free**: Top‑10 seed games fully queryable; 5/day teaser queries for others.
- **Pro**: Full library + **unlimited title submissions**; popularity‑weighted ingest priority.

**Content policy**: ingest only **official** rulebooks/FAQs/errata; respect robots/licensing.  
**Privacy**: no data used for model training; minimal PII; signed URLs for file access.

---

## 10) APIs (by app)

### Web — server functions

- `POST /api/ask` → `{ text, gameId?, edition? }` → **streamed** `{ answer, citations[], latencyMs }`
- `GET  /api/searchGames?q` → `{ matches[] }`
- `POST /api/submitGameTitle` → `{ title }` → `{ submissionRequestId }`
- `GET  /api/submissionStatus?id` → `{ status, resolvedGameId?, state, progressPct }`
- `POST /api/upgrade` → `{ plan }` → `{ checkoutUrl }`

### Admin — server functions

- `POST /admin/api/login` → `{ email, password|idToken }` → session cookie
- `GET  /admin/api/queue` → `[ { game, score, submissions, recentQueries, state, progressPct, lastUpdated }, ... ]`
- `GET  /admin/api/game/:id` → `{ pipeline, jobs[], docs[], errors? }`
- _(Post‑MVP)_: `POST /admin/api/jobs/:id/retry`, `POST /admin/api/games/:id/bump`

---

## 11) Acceptance Criteria (MVP)

**Admin**

- [ ] Signups disabled; only seeded accounts can log in.
- [ ] **Queue** shows Game, Score, Submissions, Recent Queries, State, Progress %, Last Updated.
- [ ] **Progress** shows current stage, timeline, docs, detectedLang, error (if any).
- [ ] Data refreshes near‑real‑time without page reload.

**Web**

- [ ] Chat streams tokens; ≥ **70%** answers cite page/section.
- [ ] Title submission creates a queued item that appears in Admin within **≤ 10s**.
- [ ] First‑load JS **≤ 75 KB gz** (target).
- [ ] Stripe upgrade → entitlements flip in DB immediately.

---

## 12) Implementation Plan (3 sprints)

**Sprint 0 — Split & Auth**

- Two Workers deploys (web/admin); shared Convex env.
- Admin auth (allow‑list, no signup); sessions; edge protection.
- Stripe sandbox + webhook to entitlements.

**Sprint 1 — RAG & Chat (Web) + Queue (Admin)**

- Embeddings (Workers AI) + Convex vector search.
- Convex streaming action for ask.
- Admin Queue page (list + score + state + progress%).

**Sprint 2 — Ingestion & Progress**

- Firecrawl + Reducto ingest pipeline (discover/parse/chunk/embed).
- Progress page with pipeline timeline and doc stats.
- Seed Top‑10; popularity score scheduler; polish & a11y.

---

## 13) UI Sketches (ASCII)

**Admin / Queue**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Search [__________]   State: [Any ▼]   Sort: [Score ▼]                     │
├─────────────────────────────────────────────────────────────────────────────┤
│ Game                         Score  Subs  Q(7d)  State       Progress  ⏱   │
│ Brass: Birmingham (2018)     98     124   542    embedding   72%       1m  │
│ Ark Nova (2021)              91     96    401    parsing     38%       3m  │
│ ...                                                                      ...│
└─────────────────────────────────────────────────────────────────────────────┘
```

**Admin / Progress**

```
Game: Ark Nova (2021)
State: parsing (38%) — Last updated: 12:32
Timeline:
  ✓ resolveGame (1.3s)
  ✓ discoverSources (4.1s) — 2 docs found
  ✓ fetchDocs (2.2s)
  → parse (running) — p3 of 18
  • embed (queued)
Docs: rulebook_en.pdf (19 MB, EN), faq_en.pdf (2 MB, EN)
DetectedLang: en
Last error: —
```

**Web / Chat**

```
[Game chip: Wingspan ▼]  [Ask your rules question…]
──────────────────────────────────────────────────────────────────────────────
Ruling: Yes. You may tuck from hand only when a card or power explicitly says so.
Where it’s from: “Wingspan Rulebook”, p.14 (Tuck Cards); “Appendix”, p.3.
[👍 Helpful] [👎]                [See sources ▸]
```

---

## 14) Risks & Mitigations

- **Licensing/robots**: Only official sources; honor robots; store excerpts + links.
- **Edition conflicts**: Detect; prompt for edition; show banner when mixed.
- **Latency spikes**: Cache popular Q&A; warm hot games; enable reranker selectively.
- **Title ambiguity**: Disambiguate with candidates; require user pick on Web.

---

## 15) Glossary

- **Ruling** — First‑line concise answer.
- **Citation** — Doc name + page/section.
- **Edition** — Printing/version of a rulebook.
- **Score** — Priority metric for ingestion (popularity/penalties blended).

---

### Appendix — Types

```ts
// Convex collection: "gameTitles"
type GameTitle = {
  _id: Id<"gameTitles">;

  // Official / canonical title
  name: string; // e.g. "Terraforming Mars"

  // For URLs / internal use
  slug: string; // e.g. "terraforming-mars"

  // Used for UI background in the web app
  imageUrl?: string; // e.g. cover art URL

  // Default ruleset when user just says this game name
  primaryEditionId?: Id<"gameEditions">;

  // Is this title currently playable in magister?
  isActive: boolean;

  createdAt: number;
  updatedAt: number;
};

// Each ruleset (base or expansion) is a gameEdition. You can start with one per title (latest base edition) and grow from there.

// Convex collection: "gameEditions"
type EditionKind = "base" | "expansion" | "standalone-expansion";

type GameEdition = {
  _id: Id<"gameEditions">;
  gameTitleId: Id<"gameTitles">; // parent title

  // Short, human-readable label
  name: string; // e.g. "Base Game (Revised)", "Prelude"

  kind: EditionKind; // 'base' | 'expansion' | 'standalone-expansion'

  yearPublished?: number;

  // Is this the "current" supported edition for its kind?
  isCurrent: boolean; // true for latest base; true for latest version of an expansion

  // For expansions: which base edition this assumes (optional for MVP)
  requiresEditionId?: Id<"gameEditions">;

  // BGG "thing" id (for this edition/expansion if you have it)
  bggId: number;

  createdAt: number;
  updatedAt: number;
};

// Convex collection: "documents"
type DocumentType = "rulebook" | "faq" | "errata" | "forum";

type Document = {
  _id: Id<"documents">;
  gameEditionId: Id<"gameEditions">;

  type: DocumentType; // 'rulebook' | 'faq' | 'errata' | 'forum'

  // Where we got it
  sourceUrl: string;

  // If we fetched and stored the raw file
  storageFileId?: Id<"_storage">; // Convex File Storage id

  // Optional: nice-to-have metadata
  title?: string; // e.g. "Rulebook (2020 Revised)"
  pages?: number;
  language: "en"; // enforced by your ingest (skip non-English)

  // Distinguish official vs community (forum)
  isOfficial: boolean; // true for rulebook/official FAQ/errata, false for forum

  createdAt: number;
  updatedAt: number;
};

// Convex collection: "chunks"
type SourceType = "rules" | "faq" | "errata" | "forum";

type Chunk = {
  _id: Id<"chunks">;

  gameEditionId: Id<"gameEditions">;
  documentId: Id<"documents">;

  sourceType: SourceType; // 'rules' | 'faq' | 'errata' | 'forum'
  isOfficial: boolean; // mirrors document.isOfficial

  text: string; // text for embedding + model context

  // For rulebooks / PDFs
  pageStart?: number;
  pageEnd?: number;
  sectionPath?: string; // e.g. "Setup > Turn Order > Scoring"

  // For forum chunks (optional)
  forumPostId?: string; // e.g. BGG post id
  forumPostAuthor?: string;
  forumPostTimestamp?: number;

  // Embedding vector (Workers AI)
  embedding: number[];

  createdAt: number;
};
```
