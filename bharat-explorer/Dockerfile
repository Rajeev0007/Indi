# Runs the Bharat Explorer game server (web client + multiplayer) on any Docker host
# (Fly.io, Railway, Render, a VPS, ...).
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

COPY client ./client
COPY server ./server

# Player progress and leaderboards are stored here. Mount a persistent volume on /data.
RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server/server.js"]
