# Imagens de produção do chessForAll. Usado por deploy/compose.yml.
#   server: API e WebSocket (Node roda o TypeScript direto, sem build)
#   web:    Caddy servindo o site (Vite build) e repassando /api e /socket.io ao server, com HTTPS automático

FROM node:22-slim AS base
RUN npm install --global pnpm@10
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY packages/shared/package.json packages/shared/

FROM base AS web-build
RUN pnpm install --frozen-lockfile --filter "@chessforall/web..."
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @chessforall/web build

FROM base AS server
RUN pnpm install --frozen-lockfile --prod --filter "@chessforall/server..."
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
COPY apps/server/drizzle apps/server/drizzle
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node", "apps/server/src/index.ts"]

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv
