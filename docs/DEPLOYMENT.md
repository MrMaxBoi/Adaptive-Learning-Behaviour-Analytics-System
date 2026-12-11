# Deployment runbook

Vercel (client) + Railway or Render (API) + MongoDB Atlas. The repository is an
npm workspace, which decides almost every setting below: **deploy both services
from the repository root**, never from `client/` or `server/` alone.

---

## 1. Atlas

1. Create an M0 cluster and a database user with read/write on the app database.
2. **Network Access:** allow the API host's egress. Railway and Render both use
   dynamic outbound addresses on their entry plans, so add `0.0.0.0/0` unless a
   static egress is purchased. Atlas also offers integrations with both, which
   is tighter.
3. Copy the `mongodb+srv://` URI. Keep it out of git.

M0 has **no automated backups**. Before the first seed, and before any content
migration, take a dump (see §7).

---

## 2. Railway (API)

`railway.toml` at the repository root already holds the build, start, health
check and watch patterns, so the dashboard only needs the variables and a
domain. `.nvmrc` pins Node 22.

1. **New Project → Deploy from GitHub repo**, branch `main`.
2. **Root Directory:** leave it empty (the repository root). Setting it to
   `server` will fail — `@fyp/shared` is an npm workspace link.
3. **Builder: Dockerfile.** Railway builds the repository's `Dockerfile`
   (`builder = "DOCKERFILE"` in `railway.toml`) and ignores any Build Command
   typed in the dashboard. The image installs the workspace, compiles `server`
   and `shared`, prunes dev dependencies, and runs as the unprivileged `node`
   user. It starts `node server/dist/src/index.js`; the health check is
   `/api/v1/health`.
   - A Dockerfile is deliberate. Railpack, Railway's default builder, mounts a
     cache at `/app/node_modules/.cache`, and `npm ci` deletes `node_modules`
     before installing — the delete hits the mount and fails with
     `EBUSY: resource busy or locked, rmdir '/app/node_modules/.cache'`. It
     also builds with `NODE_ENV=production`, which omits the `typescript`
     devDependency the build needs. The Dockerfile has neither problem.
   - Redeploys trigger when `server/`, `shared/`, `content/`, `package.json`,
     the lockfile, `Dockerfile` or `.dockerignore` change (editing the client
     does not restart the API).
4. **Variables → Raw editor:**
   ```
   NODE_ENV=production
   MONGODB_URI=mongodb+srv://...
   CLERK_PUBLISHABLE_KEY=pk_live_...
   CLERK_SECRET_KEY=sk_live_...
   CLIENT_ORIGIN=https://<vercel-domain>
   ```
   Do **not** set `PORT`: Railway injects it, and `config.ts` reads it.
   `NODE_ENV=production` is not optional — without it the security headers,
   gzip, access log and rate limits stay off.
5. **Settings → Networking → Generate Domain.** Copy
   `https://<service>.up.railway.app`; that is `VITE_API_BASE` on Vercel, with
   no trailing slash.
6. **Deploy.** The log should end with `Server listening on ...`. Then open
   `https://<service>.up.railway.app/api/v1/health` and expect
   `{"ok":true,"db":"up"}`. A 503 means Atlas is not reachable (allowlist, URI
   or paused cluster).
7. **Seed and promote** from your laptop, with Railway injecting the service
   variables:
   ```bash
   npm i -g @railway/cli
   railway login
   railway link                      # pick the project and the API service
   railway run node server/dist/src/db/seed.js
   railway run node server/dist/src/db/make-educator.js <email> <CLASS>
   ```
   `railway run` executes locally with the service's environment; no secret is
   written into the repo. Build once locally first (`npm run build --workspace
   server`), because the script path is the compiled `dist/`.

Railway does not sleep an idle service the way Render's free tier does, but
usage is metered, so watch the plan.

---

## 2b. Render (alternative API host)

| Setting | Value |
|---|---|
| Root Directory | repository root |
| Build Command | `npm install && npm run build --workspace server` |
| Start Command | `node server/dist/src/index.js` |
| Health Check Path | `/api/v1/health` |
| Auto-Deploy | on, from the deployment branch |

