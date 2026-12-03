FROM node:24-slim AS base
WORKDIR /app
ENV CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 NPM_CONFIG_UPDATE_NOTIFIER=false
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM base AS deps
RUN npm ci --workspace @prism/api --workspace @prism/shared

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate

FROM build AS migrate
ENV NODE_ENV=production
USER node
WORKDIR /app/apps/api
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed"]

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace @prism/api --workspace @prism/shared \
  && npm cache clean --force
COPY --from=build /app/node_modules/.prisma /app/node_modules/.prisma
COPY packages/shared packages/shared
COPY apps/api/src apps/api/src
COPY apps/api/fixtures apps/api/fixtures
COPY apps/api/prisma/schema.prisma apps/api/prisma/schema.prisma
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://localhost:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "src/server.js"]
