#!/usr/bin/env bash
set -euo pipefail
umask 077

role=${1:?Choose frontend or backend}
repo="$HOME/QCommerce"
case "$role" in
  frontend) folder=Q-Frontend-Nextjs; envfile=.env.production.local; url=http://127.0.0.1:3001/ ;;
  backend) folder=Q-Backend-Nodejs; envfile=.env; url=http://127.0.0.1:3000/api/products ;;
  *) exit 2 ;;
esac
state="$HOME/.local/share/qcommerce-deploy/$role"
cd "$repo"
git fetch --quiet origin refs/heads/main
revision=$(git rev-parse FETCH_HEAD)
tree=$(git rev-parse "$revision:$folder")
app_suffix=
if [[ "$role" == backend ]]; then
  # Backend tests and admin media handlers read files from the sibling frontend.
  paths=("$folder" Q-Frontend-Nextjs/lib Q-Frontend-Nextjs/public)
  tree=$(git ls-tree "$revision" -- "${paths[@]}" | git hash-object --stdin)
  app_suffix="/$folder"
fi
release="$state/releases/$tree"
current=$(readlink -e "$state/current")
switch_to() {
  ln -sfn "$1" "$state/next"
  mv -Tf "$state/next" "$state/current"
}
# Recover even if a reboot interrupted a switch before its health check.
if [[ -s "$state/rollback" ]]; then
  current=$(cat "$state/rollback")
  switch_to "$current"
  sudo -n systemctl restart "qcommerce-$role.service"
  rm "$state/rollback"
fi
if [[ "$current" == "$release$app_suffix" ]]; then exit 0; fi

stage=$(mktemp -d "$state/releases/build.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
if [[ "$role" == backend ]]; then
  git archive "$revision" -- "${paths[@]}" | tar -x -C "$stage"
else
  git archive "$revision:$folder" | tar -x -C "$stage"
fi
cd "$stage$app_suffix"
if [[ -f package-lock.json ]]; then npm ci --no-audit; else npm install --no-audit; fi
if [[ "$role" == backend ]]; then
  npm test
  ln -s "$repo/$folder/$envfile" "$envfile"
else
  ln -s "$repo/$folder/$envfile" "$stage/$envfile"
  NEXT_TELEMETRY_DISABLED=1 npm run build
fi

# A completed build from an interrupted run can be reused.
if [[ ! -d "$release" ]]; then mv "$stage" "$release"; fi
printf '%s\n' "$current" > "$state/rollback.new"
mv "$state/rollback.new" "$state/rollback"
switch_to "$release$app_suffix"
if sudo -n systemctl restart "qcommerce-$role.service" &&
   curl -fsS --retry 8 --retry-all-errors --retry-delay 2 --max-time 10 "$url" -o /dev/null; then
  rm "$state/rollback"
  echo "Deployed $role at $revision"
  # Keep this build and the preceding working copy.
  for old in "$state"/releases/*; do
    [[ -d "$old" && "$old" != "$release" && "$old" != "$current" && "$current" != "$old/"* ]] || continue
    rm -rf -- "$old"
  done
else
  switch_to "$current"
  sudo -n systemctl restart "qcommerce-$role.service"
  rm "$state/rollback"
  echo "Health check failed. Restored previous $role release." >&2
  exit 1
fi
