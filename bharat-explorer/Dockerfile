# Runs the Bharat Explorer game server (web client + multiplayer) on any Docker host
# (Railway, Fly.io, Render, a VPS, ...).
FROM node:22-alpine

# su-exec lets the entrypoint fix volume permissions as root, then run the game as a normal user.
RUN apk add --no-cache su-exec

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --no-audit --no-fund; \
    else npm install --omit=dev --no-audit --no-fund; fi

COPY client ./client
COPY server ./server
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && mkdir -p /data

EXPOSE 3000
# Uses $PORT, because hosts such as Railway choose the port themselves.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/server.js"]
