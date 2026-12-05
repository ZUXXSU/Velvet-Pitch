FROM node:24-alpine AS build
WORKDIR /app
COPY shared/package.json shared/tsconfig.json shared/
RUN cd shared && npm install --no-audit --no-fund
COPY shared/src shared/src
COPY shared/gcp-dummy-sa.json shared/
RUN cd shared && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund
COPY messaging/package.json messaging/tsconfig.json messaging/
RUN cd messaging && npm install --no-audit --no-fund --install-links=false
COPY messaging/src messaging/src
RUN cd messaging && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund --install-links=false

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    APP_ENV=local \
    PORT=4700
COPY --from=build /app/shared/package.json /app/shared/package.json
COPY --from=build /app/shared/dist /app/shared/dist
COPY --from=build /app/shared/node_modules /app/shared/node_modules
COPY --from=build /app/shared/gcp-dummy-sa.json /app/shared/gcp-dummy-sa.json
COPY --from=build /app/messaging/package.json /app/messaging/package.json
COPY --from=build /app/messaging/dist /app/messaging/dist
COPY --from=build /app/messaging/node_modules /app/messaging/node_modules
WORKDIR /app/messaging
USER node
EXPOSE 4700
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4700)+'/__admin/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