The start command bypasses `npm start` on purpose: that script used to pass
`--env-file=.env`, and a host injects environment variables instead of shipping
a file. It is now plain `node dist/src/index.js`; `npm run start:local` keeps
the `.env` behaviour for a laptop.

Environment:

```
NODE_ENV=production
NODE_VERSION=22
MONGODB_URI=mongodb+srv://...
CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
CLIENT_ORIGIN=https://<vercel-domain>
```

Optional, with defaults: `PORT`, `SESSION_SIZE`, `GRADING_FAST_MS`,
`GRADING_SLOW_MS`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`,
`INSIGHT_TIMEOUT_MS`.

`CLIENT_ORIGIN` accepts a comma-separated list, so a preview URL can be added
temporarily. It must be the **exact** origin, scheme included, no trailing
slash.

`NODE_ENV=production` enables three things that are deliberately off in tests:
security headers (`helmet`), gzip (`compression`), the request log, and the two
rate limits (120 requests/min per IP, 10/min on `/dashboard/insight`).

### Health semantics

`GET /api/v1/health` returns `200 {ok:true,db:"up"}` only when Mongo is
connected, and `503 {ok:false,db:"down"}` otherwise. That is a readiness check,
not just liveness: the host will restart the service if the database is gone.

---

## 3. Vercel (client)

| Setting | Value |
|---|---|
| Root Directory | repository root |
| Install Command | `npm install` |
| Build Command | `npm run build --workspace client` |
| Output Directory | `client/dist` |

Environment (set for **Production**, and for Preview if previews are used):

```
VITE_CLERK_PUBLISHABLE_KEY=pk_live_...
VITE_API_BASE=https://<service>.onrender.com
```

- No trailing slash on `VITE_API_BASE`; the client concatenates
  `${BASE}/api/v1/...`.
- Do **not** set `VITE_SHOW_BASELINE` in production.
- `VITE_*` values are baked at build time; changing one needs a redeploy.
- If `VITE_CLERK_PUBLISHABLE_KEY` is missing, `client/src/main.tsx` throws at
  startup and the page is blank.

`vercel.json` at the repository root rewrites every unknown path to
`/index.html`, so `/educator`, `/profile` and `/practice` survive a refresh or a
bookmark. Vite's hashed assets still win because Vercel checks the filesystem
before a rewrite.

### Clerk

Use the **production** instance, not the development one:

- add the Vercel domain to the allowed origins;
- add `https://<vercel-domain>` (and `http://localhost:5173` for dev) to the
  redirect URLs;
- Google OAuth is configured in Clerk, so no Google console work is needed.

Optional but recommended: add `email` and `name` to the session token claims.
Without them, `clerkResolver` calls Clerk's Backend API on every request to fill
in the profile (`server/src/middleware/auth.ts`).

---

## 4. First deploy

1. `npm install` at the repository root.
2. Seed content once against the production database. This upserts skills and
   questions only; it never touches users.
   ```bash
   MONGODB_URI='<prod-uri>' node server/dist/src/db/seed.js
   ```
   Run it from a machine with the repo checked out, or from the host's shell.
3. Deploy the API; wait for `/api/v1/health` to return 200 with `db:"up"`.
4. Deploy the client; open the Vercel URL.
5. Sign in once with the Google account that will be the educator, so the user
   record exists.
6. Promote it (writes only `role` and `classCode`):
   ```bash
   MONGODB_URI='<prod-uri>' node server/dist/src/db/make-educator.js <email> <CLASSCODE>
   ```
7. Reload. An educator sees the extra **Educator** tab.

Do **not** run `seed:demo` against a database that holds real learners. It
creates synthetic accounts in the given class. If a demo cohort is needed, use
a separate database or run it before any real sign-up and clear it afterwards.

---

## 5. Smoke test after every deploy

| # | Check | Pass |
|---|---|---|
| 1 | `/api/v1/health` | 200, `db:"up"` |
| 2 | Google sign-in | signed in, name shown |
| 3 | Practice a session | answer recorded, finish summary |
| 4 | Refresh on `/educator` | page loads, not 404 |
| 5 | Educator overview | four cards, class numbers |
| 6 | Tap a learner | detail opens, topic expands to missed questions |
| 7 | Download CSV | filename `my-attempts-YYYY-MM-DD.csv` |
| 8 | Learner opens `/educator` | 403 from the API |
| 9 | Second browser, different learner | cannot see the first learner's data |
| 10 | Phone at 361 px | no horizontal scroll on Home or Educator |

