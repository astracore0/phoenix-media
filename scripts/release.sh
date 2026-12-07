#!/data/data/com.termux/files/usr/bin/env bash
# One command: push -> build in GitHub Actions -> publish the release and upload the APKs.
# Notes cover everything since the last release. Run:  bash scripts/release.sh
set -e
cd "$(dirname "$0")/.."
V=$(grep -m1 versionName android/app/build.gradle.kts | sed -E 's/.*"([^"]+)".*/\1/')
BR=$(git rev-parse --abbrev-ref HEAD)
PREV=$(gh release list --exclude-drafts --limit 1 --json tagName --jq '.[0].tagName' 2>/dev/null || true)
# keep the web package's version in step with the app (it was stuck at 2.10.23)
for PJ in .web-host/package.json package.json; do [ -f "$PJ" ] && sed -i -E "0,/\"version\": *\"[^\"]*\"/s//\"version\": \"${V%%-*}\"/" "$PJ"; done
echo "Version now : $V"; echo "Last release: ${PREV:-none}"
if [ "v$V" = "$PREV" ]; then echo "v$V is already released. Bump the version first."; exit 1; fi

if [ -n "$(git status --porcelain)" ]; then git add -A; git commit -qm "Phoenix Media $V"; fi
git push -q origin "$BR"

echo "Building v$V on GitHub (a few minutes)..."
gh workflow run android.yml --ref "$BR" -f release=true || echo "(could not start with release=true, will publish by hand after the build)"
sleep 10
RUN=$(gh run list --workflow android.yml --branch "$BR" --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$RUN" --exit-status || { echo "Build failed. Log: gh run view $RUN --log-failed"; exit 1; }

# If the workflow did not publish by itself, publish here and upload the APKs
if ! gh release view "v$V" >/dev/null 2>&1; then
  echo "Publishing the release from here..."
  rm -rf dist && mkdir -p dist
  gh run download "$RUN" -n phoenix-media-apk-all -D dist
  P=${PREV#v}
  if [ -n "$P" ] && grep -q "^## $P " CHANGELOG.md; then
    { echo "Everything new since $P:"; echo; awk -v p="$P" '$0 ~ "^## "p" " {exit} {print}' CHANGELOG.md | awk '/^## /{f=1} f'; } > /tmp/notes.md
  else
    awk -v v="$V" '$0 ~ "^## "v" " {f=1; next} /^## / {f=0} f' CHANGELOG.md > /tmp/notes.md
  fi
  [ -s /tmp/notes.md ] || echo "Phoenix Media $V" > /tmp/notes.md
  PRE=""; CH="Stable"
  case "$V" in *experiment*|*exp*) PRE="--prerelease"; CH="Experimental";; *alpha*) PRE="--prerelease"; CH="Alpha";; *beta*|*rc*) PRE="--prerelease"; CH="Beta";; esac
  gh release create "v$V" dist/*.apk --title "Phoenix Media $V ($CH)" --notes-file /tmp/notes.md --target "$(git rev-parse HEAD)" $PRE
fi
echo "Released: $(gh release view "v$V" --json url --jq .url)"
