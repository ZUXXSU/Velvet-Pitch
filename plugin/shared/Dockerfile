FROM node:24-alpine AS build
WORKDIR /app
COPY shared/package.json shared/tsconfig.json shared/
RUN cd shared && npm install --no-audit --no-fund
COPY shared/src shared/src
COPY shared/gcp-dummy-sa.json shared/
RUN cd shared && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    APP_ENV=local
COPY --from=build /app/shared/package.json /app/shared/package.json
COPY --from=build /app/shared/dist /app/shared/dist
COPY --from=build /app/shared/node_modules /app/shared/node_modules
COPY --from=build /app/shared/gcp-dummy-sa.json /app/shared/gcp-dummy-sa.json
USER node
CMD ["node", "-e", "import('/app/shared/dist/index.js').then(m=>console.log(Object.keys(m).length+' exports from @velvet-plugin/shared'))"]
