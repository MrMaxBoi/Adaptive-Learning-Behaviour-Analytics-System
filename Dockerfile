# API image for Railway, built from the repository root.
#
# The repository is an npm workspace, so @fyp/server resolves @fyp/shared from
# the workspace link rather than a registry. Building from `server/` alone
# cannot work.
#
# Why a Dockerfile rather than Railpack: Railpack mounts a build cache at
# /app/node_modules/.cache, and `npm ci` removes node_modules before installing
# — the delete hits the mount and fails with EBUSY. A Dockerfile build has no
# such mount, so the install is ordinary.
FROM node:22-bookworm-slim

WORKDIR /app

# Manifests first, so a source change does not invalidate the dependency layer.
# Every workspace manifest is required: the root package.json declares client,
# server and shared, and `npm ci` validates the lockfile against all of them.
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

# NODE_ENV is pinned for this step only. With NODE_ENV=production npm omits
# devDependencies, and the build needs `tsc`. --ignore-scripts skips
# mongodb-memory-server's test-only mongod download.
RUN NODE_ENV=development npm ci --include=dev --ignore-scripts --no-audit --no-fund

COPY . .

# Build both. The API serves the compiled SPA from client/dist, so this image
# is the whole application: one Railway service, no second host and no CORS.
# `tsc -b` follows the project reference into ../shared, so both emit dist/.
RUN npm run build --workspace server \
 && npm run build --workspace client \
 && npm prune --omit=dev --no-audit --no-fund

ENV NODE_ENV=production
EXPOSE 4000

# Runtime needs no write access: logs go to stdout, state lives in Atlas.
USER node

# Railway injects PORT and config.ts reads it. Path matches server/package.json.
CMD ["node", "server/dist/src/index.js"]
