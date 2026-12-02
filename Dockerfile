# --- 1) Build the native engine -------------------------------------------
FROM debian:bookworm-slim AS engine
RUN apt-get update && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY vendor/doomgeneric vendor/doomgeneric
COPY engine engine
RUN make -C engine -j"$(nproc)"

# --- 2) Download Freedoom -------------------------------------------------
FROM debian:bookworm-slim AS wads
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY scripts/fetch-freedoom.sh scripts/
RUN ./scripts/fetch-freedoom.sh

# --- 3) Bot ---------------------------------------------------------------
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src src
COPY --from=engine /src/engine/build/doom-engine engine/build/doom-engine
COPY --from=wads /src/wads wads
# To use your own IWADs (doom.wad, doom2.wad...), mount them at /app/wads.
RUN mkdir -p data && chown node:node data
USER node
VOLUME ["/app/data"]
CMD ["node", "src/index.js"]
