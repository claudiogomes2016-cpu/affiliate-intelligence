# Delivery plan

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: architecture, auth, database + RLS, executive dashboard, financial limits, approval center | ✅ Delivered |
| 2 | ClickBank integration (Instant Notifications v8.0, API key check) | ✅ Delivered |
| 3 | Digistore24 integration | Next |
| 4 | Product Radar + CPA offer evaluation (score 0–100) | Planned |
| 5 | Keyword Intelligence + CPC Intelligence | Planned |
| 6 | Landing Page Builder (mobile-first, compliant) | Planned |
| 7 | Tracking Intelligence + sales tracking (postbacks, lifecycle) | Planned |
| 8 | Google Ads API integration | Planned |
| 9 | Audience Intelligence | Planned |
| 10 | AI Marketing Agent (daily/weekly routines, reports) | Planned |
| 11 | Operational autonomy within approved limits | Planned |
| 12 | Full testing, security review, launch | Planned |

## Phase 1: verification

- **Unit tests:** 15 passing (KPI formulas, bid ceiling incl. the $100 / 2% / $40 → $1.20 example, date ranges, FX parsing).
- **Database tests:** migrations applied on PostgreSQL 16, with assertions for bootstrap,
  tenant isolation (owner / viewer / other tenant / anon), ledger semantics
  (pending ≠ profit, refunds + chargebacks reversed, cancelled excluded), duplicate
  sale rejection, approval integrity, audit trail, and limit validation.
- **End-to-end (browser):** 20 checks on desktop and iPhone viewports, against a local
  Postgres executing real RLS. Covers login, dashboard figures, BRL view, breakdowns,
  approve flow, settings validation and persistence, tenant isolation, mobile menu, and
  no horizontal scroll.

## Phase 2: ClickBank

- **Webhook:** `POST /api/webhooks/clickbank/<token>`, one unguessable URL per workspace
  (Settings → ClickBank). The payload is AES-256-CBC encrypted with the workspace's secret
  key (key = first 32 hex chars of SHA-1(secret)). A notification that does not decrypt is
  rejected with 401.
- **Event mapping:** SALE/BILL → approved commission (ClickBank credits affiliates at sale
  time); RFND → refunded; CGBK/INSF → chargeback; TEST* → marks the connection verified,
  no money; CANCEL-REBILL and other types are logged only. Retries are de-duplicated by
  `receipt|type|time`. Products are auto-created from the line item.
- **Secrets:** stored in `integration_secrets`, readable only by the service role, and
  never written to the audit log. Admins set them through `set_integration_secret()`.
- **API key:** validated live against `GET /rest/1.3/orders2/count` (`Authorization: <key>`).
- **Tests:** INS decryption round trip, documented transaction types, idempotency,
  refunds and chargebacks, unknown token, wrong secret, and tenant/role isolation.
- **Limitation:** a refund of a *rebill* is matched to the original receipt. Order-level
  reconciliation through the Orders API comes once a real key confirms the response format.

## Traffic tracking v0 (start of Phases 6-7)

- **Public pre-sell page** `/p/<slug>`: renders a *published* `landing_pages` row (plain text only, mobile-first,
  affiliate disclosure on top). Every visitor gets the same page; robots are only labelled in our data, never cloaked.
  Google's AdsBot is served exactly like a person.
- **Offer button** `/out/<slug>?cid=...`: records the click, then redirects (302) to the product's affiliate link with
  `unique_aff_sub1=<click id>` (ClickBank's parameter for one-per-click values). The sale notification returns that id,
  which is how a sale is tied to its click.
- **Robot labelling** (`clicks.is_suspected_bot` + `bot_reason`): crawlers and automation by user agent, visits with no
  user agent, bursts of 8+ visits per minute from one network, and offer clicks that never had a visit. Labels feed
  `traffic_quality_summary()` (visits, bot share and offer-click rate by country and device).
- **Privacy:** no raw IP is stored, only a keyed hash (`TRAFFIC_HASH_SALT`, optional: falls back to the service key).
- **Tests:** unit tests for the classifier, link builder and hashing; DB tests for the summary, unique published slug
  and isolation; an end-to-end run against a local database with a browser-like client.
- **Not yet built:** the page editor (pages are created through the database for now), privacy / terms / contact pages
  (Google requires them before a page is used in ads), the Traffic Quality screen, and the comparison between Google Ads
  clicks and real visits (needs the Google Ads API, Phase 8).

## Google Ads daily results

- **Connection:** service account (Settings > Google Ads), see `docs/GOOGLE_ADS_SETUP.md`.
- **Sync:** `/api/cron/google-ads` (Vercel Cron, 09:47 UTC daily) reads the last 7 days of every active account under the
  manager account; **Settings > Google Ads > Sync now** reads 30 days on demand. Read-only: nothing in Google Ads is changed.
- **Storage:** one row per campaign x day x device in `daily_metrics` through `ingest_google_ads_metrics()` (idempotent: a
  re-read replaces the day, which Google revises). Cost is stored in USD plus the original amount, currency and the rate used.
- **Currency:** USD accounts as is; BRL accounts divided by the latest stored rate on or before each day (weekends use
  Friday). Other currencies are refused with a message instead of storing a wrong number.
- **Dashboard:** spend, clicks, CPC, CTR, ROAS and profit by campaign / device now fill in from real data.
- **Not yet:** by country, keyword, age and hour (the table supports them; the queries come next), creating campaigns
  (always through the Approval Center, created paused).

## Interface language

- Portuguese (Brazil) is the default; English stays available. The **PT / EN** switch in the top bar sets a `locale` cookie.
- Done: menu, top bar, module screens (`src/lib/i18n/messages.ts`, tested so every module has both languages).
- **Still English:** Executive Dashboard, Approval Center, Settings, sign-in pages, charts and the messages shown after saving
  a form. They are translated next, screen by screen, with the same dictionary.
- Browser auto-translation stays **blocked** (`translate="no"`) until the whole interface is in Portuguese: it made the
  app crash when a button changed its text. After that it is no longer needed.

## Known follow-ups

- `zod` 3.x advisory GHSA-mrhx-c7xc-m3w5 (memory exhaustion on oversized constrained
  collections). We validate only small form payloads; migrate to zod 4 in Phase 2.
- `postcss` advisories inside Next.js' build toolchain (build-time only, our own CSS).
  Track the next Next.js 15.x patch.
- UI language is English (international product). Portuguese UI can be added via
  `profiles.preferred_locale`.

## Business reminders

- **Supabase plan:** the project starts on the FREE plan in a separate account
  (the main account has reached its 2 free projects). Free projects pause after
  about 1 week of inactivity and have no daily backups. **Trigger:** when the first
  approved commissions are being paid in USD, upgrade to Pro (US$ 25/month) and move
  the project into the main organization (Supabase project transfer, or a new Pro
  project plus migrations and data copy).
- **Vercel plan:** Hobby (free) is for non-commercial use. Upgrade to Vercel Pro
  (US$ 20/month) together with Supabase Pro when revenue starts.
- **Google Ads:** link every ad account under one Manager (MCC) account, which is
  also required for the API developer token. Don't run the same offer/domain from
  several accounts in the same auctions, and never use one account to replace a
  suspended one: Google treats that as circumventing its systems and suspends
  linked accounts together.
