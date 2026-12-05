FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4800 \
    CONSOLE_DATA_DIR=/data
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY presets.json ./presets.json
RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4800
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD wget -qO- http://127.0.0.1:4800/healthz >/dev/null || exit 1
CMD ["node", "src/server.ts"]
