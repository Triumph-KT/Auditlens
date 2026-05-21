FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages ./packages
COPY apps/control-plane ./apps/control-plane
RUN pnpm install --frozen-lockfile 2>/dev/null || pnpm install

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages ./packages
COPY --from=deps /app/apps/control-plane ./apps/control-plane
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
RUN pnpm --filter @auditlens/shared build \
  && pnpm --filter @auditlens/auth build \
  && pnpm --filter @auditlens/control-db build \
  && pnpm --filter @auditlens/control-plane build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/apps/control-plane/dist ./apps/control-plane/dist
COPY --from=build /app/apps/control-plane/package.json ./apps/control-plane/
COPY --from=build /app/packages ./packages
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY packages/control-db/drizzle ./packages/control-db/drizzle

EXPOSE 4001
CMD ["sh", "-c", "node packages/control-db/dist/migrate.js 2>/dev/null || npx tsx packages/control-db/src/migrate.ts && npx tsx apps/control-plane/src/seed.ts && node apps/control-plane/dist/index.js"]
