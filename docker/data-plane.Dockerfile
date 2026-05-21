FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml ./
COPY packages ./packages
COPY apps/data-plane ./apps/data-plane
RUN pnpm install

FROM base AS build
COPY --from=deps /app ./
RUN pnpm --filter @auditlens/shared build \
  && pnpm --filter @auditlens/auth build \
  && pnpm --filter @auditlens/data-db build \
  && pnpm --filter @auditlens/data-plane build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app ./
EXPOSE 4002
CMD ["sh", "-c", "npx tsx packages/data-db/src/migrate.ts && npx tsx apps/data-plane/src/seed.ts && node apps/data-plane/dist/index.js"]
