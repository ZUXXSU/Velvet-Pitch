FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
COPY seed ./seed
RUN mkdir -p /data /seed && chown -R node:node /data
ENV SOCIAL_SEED_DIR=/seed \
    SOCIAL_STATE_FILE=/data/social-state.json
USER node
EXPOSE 4600-4608
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=12 CMD wget -qO- http://127.0.0.1:4600/healthz >/dev/null || exit 1
CMD ["node", "src/index.ts"]
