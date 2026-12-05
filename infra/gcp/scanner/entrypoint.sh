#!/bin/sh
set -eu

echo '{"severity":"INFO","event":"scanner.boot","msg":"updating signatures"}'
if ! freshclam --config-file=/etc/clamav/freshclam.conf --foreground --stdout; then
  echo '{"severity":"WARNING","event":"scanner.freshclam_failed","msg":"using bundled signatures"}'
fi

clamd --config-file=/etc/clamav/clamd.conf &

ping_clamd() {
  node -e "const s=require('node:net').connect(3310,'127.0.0.1');s.setTimeout(2000);s.on('connect',()=>s.end('zPING\0'));s.on('data',d=>process.exit(d.toString().startsWith('PONG')?0:1));s.on('timeout',()=>process.exit(1));s.on('error',()=>process.exit(1));"
}

i=0
until ping_clamd; do
  i=$((i + 1))
  if [ "$i" -ge 180 ]; then
    echo '{"severity":"ERROR","event":"scanner.clamd_timeout","msg":"clamd did not become ready"}'
    exit 1
  fi
  sleep 1
done
echo '{"severity":"INFO","event":"scanner.clamd_ready"}'

freshclam --config-file=/etc/clamav/freshclam.conf -d || echo '{"severity":"WARNING","event":"scanner.freshclam_daemon_failed"}'

exec node /app/server.mjs
