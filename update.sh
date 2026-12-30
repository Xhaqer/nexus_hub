#!/bin/bash
# Installs the newest nexus-hub zip from Downloads. Exit NEXUS HUB first.
set -e
cd "$HOME/nexus-hub"
zip=$(ls -t "$HOME"/Downloads/nexus-hub-v*.zip 2>/dev/null | head -n 1)
[ -n "$zip" ] || { echo "No nexus-hub zip found in Downloads."; exit 1; }
[ -d .git ] || git init -q
save() { git add -A; git -c user.name="NEXUS HUB" -c user.email="nexus@localhost" commit -qm "$1" || true; }
save "before update"
unzip -oq "$zip" -d "$HOME"
.venv/bin/pip install -q -r requirements.txt
save "installed $(basename "$zip")"
echo "Updated from $(basename "$zip"). Open NEXUS HUB again."
