#!/usr/bin/env bash
# Starts local Supabase with every published port bound to 127.0.0.1 only.
# The Supabase CLI creates its own Docker network (published on 0.0.0.0 by default, i.e. visible
# to the whole Wi-Fi network) and removes it on `supabase stop`, so we pre-create it with a
# localhost host binding before each start.
set -euo pipefail
export PATH="$HOME/.orbstack/bin:$PATH"
NET=supabase_network_gearroom
if ! docker network inspect "$NET" >/dev/null 2>&1; then
  docker network create \
    -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 \
    --label com.docker.compose.project=gearroom \
    --label com.supabase.cli.project=gearroom \
    "$NET" >/dev/null
elif [ "$(docker network inspect "$NET" --format '{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}')" != "127.0.0.1" ]; then
  echo "Sieć $NET istnieje bez ograniczenia do 127.0.0.1. Uruchom: npx supabase stop && npm run db:start" >&2
  exit 1
fi
npx supabase start "$@"
