# Deployment readiness gate

**System:** Adaptive Learning Behaviour Analytics System (TP080141)
**Run:** 11 December 2026, against commit `HEAD` + uncommitted educator changes
**Scope:** Phase 0 of `docs/EVALUATION-PROPOSAL.md` — build, configuration, transport, data, access, operation.
**Verdict (run 1): NOT READY.** Three blockers. Fourteen items ship with a written note.

Every line below is evidence from this run, not inference. Where a probe was not run, it says so.

---

## Run 2 — after remediation (current verdict)

**READY with residual risks.** The three blockers are closed, and the security,
transport and copy items from §3 are fixed. What remains is documented
limitation, not a deploy stopper.

| Blocker | Fix | Verification |
|---|---|---|
| **B1** start script required `.env` | `npm start` → `node dist/src/index.js`; `start:local` keeps the `.env` behaviour for a laptop | `npm run start:local` boots on :4000, `/health` 200 |
| **B2** Node version undeclared | root and server `engines.node` → `>=20.6`; runbook pins `NODE_VERSION=22` | typecheck/build/tests all run on Node 26.13.1 |
| **B3** Vercel monorepo + SPA routing | root `vercel.json` rewrites to `/index.html`; `docs/DEPLOYMENT.md` sets root/install/build/output | production client build emits `client/dist`; the rewrite is a host setting, verified on first deploy |
| **conditional** production env | every variable documented for both hosts | `docs/DEPLOYMENT.md` §2–§3 |

Re-probed on a **production-mode** instance (`:4001`):

| Item | Run 1 | Run 2 |
|---|---|---|
| `X-Powered-By` | present | **absent** |
| Security headers | none | **CSP, HSTS, nosniff, frame-options, referrer-policy, CORP** |
| Rate limit | none | **`RateLimit-Policy: 120;w=60`**; a 12-request burst on `/dashboard/insight` returned `10 × 401, 2 × 429` |
| CSV filename | not exposed | **`Access-Control-Expose-Headers: Content-Disposition`** |
| Health | liveness only | **`{"ok":true,"db":"up"}`**; the 503 branch is code-reviewed, not exercised against a stopped DB |
| Access log / SIGTERM | none | production log line per request; graceful close added |
| `users.classCode` | unindexed | indexed |

### Remediation status of §3

| Item | Status |
|---|---|
| S1 headers / fingerprint | **fixed** — helmet + `x-powered-by` disabled |
| S2 rate limiting | **fixed** — 120/min general, 10/min insight, production only |
| S3 CSV filename | **fixed** — expose header |
| S4 health | **fixed** — DB readiness |
| S5 logging / shutdown | **fixed** — access log + SIGTERM close |
| S6 index | **fixed** — `classCode` indexed |
| S7 Clerk per-request fetch | **open (host config)** — add `email`/`name` to session claims |
| S8 dependency advisories | **accepted** — fixes are major upgrades; documented for the report |
| S9 backups | **documented** — `mongodump`/`mongorestore` in the runbook |
| S10 privacy copy | **fixed** — class-code and daily-goal sentences rewritten |
| S11 cold start | **documented** — warm the instance before a demo |
| S12 bundle | **improved** — split into `react` 23 kB, `clerk` 275 kB, `charts` 420 kB, app 297 kB; total gzip unchanged, caching improved |
| S13 deletion | **fixed** — PDPA procedure in `docs/DEPLOYMENT.md` §8 |

---

## 1. Run 1 verdict (historical)

| # | Blocker | Why it stops the deploy | Fix |
|---|---|---|---|
| **B1** | `npm start` requires a `.env` file that will not exist on the host | `server/package.json:12` runs `node --env-file=.env dist/src/index.js`. Node exits with `node: .env: not found` when the file is absent (tested). `.env` is gitignored and not tracked. | Change `start` to `node dist/src/index.js`; the host injects env. Or set the host's start command to bypass the script. |
| **B2** | Node version is undeclared for the start script | Root `engines` says `>=18`, but `--env-file` needs Node ≥ 20.6. A Node 18 host fails with `bad option: --env-file`. | Pin `"engines": { "node": ">=20.6" }` (or 22) in the root and server `package.json`. |
| **B3** | Vercel monorepo + SPA routing are unconfigured | The repo is an npm workspace; installing from `client/` alone does not link `@fyp/shared`. There is no `vercel.json`, so a direct load of `/educator` or `/profile` has no `index.html` fallback. | Deploy from the repo root: install `npm install`, build `npm run build --workspace client`, output `client/dist`, plus a rewrite to `/index.html`. |

Two of these are one-line changes. The third is project settings plus one file.

**Conditional blocker:** production environment values do not exist in the repository (correct) and are not yet set on the hosts. If `VITE_CLERK_PUBLISHABLE_KEY` is missing at build time, `client/src/main.tsx:16-18` throws at startup and the page is blank. If `VITE_API_BASE` is missing, every API call goes to the Vercel domain and returns 404. See §5 for the exact list.

