#!/usr/bin/env bash
# Builds the public status page into _site/: copies the static assets and
# writes data.json from Upptime's history and the status issues.
# Needs jq, gh (GH_TOKEN with issues:read) and GITHUB_REPOSITORY.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/_site"
PUBLIC_SLUGS=(api-http-production widget-cdn dashboard documentation)

rm -rf "$OUT"
mkdir -p "$OUT"
cp "$ROOT/site/"{index.html,styles.css,app.js,status-model.js,favicon.png,apple-touch-icon.png,logo.png} "$OUT/"
slugs_json="$(jq -n -c '$ARGS.positional' --args "${PUBLIC_SLUGS[@]}")"
starts_json='{}'
for slug in "${PUBLIC_SLUGS[@]}"; do
  start="$(sed -n 's/^startTime: //p' "$ROOT/history/$slug.yml")"
  starts_json="$(jq -n -c --argjson acc "$starts_json" --arg slug "$slug" --arg start "$start" '$acc + {($slug): $start}')"
done
issues_json="$(gh issue list --repo "$GITHUB_REPOSITORY" --label status --state all --limit 200 --json number,title,labels,createdAt,closedAt,state)"
jq -n -c \
  --arg generatedAt "$(date -u +%FT%TZ)" \
  --argjson slugs "$slugs_json" \
  --argjson starts "$starts_json" \
  --argjson issues "$issues_json" \
  --slurpfile summary "$ROOT/history/summary.json" \
  '{
    generatedAt: $generatedAt,
    services: [
      $summary[0][]
      | select(.slug as $s | any($slugs[]; . == $s))
      | {slug, name, status, uptime, dailyMinutesDown, startTime: $starts[.slug]}
    ],
    incidents: [
      $issues[]
      | . as $issue
      | ([$issue.labels[].name | select(. as $n | any($slugs[]; . == $n))] | first) as $slug
      | select($slug != null)
      | {number, slug: $slug, state: (.state | ascii_downcase), createdAt, closedAt}
    ]
  }' > "$OUT/data.json"

# Guard: the development API must never reach the public page.
if grep -q 'api-http-development' "$OUT/data.json"; then
  echo "build.sh: api-http-development no puede estar en data.json" >&2
  exit 1
fi

echo "build.sh: $OUT listo ($(jq '.services | length' "$OUT/data.json") servicios, $(jq '.incidents | length' "$OUT/data.json") incidencias)"
