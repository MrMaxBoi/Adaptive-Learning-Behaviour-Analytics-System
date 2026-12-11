# Adaptive Learning Behaviour Analytics System

Final Year Project — Chan Hao Hean (TP080141), BSc (Hons) Software Engineering, APU.

`docs/SPEC.md` is the source of truth. The IR PDF and proposal are background.
`docs/DEPLOYMENT.md` is the runbook for Vercel + Railway (or Render) + Atlas.

## Layout (SPEC §3.3)

```
docs/        SPEC.md, DEVLOG.md, SOURCES.md, DEPLOYMENT.md, evaluation/
shared/      Zod schemas and TypeScript types (client + server)
server/      Express API; src/engine holds the pure-function engine core
client/      React client
simulation/  evaluation harness (Objective 6)
content/     authored question bank (JSON)
```

## Develop

Node >= 20.6 (`--env-file` is used by the dev and local scripts). npm workspaces.

```bash
npm install                  # install all workspaces
npm test                     # 354 server tests (unit + integration)
npm run coverage -w server   # engine coverage (NFR-08: >= 80%)
npm run typecheck            # tsc -b across project references
```

Client and API together:

```bash
cp server/.env.example server/.env     # fill MONGODB_URI + Clerk keys
npm run seed --workspace server        # content only; safe to re-run
npm run dev --workspace server         # API on :4000
npm run dev --workspace client         # Vite on :5173, proxies /api
```

## Status

Feature-complete for the FYP scope: interaction tracking, SM-2 retention, BKT
mastery, adaptive and static strategies, lessons, five question formats,
resumed sessions, the four-pillar learner dashboard, the educator class review
with per-learner drill-down, CSV export, and the seeded simulation.

Build: `tsc -b` clean, 354 tests across 32 files, production client and server
bundles both build. Deployment gate and residual risks:
`docs/evaluation/deployment-readiness.md`. Build history: `docs/DEVLOG.md`.