---

## 2. What passed

| Check | Result | Evidence |
|---|---|---|
| TypeScript project build | **Pass** | `npm run typecheck` exit 0 |
| Full server suite | **Pass — 354 tests, 32 files** | `npm test --workspace server`, 5.68 s |
| Production server build | **Pass** | `npm run build --workspace server` exit 0 |
| Production client build | **Pass** | Vite 5.4.21, 787 modules, exit 0 |
| Health endpoint | **Pass** | `GET /api/v1/health` → 200 `{"ok":true}` |
| Auth gate | **Pass** | `/api/v1/me` without a token → 401 with the uniform envelope |
| CORS allowlist | **Pass** | Allowed origin echoed; `https://evil.example` gets no `Access-Control-Allow-*` |
| Secrets in git | **Pass** | `git rev-list --all -- server/.env` empty; `.env*` ignored |
| Seed idempotence | **Pass** | `server/src/db/seed.ts` upserts skills/questions; no `deleteMany`/`drop` |
| Error envelope | **Pass** | 401/404/500 all `{error:{code,message}}`; 500 hides internals |

The build is healthy. The deployment path around it is not.

---

## 3. Ship-with-note (fix before the URL is shared widely)

| # | Finding | Evidence | Risk | Recommendation |
|---|---|---|---|---|
| S1 | **`X-Powered-By: Express`** and no security headers | Response has only `X-Powered-By`, `Content-Type`, `ETag`, `Date`. No HSTS, `X-Content-Type-Options`, `X-Frame-Options`/CSP, `Referrer-Policy`. | Low–medium (fingerprinting, clickjacking) | `app.disable('x-powered-by')` + `helmet()` (two lines) |
| S2 | **No rate limiting anywhere** | `server/src/app.ts` mounts json, CORS, routes — no limiter; grep for `rateLimit` returns nothing | Medium: the insight endpoint can call OpenRouter, so a script can spend credits; login is Clerk-side, but API abuse is unmetered | `express-rate-limit` on `/api/v1` (e.g. 120/min per IP), stricter on `/dashboard/insight` |
| S3 | **CSV filename is lost cross-origin** | `export.routes.ts:12` sets `Content-Disposition`; CORS block (`app.ts:34-39`) never sets `Access-Control-Expose-Headers` | Low, visible: downloads land as `export.csv` | Add `Access-Control-Expose-Headers: Content-Disposition` |
| S4 | **Health check is liveness only** | `/api/v1/health` returns `{ok:true}` without touching Mongo | Medium: the host will keep a service alive while every request 500s | Add a `mongoose.connection.readyState` check, or a separate `/ready` |
| S5 | **No request logging, no graceful shutdown** | `index.ts` logs only the listen line and fatal errors; no SIGTERM handler | Medium: Render restarts drop in-flight requests; ops is blind | Add a request logger (pino/morgan) and a SIGTERM → `server.close()` |
| S6 | **`users.classCode` is unindexed** | `db/models/index.ts:19` has no index; `repositories/index.ts:36` filters `learnersInClass` on it | Low now (8 users), medium at class scale | `classCode: { index: true }` |
| S7 | **A Clerk Backend API call may run per request** | `middleware/auth.ts:123-145`: if session claims lack `email`/`name`, it calls `clerkClient.users.getUser` on every request | Medium latency (one network hop per API call) | Configure Clerk session claims to include email/name, or cache the profile |
| S8 | **5 production dependency advisories** | `npm audit --omit=dev`: mongoose/mongodb **critical** (2), zod **high**, react-router **high**, react-router-dom moderate | Low real exploitability here (no OIDC, no SSR, no user-controlled `to`, 100 kB body cap), but it is a viva question | Document as accepted risk; plan mongoose 9 / zod 4 / RR7 migration after the demo |
| S9 | **Atlas M0 has no automated backups** | Free tier; no dump script in the repo | High if seeding goes wrong | `mongodump` before first seed and before any content migration; store the archive off-machine |
| S10 | **Privacy copy describes features that no longer exist** | `LegalPage.tsx:216` "If you join a class with a code"; `:242` "correct your name and daily goal there" — the Profile field was removed | Medium: the privacy notice is the PDPA artefact; it must match the UI | Rewrite those two sentences; keep the manual deletion contact |
| S11 | **Cold start on a free instance** | Documented behaviour of the free tier; `index.ts` comment acknowledges sleep/restart | Medium in a demo: first request can take ~30–60 s | Keep the instance warm before a demo, or use a paid instance |
| S12 | **Single 1.0 MB client chunk** | `vite build`: 1,016.28 kB JS (280.39 kB gzip), one chunk | Low: slow first load on a phone | Route-level `React.lazy` after the demo |
| S13 | **No deletion runbook** | No `DELETE` route; legal page says "ask the project maintainer"; nothing documents how | Medium (PDPA): the promise is manual, so the procedure must exist on paper | Write the 6-line Mongo procedure (delete attempts, memories, coverage, exposures, sessions, user) |

