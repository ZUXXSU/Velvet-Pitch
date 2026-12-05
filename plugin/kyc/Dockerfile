FROM node:24-alpine AS build
WORKDIR /app
COPY shared/package.json shared/tsconfig.json shared/
RUN cd shared && npm install --no-audit --no-fund
COPY shared/src shared/src
COPY shared/gcp-dummy-sa.json shared/
RUN cd shared && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund
COPY kyc/package.json kyc/tsconfig.json kyc/
RUN cd kyc && npm install --no-audit --no-fund --install-links=false
COPY kyc/src kyc/src
RUN cd kyc && npx tsc -p tsconfig.json && npm prune --omit=dev --no-audit --no-fund --install-links=false

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    APP_ENV=local \
    PORT=4720
COPY --from=build /app/shared/package.json /app/shared/package.json
COPY --from=build /app/shared/dist /app/shared/dist
COPY --from=build /app/shared/node_modules /app/shared/node_modules
COPY --from=build /app/shared/gcp-dummy-sa.json /app/shared/gcp-dummy-sa.json
COPY --from=build /app/kyc/package.json /app/kyc/package.json
COPY --from=build /app/kyc/dist /app/kyc/dist
COPY --from=build /app/kyc/node_modules /app/kyc/node_modules
WORKDIR /app/kyc
USER node
EXPOSE 4720
HEALTHCHECK --interval=5s --timeout=3s --retries=20 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4720)+'/__admin/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
