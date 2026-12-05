FROM node:24-alpine AS build
WORKDIR /app
COPY shared/package.json shared/tsconfig.json shared/
RUN cd shared && npm install --no-audit --no-fund
COPY shared/src shared/src
COPY shared/gcp-dummy-sa.json shared/
RUN cd shared && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund
COPY push/package.json push/tsconfig.json push/
RUN cd push && npm install --no-audit --no-fund --install-links=false
COPY push/src push/src
RUN cd push && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund --install-links=false

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    APP_ENV=local \
    PORT=4710
COPY --from=build /app/shared/package.json /app/shared/package.json
COPY --from=build /app/shared/dist /app/shared/dist
COPY --from=build /app/shared/node_modules /app/shared/node_modules
COPY --from=build /app/shared/gcp-dummy-sa.json /app/shared/gcp-dummy-sa.json
COPY --from=build /app/push/package.json /app/push/package.json
COPY --from=build /app/push/dist /app/push/dist
COPY --from=build /app/push/node_modules /app/push/node_modules
WORKDIR /app/push
USER node
EXPOSE 4710
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4710)+'/__admin/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