---

## 6. Cold starts

A free **Render** instance sleeps after ~15 minutes idle; the first request then
takes roughly 30–60 seconds while Node boots and Atlas reconnects. **Railway**
does not sleep on a paid plan, but the trial credit is finite. Before a demo or
a viva, open `/api/v1/health` a minute early either way.

---

## 7. Backup and restore

Take a dump before seeding or migrating:

```bash
mongodump --uri='<prod-uri>' --archive=backup-$(date +%F).gz --gzip
```

Restore:

```bash
mongorestore --uri='<prod-uri>' --archive=backup-YYYY-MM-DD.gz --gzip
```

Store the archive off the machine that produced it. M0 does not keep one for
you.

---

## 8. Data deletion (PDPA)

The privacy page promises deletion on request; there is no deletion endpoint,
so this is the procedure. Run it against the production URI and keep the
printed counts with the request record.

```js
// delete-user.mjs — run with: node --env-file=.env.prod delete-user.mjs <email>
import mongoose from 'mongoose';
const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error('email required');
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const user = await db.collection('users').findOne({ email });
if (!user) throw new Error(`no account for ${email}`);
const userId = user._id;
for (const c of ['attempts', 'sessions', 'memories', 'knowledgecoverage', 'questionexposures', 'coachnotes']) {
  const r = await db.collection(c).deleteMany({ userId });
  console.log(`${c}: ${r.deletedCount}`);
}
await db.collection('users').deleteOne({ _id: userId });
console.log(`user: ${email} deleted`);
await mongoose.disconnect();
```

Collection names are the `collection:` values in
`server/src/db/models/index.ts`; confirm them with `show collections` before
the first run. A downloaded CSV is the learner's own copy and is not recalled.

---

## 9. Rollback

- **Vercel:** Deployments → previous deployment → Promote. Instant.
- **Railway:** Deployments → previous deployment → Redeploy. Stateless.
- **Render:** redeploy the previous commit. The service is stateless.
- **Data:** restore the dump from §7. The only destructive step in the runbook
  is `seed:demo`, which is why it is forbidden on a live database.

---

## 10. Known limitations at launch

- Five production dependency advisories (mongoose/mongodb critical, zod high,
  react-router high, react-router-dom moderate). Fixing them means major
  upgrades (mongoose 9, zod 4, React Router 7); tracked in
  `docs/evaluation/deployment-readiness.md` and accepted for the FYP.
- One API instance. No queue, no horizontal scaling; the simulation and demo
  cohort are the expected load.
- Rate limits are per IP and in-memory, so they reset on restart.
- The educator role is assigned by a CLI script, not a UI. That is deliberate
  (NFR-05: no self-promotion).
- The class model is single-tenant by `classCode` string, not an enrolment
  table.

---

## 11. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Blank page on Vercel | `VITE_CLERK_PUBLISHABLE_KEY` missing at build time |
| Every API call 404 | `VITE_API_BASE` missing, or points at the Vercel domain |
| CORS error in console | `CLIENT_ORIGIN` does not exactly match the browser origin |
| 503 on `/health` | Atlas not reachable: IP allowlist, wrong URI, or cluster paused |
| `403` on the Educator tab | the signed-in account is not promoted, or the page was not reloaded after promotion |
| CSV named `export.csv` | the API is older than the `Access-Control-Expose-Headers` change |
| `Cannot find module '@fyp/shared'` | the host installed from `client/` or `server/` instead of the root |
| `bad option: --env-file` | Node < 20.6, or the old `npm start` command is still set |
| Railway: `EBUSY ... rmdir '/app/node_modules/.cache'` | the service is still on Railpack; confirm `Dockerfile` is committed on the deployed branch and `builder = "DOCKERFILE"` |
| Railway: `tsc: not found` during build | the builder installed with `NODE_ENV=production`; the Dockerfile pins development mode for `npm ci --include=dev` |
