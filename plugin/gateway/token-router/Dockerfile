FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=4609
COPY server.mjs ./server.mjs
USER node
EXPOSE 4609
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD wget -qO- http://127.0.0.1:4609/healthz >/dev/null || exit 1
CMD ["node", "server.mjs"]
