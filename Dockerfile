FROM node:22-bookworm-slim AS bau
WORKDIR /bau
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm build && pnpm install --prod --frozen-lockfile --ignore-scripts --config.node-linker=hoisted --config.confirm-modules-purge=false

FROM node:22-bookworm-slim
# ffmpeg liefert das Kamerabild.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=bau /bau/build build
COPY --from=bau /bau/node_modules node_modules
COPY katalog katalog
COPY certs certs
COPY station/firmware station/firmware
COPY server.mjs package.json LICENSE THIRD-PARTY.md ./
ENV NODE_ENV=production SPULENWERK_DATEN=/data PORT=5180
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 5180
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/gesund').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.mjs"]
