FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml ./
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web
RUN pnpm install

FROM base AS build
COPY --from=deps /app ./
ARG NEXT_PUBLIC_CONTROL_PLANE_URL=http://localhost:4001
ENV NEXT_PUBLIC_CONTROL_PLANE_URL=$NEXT_PUBLIC_CONTROL_PLANE_URL
RUN pnpm --filter @auditlens/shared build && pnpm --filter @auditlens/web build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app/apps/web
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./.next/static
COPY --from=build /app/apps/web/public ./public 2>/dev/null || true
EXPOSE 3000
CMD ["node", "server.js"]
