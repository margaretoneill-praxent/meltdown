#!/usr/bin/env bash
# Deploy the Meltdown app to S3 and CloudFront (Req 17.2 to 17.5).
#
# Run from the product owner's machine only, never from CI:
#   npm run deploy -- --dry-run   # guards and build run; syncs use --dryrun; no invalidation
#   npm run deploy                # the real deploy
#
# Needs AWS CLI v2 (a system tool, installed outside npm) and the local AWS CLI
# profile named below. Credentials stay in ~/.aws and never in this repository.
#
# Test-only environment overrides (used by tokens/repo/deploy.test.ts):
#   DEPLOY_ROOT       Directory to deploy from (default: the repository root).
#   DEPLOY_CHECK_CMD  Replaces `npm run lint`, `typecheck`, and `test:unit`.
#   DEPLOY_BUILD_CMD  Replaces `npm run build`.

set -euo pipefail

PROFILE=meltdown-deploy
BUCKET=meltdown-app-mao
DISTRIBUTION_ID=E1HXBV75LT0161
DIST_DIR=app/dist
LIVE_URL=https://da0fgxad3lue8.cloudfront.net

IMMUTABLE="public, max-age=31536000, immutable"

DRY_RUN=0
SYNC_EXTRA=()
for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=1
      SYNC_EXTRA=(--dryrun)
      ;;
    *)
      echo "deploy: unknown argument '$arg' (only --dry-run is supported)" >&2
      exit 2
      ;;
  esac
done

cd "${DEPLOY_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"

# 1. Guards: deploy only a clean main (Req 17.3).
branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$branch" != "main" ]; then
  echo "deploy: refusing to deploy from branch '$branch'. Switch to main first." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "deploy: refusing to deploy with uncommitted changes. Commit or stash them first." >&2
  exit 1
fi

# 2. Checks (Req 17.3).
if [ -n "${DEPLOY_CHECK_CMD:-}" ]; then
  bash -c "$DEPLOY_CHECK_CMD"
else
  npm run lint
  npm run typecheck
  npm run test:unit
fi

# 3. Build (Req 17.1, 17.3).
if [ -n "${DEPLOY_BUILD_CMD:-}" ]; then
  bash -c "$DEPLOY_BUILD_CMD"
else
  npm run build
fi

# 4. The build must have produced index.html (Req 17.3).
if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "deploy: $DIST_DIR/index.html is missing after the build. Nothing was uploaded." >&2
  exit 1
fi

# Upload order matters. A visitor who loads index.html mid-deploy must never
# get a page that points at asset files that are not uploaded yet, and a page
# already open must keep finding the old assets until it reloads.
#   5. New hashed assets go up first, without deleting anything, so old and new
#      assets coexist. File names carry a content hash, so they are immutable.
#   6. Then index.html, the manifest, and the favicons switch over with
#      no-cache. --delete here removes stale root files; assets/* is excluded
#      so the old assets stay in place for visitors still on the old page.
#   7. Last, a --delete pass removes stale hashed assets now that no live
#      index.html references them.
# (Req 17.2, 17.4)

# 5. Hashed assets, long-lived and immutable.
aws s3 sync "$DIST_DIR/assets" "s3://$BUCKET/assets" \
  --cache-control "$IMMUTABLE" --profile "$PROFILE" ${SYNC_EXTRA[@]+"${SYNC_EXTRA[@]}"}

# 6. Everything else, always revalidated, with deletion of removed files.
aws s3 sync "$DIST_DIR" "s3://$BUCKET" \
  --exclude "assets/*" --cache-control "no-cache" --delete \
  --profile "$PROFILE" ${SYNC_EXTRA[@]+"${SYNC_EXTRA[@]}"}

# 7. Remove stale hashed assets after the new index.html is live.
aws s3 sync "$DIST_DIR/assets" "s3://$BUCKET/assets" \
  --delete --cache-control "$IMMUTABLE" --profile "$PROFILE" \
  ${SYNC_EXTRA[@]+"${SYNC_EXTRA[@]}"}

# 8. Invalidate every path so visitors get the new release right away.
if [ "$DRY_RUN" -eq 1 ]; then
  echo "deploy (dry run): would run: aws cloudfront create-invalidation --distribution-id $DISTRIBUTION_ID --paths \"/*\" --profile $PROFILE"
else
  aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" \
    --paths "/*" --profile "$PROFILE"
fi

# 9. Done.
if [ "$DRY_RUN" -eq 1 ]; then
  echo "deploy (dry run) finished. Nothing was changed. Live URL: $LIVE_URL"
else
  echo "Deployed. Live URL: $LIVE_URL"
fi