None of S1–S13 blocks the first deploy. S9, S10 and S13 should be closed before real users, not before the URL exists.

---

## 4. What was not verified

| Item | Why | How to close |
|---|---|---|
| 503 when Mongo is down | The production probe ran with a healthy database; only the healthy branch was exercised | Stop Atlas, or point a staging instance at a dead host, and read `/health` |
| Real Clerk token path | Needs a signed-in session; tests inject a fake resolver | Post-deploy smoke test with a real Google account |
| Mongo Atlas connectivity from Render | Needs the deployed service | First boot log + `/health` with the DB check |
| Cold-start duration | Needs the deployed free instance | Time the first request after 15 min idle |
| Vercel deep-link fallback | Needs the project settings | Open `/educator` directly after the first deploy |

---

## 5. The deployment configuration

### 5.1 Vercel (client)

Because this is an npm workspace, **do not set Root Directory to `client`** — the install would not link `@fyp/shared`.

| Setting | Value |
|---|---|
| Root Directory | repository root |
| Install Command | `npm install` |
| Build Command | `npm run build --workspace client` |
| Output Directory | `client/dist` |
| Environment | `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_API_BASE` |

`VITE_API_BASE` must be the Render URL with **no trailing slash** (`https://<service>.onrender.com`); `client/src/api/client.ts:37` concatenates `${BASE}/api/v1/...`.

Do **not** set `VITE_SHOW_BASELINE` in production.

Add `vercel.json` at the repository root:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

Without it, direct loads of `/educator`, `/profile` and `/practice` have no file to serve.

### 5.2 Render (API)

| Setting | Value |
|---|---|
| Root Directory | repository root |
| Build Command | `npm install && npm run build --workspace server` |
| Start Command | `node server/dist/src/index.js` (bypasses the broken `npm start`) |
| Health Check Path | `/api/v1/health` |
| Environment | see below |

```
NODE_ENV=production
NODE_VERSION=22
MONGODB_URI=mongodb+srv://...
CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLIENT_ORIGIN=https://<vercel-domain>
# optional: OPENROUTER_API_KEY, OPENROUTER_MODEL, SESSION_SIZE
```

`CLIENT_ORIGIN` accepts a comma-separated list, so a preview URL can be added temporarily.

### 5.3 Atlas

- Create the M0 cluster and a database user.
- Network Access: allow the Render egress. Render's outbound IPs are dynamic on the free tier, so `0.0.0.0/0` is the practical choice; restrict it if a static egress is purchased.
- Take a `mongodump` after the first seed (S9).

### 5.4 First-run sequence

1. `npm install` at the root.
2. Seed content once against the production URI (idempotent, no users touched):
   `MONGODB_URI=<prod> node server/dist/src/db/seed.js` — run with a temporary env file, never committed.
3. Deploy the API, confirm `/api/v1/health`.
4. Deploy the client with both `VITE_*` values set.
5. Sign in once with the Google account that will be the educator.
6. Promote it against the production URI:
   `MONGODB_URI=<prod> node server/dist/src/db/make-educator.js <email> <CLASS>`
7. If a class view needs data for the demo, `seed-demo` against production **only** on a demo database — never on a database with real learners.

---

## 6. Post-deploy smoke test

| # | Check | Pass condition |
|---|---|---|
| 1 | `/api/v1/health` | 200 |
| 2 | New Google sign-in | lands signed in, `/me` provisions a learner |
| 3 | Start and finish a session | answers recorded, summary shown |
| 4 | Reload `/educator` directly | the page loads, not a 404 |
| 5 | Educator overview | 200, class totals, four cards |
| 6 | Learner drill-down | one learner opens, topics expand |
| 7 | CSV download | filename is `my-attempts-YYYY-MM-DD.csv` |
| 8 | Learner opens `/educator` | 403 from the API, not an empty page |
| 9 | Browser refresh on `/profile` | loads |
| 10 | Mobile 361 px | no horizontal scroll on Home and Educator |

---

## 7. Rollback

- **Vercel:** instant rollback to the previous deployment in the dashboard.
- **Render:** redeploy the previous commit; the service is stateless.
- **Data:** the only destructive step in the runbook is seeding demo learners. Do not run it against a database with real users. If it happens, delete users whose `clerkUserId` starts with `demo_` and their dependent records.

---

## 8. Sign-off

**Run 1: not ready. Run 2: ready with residual risks.** The blockers are closed
and the transport controls are verified on a production-mode instance. The
remaining open items are host configuration (Clerk claims, Vercel rewrite),
accepted dependency risk, and the free-tier cold start — all documented rather
than hidden. That is a defensible state for an FYP deployment, and a stronger
one than an unqualified "it works".
