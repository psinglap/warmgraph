#!/usr/bin/env bash
# Deploy Warmgraph to Railway: services api, worker, web. Needs `railway login` and backend/.env.prod
# (copy backend/.env.example to backend/.env.prod and fill it in). Prints URLs only, never secrets. Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")/.."
ENVP=backend/.env.prod
[ -f "$ENVP" ] || { echo "Create backend/.env.prod from backend/.env.example first"; exit 1; }
railway whoami >/dev/null

if ! railway status >/dev/null 2>&1; then railway init --name warmgraph; fi
for s in api worker web; do railway add --service "$s" >/dev/null 2>&1 || true; done

domain() { railway domain --service "$1" 2>&1 | grep -Eo 'https://[A-Za-z0-9.-]+' | head -1; }
API_URL=$(domain api); WEB_URL=$(domain web)
echo "api: $API_URL"; echo "web: $WEB_URL"

# backend variables from .env.prod (+ URLs), same for api and worker
args=()
while IFS= read -r line; do
  [[ "$line" =~ ^WG_[A-Z0-9_]+=.+ ]] && args+=(--set "$line")
done < "$ENVP"
args+=(--set "WG_WEB_URL=$WEB_URL" --set "WG_CORS_ORIGINS=$WEB_URL")
railway variables --service api "${args[@]}" --set "WG_ROLE=api" --skip-deploys >/dev/null
railway variables --service worker "${args[@]}" --set "WG_ROLE=worker" --skip-deploys >/dev/null

INTERNAL=$(grep -E '^WG_INTERNAL_SECRET=' "$ENVP" | cut -d= -f2-)
GID=$(grep -E '^WG_GOOGLE_CLIENT_ID=' "$ENVP" | cut -d= -f2- || true)
GSEC=$(grep -E '^WG_GOOGLE_CLIENT_SECRET=' "$ENVP" | cut -d= -f2- || true)
railway variables --service web --skip-deploys \
  --set "API_URL=$API_URL" --set "WG_INTERNAL_SECRET=$INTERNAL" \
  --set "AUTH_SECRET=$(openssl rand -base64 32)" --set "AUTH_TRUST_HOST=true" --set "AUTH_URL=$WEB_URL" \
  --set "AUTH_GOOGLE_ID=$GID" --set "AUTH_GOOGLE_SECRET=$GSEC" >/dev/null

railway up --service api --detach >/dev/null
railway up --service worker --detach >/dev/null
railway up web --path-as-root --service web --detach >/dev/null

echo
echo "Deploying (builds take ~3-5 min)."
echo "App:  $WEB_URL"
echo "API:  $API_URL/health"
echo "Google redirect URI to add: $WEB_URL/api/auth/callback/google"
