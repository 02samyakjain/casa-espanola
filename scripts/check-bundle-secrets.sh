#!/usr/bin/env bash
# Builds the app with unmistakable marker values in every server-only secret, then proves none of them reached
# anything a browser can download (client bundles) or any pre-rendered page. Run in CI; needs no real credentials.
set -euo pipefail
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=public-anon NEXT_PUBLIC_SITE_URL=http://localhost:3000 NEXT_TELEMETRY_DISABLED=1
SECRETS=(SUPABASE_SERVICE_ROLE_KEY RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET WHATSAPP_ACCESS_TOKEN WHATSAPP_APP_SECRET WHATSAPP_VERIFY_TOKEN RESEND_API_KEY CRON_SECRET)
for v in "${SECRETS[@]}"; do export "$v=SECRETMARK_${v}_7f3a91c2"; done
npx next build >/tmp/secret-scan-build.log 2>&1 || { tail -30 /tmp/secret-scan-build.log; echo "BUILD FAILED"; exit 2; }
hits=$(grep -rl "SECRETMARK_" .next/static .next/server/app 2>/dev/null | grep -E "\.(js|html|rsc|json|css)$|/static/" | grep -v "\.nft\.json" || true)
if [ -n "$hits" ]; then echo "SECRET LEAK in client-visible output:"; echo "$hits"; exit 1; fi
echo "OK: no server-only secret appears in client bundles or pre-rendered pages"
