#!/usr/bin/env bash
# Installs the shared libraries Chromium needs for Playwright **without sudo**.
#
# The CI runners use `npx playwright install --with-deps`, but a sandboxed
# development VM has no root. This script resolves the missing Ubuntu packages
# from the archive, extracts them into a user prefix and prints the
# `LD_LIBRARY_PATH` to export.
#
#   bash scripts/setup-browser-libs.sh
#   export LD_LIBRARY_PATH=/tmp/pwlibs/usr/lib/x86_64-linux-gnu:/tmp/pwlibs/lib/x86_64-linux-gnu
#
# Re-running is cheap: already downloaded packages are reused.
set -euo pipefail

PREFIX=${PREFIX:-/tmp/pwlibs}
WORK=${WORK:-/tmp/debs}
DIST=${DIST:-noble}
MIRROR=${MIRROR:-http://archive.ubuntu.com/ubuntu}

mkdir -p "$WORK" "$PREFIX"
cd "$WORK"

# Libraries reported missing by `ldd` on chrome-headless-shell.
WANT="libglib2.0-0t64 libnspr4 libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libdbus-1-3 \
libx11-6 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxrandr2 libgbm1 libxcb1 \
libxkbcommon0 libasound2t64 libatspi2.0-0t64"

for component in main universe; do
  file="Packages-$component.gz"
  [ -f "$file" ] || curl -fsS --max-time 180 -o "$file" "$MIRROR/dists/$DIST/$component/binary-amd64/Packages.gz"
done

python3 - "$WANT" <<'PY'
import gzip, os, re, subprocess, sys, urllib.request

want = sys.argv[1].split()
index = {}
for component in ("main", "universe"):
    with gzip.open(f"/tmp/debs/Packages-{component}.gz", "rt", errors="replace") as fh:
        block = {}
        for line in fh:
            if not line.strip():
                if "Package" in block:
                    index.setdefault(block["Package"], block)
                block = {}
                continue
            if line[0] in " ":
                continue
            key, _, value = line.partition(":")
            block[key] = value.strip()
        if "Package" in block:
            index.setdefault(block["Package"], block)

installed = set(subprocess.run(["dpkg-query", "-W", "-f=${Package}\n"], capture_output=True, text=True).stdout.split())
resolved, queue = {}, list(want)
while queue:
    pkg = queue.pop()
    if pkg in resolved or pkg in installed or pkg not in index:
        continue
    entry = index[pkg]
    resolved[pkg] = entry
    for dep in entry.get("Depends", "").split(","):
        name = re.split(r"[\s(]", dep.split("|")[0].strip())[0]
        if name and name not in resolved and name not in installed:
            queue.append(name)

os.makedirs("/tmp/debs/debs", exist_ok=True)
for entry in resolved.values():
    target = os.path.join("/tmp/debs/debs", os.path.basename(entry["Filename"]))
    if not os.path.exists(target):
        urllib.request.urlretrieve("http://archive.ubuntu.com/ubuntu/" + entry["Filename"], target)
print(f"{len(resolved)} paquets résolus")
PY

for deb in debs/*.deb; do
  dpkg -x "$deb" "$PREFIX"
done

echo
echo "Bibliothèques extraites dans $PREFIX"
echo "export LD_LIBRARY_PATH=$PREFIX/usr/lib/x86_64-linux-gnu:$PREFIX/lib/x86_64-linux-gnu"
