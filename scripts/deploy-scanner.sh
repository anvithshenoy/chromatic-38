#!/usr/bin/env bash
# Puts the scan service on Google Cloud Run. Run it in Cloud Shell, from the project folder:
#   bash scripts/deploy-scanner.sh YOUR_PROJECT_ID
# Running it again publishes a new version; the old one answers until the new one is ready.
set -euo pipefail

PROJECT="${1:-}"
REGION="${REGION:-us-central1}"
NAME=chromatic-scanner
[ -n "$PROJECT" ] || { echo "Usage: bash scripts/deploy-scanner.sh YOUR_PROJECT_ID"; exit 1; }
[ -f Dockerfile ] || { echo "Run this from the project folder, the one with the Dockerfile."; exit 1; }
g() { gcloud --project "$PROJECT" --quiet "$@"; }

echo "1/4  Turning on the Google services it needs"
g services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com compute.googleapis.com iam.googleapis.com

echo "2/4  Setting up accounts"
# The scanner opens strangers' websites, so it runs as an account that may do nothing in this project.
RUNNER="scanner-runner@$PROJECT.iam.gserviceaccount.com"
g iam service-accounts describe "$RUNNER" >/dev/null 2>&1 || g iam service-accounts create scanner-runner --display-name "Scanner, no permissions"
NUMBER="$(g projects describe "$PROJECT" --format 'value(projectNumber)')"
g projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$NUMBER-compute@developer.gserviceaccount.com" --role roles/run.builder --condition None >/dev/null

echo "3/4  Building and publishing (a few minutes)"
# One instance at most: previews live in its memory, and it caps what this can cost. None while nobody is scanning.
deploy() {
  g run deploy "$NAME" --source . --region "$REGION" --allow-unauthenticated \
    --execution-environment gen2 --cpu 2 --memory 2Gi --cpu-boost \
    --min-instances 0 --max-instances 1 --concurrency 20 --timeout 120 \
    --service-account "$RUNNER" --set-env-vars TRUSTED_PROXIES=2,SCANS_PER_DAY=200
}
deploy || { echo "New permissions can take two minutes to apply. Trying once more."; sleep 120; deploy; }

# Old builds would slowly use up the free storage.
POLICY="$(mktemp)"; trap 'rm -f "$POLICY"' EXIT
echo '[{"name":"old","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}},{"name":"newest","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":2}}]' > "$POLICY"
g artifacts repositories set-cleanup-policies cloud-run-source-deploy --location "$REGION" --policy "$POLICY" --no-dry-run >/dev/null || echo "Could not set up clearing of old builds. The scanner is not affected."

echo "4/4  Trying a real scan"
URL="$(g run services describe "$NAME" --region "$REGION" --format 'value(status.url)')"
if curl -sS -m 90 -X POST -H 'content-type: application/json' -d '{"url":"https://example.com"}' "$URL/api/scan" | grep -q '"colors"'; then
  printf '\nIt works. Your scanner address is:\n\n  %s\n\n' "$URL"
else
  printf '\nIt is published at %s, but the test scan failed. The reason is in the log:\n\n  gcloud run services logs read %s --project %s --region %s --limit 30\n\n' "$URL" "$NAME" "$PROJECT" "$REGION"
  exit 1
fi
