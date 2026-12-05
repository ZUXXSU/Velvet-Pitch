FROM node:24-alpine AS build
WORKDIR /app
COPY package.json tsconfig.json ./
RUN npm install --no-audit --no-fund
COPY src ./src
RUN npx tsc -p tsconfig.json && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PAYMENTS_PORT=4010 \
    PAYMENTS_ADMIN_PORT=4011 \
    PAYMENTS_SQLITE_PATH=/data/payments.db \
    PAYMENTS_SEED_FILE=/app/seed.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json seed.json ./
COPY fixtures ./fixtures
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4010 4011
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD wget -qO- http://127.0.0.1:4011/_admin/health || exit 1
CMD ["node", "dist/server.js"]
