# StarCast Online — Project Context for AI Agents

> Auto-loaded by Antigravity for every chat in this repo. Read this first instead of
> re-researching the codebase. **Keep it up to date**: if you add a table, service,
> env var, or change a convention, update the relevant section here in the same change.

## 1. What this is

StarCast Media's site at **https://starcast.online**: a media/broadcast brand (YouTube shows,
articles), a member community (posts, friends, DMs), a recording-studio portal for bands
(bookings, public band pages, music catalog, ticketed events), a staff/production calendar,
sponsorships, and merch.

- The whole app lives in **`starcast-employee-login-2/`** (Next.js App Router).
- Native Google Cloud & Firebase architecture deployed on **Firebase App Hosting**.

## 2. Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript (`ignoreBuildErrors: true` in `next.config.mjs`) |
| UI | Tailwind CSS v4 (theme in `app/globals.css`), shadcn/ui (`components/ui`), lucide-react, sonner |
| DB | **Postgres** via `pg` Pool + **Drizzle ORM** (`lib/db`) |
| Auth | **Better Auth** (Google OAuth + Firebase Phone Auth with Better Auth session linking) |
| Payments | Stripe (Checkout, Connect for bands & staff payouts) |
| Email | Resend (`lib/email.ts`, from `noreply@starcast.online`) |
| SMS / Phone | **Firebase Phone Auth** (Google enterprise carrier routes + reCAPTCHA) + Twilio fallback (`lib/sms.ts`) |
| Secondary store | Firebase Firestore (project `starcastonline-live`) — **support inbox only** |
| File Storage | Firebase Cloud Storage & Postgres `uploaded_blobs` (`/api/upload` -> `/api/blobs/...`) |
| Merch / Shop | Shopify Storefront API (`lib/shopify.ts`, GraphQL Cart & Checkout, `app/actions/shopify-cart.ts`, `/merch/[handle]`) |
| Video | YouTube public RSS feeds/scraping (`lib/youtube.ts`, no API key needed) |

Styling rules: see `.agents/rules/styling.md` and the `starcast-brand-design` / `tailwind-v4-shadcn` skills.

## 3. Hosting & deployment

- **Primary: Firebase App Hosting** — backend `starcast-backend`, project `starcastonline-live`,
  config in `starcast-employee-login-2/apphosting.yaml` (env vars + Secret Manager refs).
  Root `firebase.json` points `rootDir` at `starcast-employee-login-2`.
- **Deploy to Live Production**: `npx firebase deploy --only apphosting --project starcastonline-live` from the root repo.
- `.github/workflows/build-android-bundle.yml` builds the Android wrapper app.
- Dev: `cd starcast-employee-login-2 && npm run dev`. Shell is **Windows PowerShell**.

## 4. Directory map (inside `starcast-employee-login-2/`)

```
app/
  actions/        Server actions ("use server") — THE main backend layer. One file per domain.
  api/            Route handlers (webhooks, uploads, cron, OG images, RSS, auth)
  <route>/        Pages. Public: /, /articles, /shows, /watch, /music, /bands/[slug], /merch,
                  /sponsors, /community, /u/[username], /tickets/[token], /legal, /terms,
                  /privacy, /return-policy, /information, /delete-account
                  Authed: /dashboard, /portal (band studio portal), /onboarding, /profile
                  Staff: /staff, /production, /production/accounting   Admin: /admin, /admin/support
components/       Feature folders: bands, community, dashboard, music, onboarding, portal,
                  profile, studio, spaceflight; ui/ = shadcn primitives
lib/
  db/schema.ts    Drizzle schema (source of truth for Postgres tables)
  db/index.ts     `db` (drizzle) + `pool` (pg) — resolves DB URL from env
  auth.ts         Better Auth server config;  auth-client.ts = client
  permissions.ts  Role/permission helpers (use these for authz!)
  require-admin-route.ts  Admin guard for API route handlers
  email.ts / sms.ts / stripe.ts / printify.ts / youtube.ts / products.ts (sponsor packages)
  audio-fingerprint.ts    Acoustic fingerprinting, SHA-256 master hash & copyright compliance engine
  firebase/       admin.ts (Admin SDK init), client.ts (Client SDK init), use-phone-auth.ts (reCAPTCHA + phone verification hook), firestore-service.ts
scripts/          migrate-*.js (migration scripts via pg Pool + Drizzle)
```

## 5. Auth & identity (important!)

- Better Auth tables: `user`, `session`, `account`, `verification` (camelCase columns, text ids).
- **Email/password is disabled** — Google OAuth is the primary social sign-in.
- **Firebase Phone Auth** (`lib/firebase/use-phone-auth.ts`, `app/actions/firebase-phone-auth.ts`) handles SMS verification & mobile phone sign-in across `/login`, `/signup`, `/onboarding`, and `/dashboard` profile settings, generating/linking Better Auth sessions and verifying phone records in Postgres.
- On user creation, a `databaseHooks.user.create.after` hook inserts a **`profiles`** row with an auto-generated unique `username`.
- **Two different ids exist:**
  - `user.id` (text) = Better Auth id. Most app tables store this in `userId` / `user_id` / `owner_user_id` etc.
  - `profiles.id` (uuid). Used by `notifications.recipient_profile_id/actor_profile_id` and `articles.author_id` / `community_posts.author_id`.
- Get the session server-side: `auth.api.getSession({ headers: await headers() })`.
- `middleware.ts` only checks the session cookie for `/dashboard`, `/admin`, `/production`, `/staff`. **Role checks happen in server code**, not middleware.

### Roles & permissions (`lib/permissions.ts`)
- Stored on `profiles`: `role` (`user`|`staff`|`production`|`admin`), plus legacy booleans `isAdmin`, `isEmployee`, and granular `canWriteArticles`, `canManageCalendar`.
- `getViewerPermissions()` reconciles them: admin = `isAdmin || role==='admin'`; staff = admin || `isEmployee` || `role==='staff'` || `role==='production'` || `canManageCalendar`. Admin implies all permissions, and production users have full access to `/production` and the Staff Mailbox (compose & send).
- Guards: `requireViewer`, `requireStaff`, `requireAdmin`, `requireArticleWriter`, `requireCalendarManager`, `requireSocialPrivileges` (blocks `socialBanned` users from posting/commenting/liking/DMs/friend requests; admins can't be banned).
- API routes: `requireAdminRoute()` returns `{ok, status}`.

## 6. Database schema (Postgres / Drizzle)

Source of truth: `lib/db/schema.ts`. **Column naming is mixed** — some columns are quoted camelCase
(`"userId"`), most are snake_case. Always check the schema before writing raw SQL.
Status/enum-like fields are plain `text` (values listed in comments). Few real FKs exist.

| Domain | Tables | Notes |
|---|---|---|
| Auth | `user`, `session`, `account`, `verification` | Better Auth managed |
| Members | `profiles`, `phone_verifications` | profile = app user record, roles, onboarding, social ban, `staff_email` (e.g. `dave.staff@starcast.online`), Stripe payout account, user-level Ticket Seller Central approval (`ticketing_status`, `seller_organizer_name`), leveling & equipped cosmetics (`equipped_frame`, `equipped_banner`, `bonus_xp`) |
| Articles | `articles`, `article_likes`, `saved_articles` | `approved` gate; admin approves; 1 like and 1 bookmark per user enforced by unique indexes (`idx_article_likes_unique`, `idx_saved_articles_unique`) |
| Community | `community_categories`, `community_posts` (`poll_data`), `community_poll_votes`, `post_stars` (`reaction_type`), `post_comments` (threaded via `parent_comment_id`), `comment_stars` (`reaction_type`) | Social stream with persistent `CommunityLeftNav` action rail and expansive feed (`SocialComposer` with StarVote polls & `TheDeck` 1-post/24h wall, Discussions, Bands, Friends, DMs, rich inline media embeds for YouTube/Spotify/SoundCloud/StarCast, and 6-reaction cosmic emojis). 1 reaction/like per user on posts & comments strictly enforced at DB & action levels (`idx_post_stars_unique`, `idx_comment_stars_unique`); selecting another reaction replaces previous choice. Categories tagged per show (`show_id`, `topic` general/community). |
| Social | `friendships` (status pending/accepted), `messages` (DMs), `notifications` | notifications keyed by **profile ids** (includes site-wide `new_ticket` & `new_article` mass notifications + Resend email broadcasts) |
| Bands / artists | `bands`, `band_links`, `band_posts`, `band_post_comments`, `band_follows` | `bands.slug` → `/bands/[slug]`; `type` band/artist; owner = `owner_user_id` |
| Studio | `bookings`, `payments` | booking status requested→confirmed→checked_in→completed/cancelled; rate snapshot on booking |
| Music | `band_tracks`, `track_comments`, `track_likes`, `album_likes` | `band_tracks.slug` → `/music/[slug]`; `bands.music_catalog_enabled` toggle; legal agreement `/music/agreement` (100% artist master ownership retention, ad-free non-exclusive streaming, anti-theft/sampling protections, timestamped Proof of Ownership certificates printable in portal); StarCast Audio Shield (acoustic fingerprinting via `lib/audio-fingerprint.ts`, SHA-256 master hashing, AcoustID/MusicBrainz commercial copyright verification, catalog collision resolution); song and album stars (starring an album automatically stars all songs in the album; uses StarCast golden ⭐ symbols across all likes/stars); owner/admin editing for songs, albums, and acts |
| Ticketing | `band_events`, `band_ticket_orders`, `band_ticket_instances`, `band_event_scanners` | user-level (`profiles.ticketing_status`) or band (`bands.ticketing_status`) sellers apply in `/tickets/seller-central`, mandatory Stripe Connect Express linking (`seller-stripe-connect.ts`), neutral/standalone or band-linked events, mandatory admin event approval (`pending_approval` → `active`), online escrow held until 24h after event; QR via `qr_token` → `/tickets/[token]`; public event page `/events/[id]`, door scanner `/portal/events/[id]` with **Door Cash** (`cash-door`) & **In-Person Credit Card** (`card-door` / `card-door:<cs_id>`, $0 StarCast fee, instant seller payout, strictly excluded from online ticket sales), assigned door-only scanners via `band_event_scanners` |
| Staff ops | `productions`, `production_crew`, `production_requests`, `timesheets`, `payouts` | crew reminders via cron + SMS; staff mailbox in `/production` with Teams-style rich text Word editor (`TeamsRichEditor`), compose/send/reply/sent view, and AI "Make me sound smart" rewording; production accounting ledger at `/production/accounting` with Stripe Connect bank linking and 1-click tax CSV export |
| Business | `sponsors`, `inbox_messages` | sponsor checkout via Stripe; `inbox_messages` = official staff mailbox messages (`staff_profile_id`, `to_email`) |
| Files | `uploaded_blobs` | base64 file storage (see §7) |
| (unused?) | `inbound_emails` | Postgres copy exists, but the support inbox actually uses **Firestore** |

### Making schema changes
1. Edit `lib/db/schema.ts`.
2. Apply to Postgres with an idempotent script in `scripts/migrate-<feature>.js` (pattern: `pg` Pool +
   `dotenv` loading `.env.local`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`),
   run with `node scripts/migrate-<feature>.js` from `starcast-employee-login-2/`.
3. Update the table above.

## 7. Services & data flows

- **File uploads**: client POSTs `FormData{file, folder}` to `/api/upload` → stored in
  Postgres `uploaded_blobs` & Firebase Cloud Storage → returns URL `/api/blobs/<folder>/<ts>-<name>`,
  served by `app/api/blobs/[...key]`. Limits: images 10MB, audio 50MB. Used for logos, banners, avatars, audio, cover art.
- **Stripe**: there are **no Stripe webhooks**. Fulfillment happens on the success page by verifying
  the Checkout session server-side: `/sponsors/success` → `verifySponsorPayment`, `/tickets/success` → `verifyAndFulfillTicketOrder`.
  Connect: `stripe-connect.ts` (staff payouts), `band-stripe-connect.ts` (band ticket payouts).
- **Email (Resend)**: outbound via `lib/email.ts`; inbound webhooks at `/api/webhooks/inbound-email`
  (→ Firestore `inbound_emails`, shown in `/admin/support`) and `/api/email/inbound` (→ Postgres `inbox_messages`).
- **SMS (Twilio)**: `sendSms`, `isSmsConfigured`, Verify helpers; status callback `/api/webhooks/twilio-status`.
- **Cron**: `/api/cron/production-reminders` protected by `CRON_SECRET` bearer.
- **Firestore** (`lib/firebase`): Admin SDK uses ADC on App Hosting or `FIREBASE_SERVICE_ACCOUNT_KEY`.
  Collections: `inbound_emails` (used), `users`, `articles` (helpers exist but the app reads these from Postgres).
- **OG images**: `/api/og`, `/api/og-band/[slug]`, `/api/og-card/[slug]`. RSS: `/rss.xml`, `/shows.xml`, `/api/rss/*`.
- **Shopify Storefront**: Storefront GraphQL API (`lib/shopify.ts` on `starcastsupply.myshopify.com`, version `2024-10` with REST + static fallbacks) queries live products and handles exact variant option matching (sizes/colors). Server actions (`app/actions/shopify-cart.ts`) interact with Shopify's Cart API (`cartCreate`, `cartLinesAdd`, `cartLinesUpdate`, `cartLinesRemove`) for live encrypted checkout links and cart line-ID persistence, coupled with `CartProvider` (`components/merch/cart-context.tsx`), `CartDrawer`, and individual product pages (`/merch/[handle]`).
- **Ticketing & Escrow Internals**: `lib/seller-stripe-internal.ts` synchronizes seller Stripe Connect status across `profiles` and `bands`; `lib/escrow-sweep.ts` handles atomic, idempotent 24h post-event Stripe Connect escrow payouts.

## 8. Code conventions

- Backend logic goes in **server actions** under `app/actions/<domain>.ts`; pages/components call them directly. Use API routes only for webhooks, uploads, cron, and non-React consumers.
- Start every protected action with the right guard from `lib/permissions.ts`.
- Call `revalidatePath(...)` after mutations that affect rendered pages.
- Import `db` from `@/lib/db` and tables from `@/lib/db/schema`; query with Drizzle (`eq`, `and`, `sql`).
- Env-dependent clients use placeholder fallbacks so `next build` succeeds without secrets — keep that pattern.
- Use `cn()` from `@/lib/utils`; reuse `components/ui/*`.

## 9. Environment variables

DB: `DATABASE_URL` (must be `postgres://` wire URL).
Auth: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
URLs: `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_APP_URL`.
Stripe: `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
Resend: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`.
Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_VERIFY_SERVICE_SID`.
Other: `CRON_SECRET`, `SHOPIFY_STORE_DOMAIN` (`starcastsupply.myshopify.com`), `SHOPIFY_STOREFRONT_ACCESS_TOKEN` (+ optional `NEXT_PUBLIC_SHOPIFY_STORE_URL`), `GOOGLE_SITE_VERIFICATION` / `GOOGLE_SITE_VERIFICATION_FILE_CODE` (optional), `FIREBASE_SERVICE_ACCOUNT_KEY` (local only), `GEMINI_API_KEY` (optional, for AI email rewording in Staff Mailbox).
Local values live in `starcast-employee-login-2/.env.local` (never commit/print secrets). Template: `.env.example`.
Production values: `apphosting.yaml` (+ Google Secret Manager).

## 10. Gotchas

- TypeScript errors don't fail the build; still run `npx tsc --noEmit` to catch real bugs.
- `profiles.userId` ≠ `profiles.id`. Double-check which one a table expects.
- Admins bypass social bans and implicitly have every permission.
