FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

FROM clamav/clamav-debian:1.5
COPY --from=deps /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.mjs ./
COPY clamd.conf freshclam.conf /etc/clamav/
COPY entrypoint.sh /usr/local/bin/scanner-entrypoint
RUN chmod 0755 /usr/local/bin/scanner-entrypoint \
 && mkdir -p /run/clamav /var/lib/clamav \
 && chown -R clamav:clamav /run/clamav /var/lib/clamav /app /etc/clamav
USER clamav
ENV NODE_ENV=production \
    PORT=8080 \
    CLAMD_HOST=127.0.0.1 \
    CLAMD_PORT=3310
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/scanner-entrypoint"]
