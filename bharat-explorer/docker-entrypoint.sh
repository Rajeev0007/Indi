#!/bin/sh
# Hosting volumes (Railway, Fly.io, Render) are mounted owned by root. Give the data folder to the
# unprivileged "node" user, then run the game as that user.
set -e
mkdir -p "$DATA_DIR"
if [ "$(id -u)" = "0" ]; then
  chown -R node:node "$DATA_DIR" 2>/dev/null || echo "Note: could not change owner of $DATA_DIR"
  exec su-exec node "$@"
fi
exec "$@"
