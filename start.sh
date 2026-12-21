#!/bin/zsh
set -eu
cd "${0:A:h}"
label=local.yuntu.desk
agent="gui/$UID/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
base="$HOME/Library/Application Support/YuntuDesk"
umask 077
mkdir -p "$HOME/Library/LaunchAgents" "$base/desk/data"
if [[ -f $plist ]] && ! grep -q "$label" "$plist"; then echo '启动项名称冲突'; exit 1; fi
cp insights.js watch.mjs signals.js drama.mjs featured.mjs bili.mjs xlocalized.mjs xtranslate.mjs x.mjs review.html replica.mjs cover.mjs chrome.jxa sources.mjs collect.mjs ingest.mjs store.mjs server.mjs timer.mjs index.html style.css theme.js charts.js app.js quality.js package*.json "$base/desk/"
if [[ ! -d "$base/desk/node_modules/playwright-core" ]]; then cp -R node_modules "$base/desk/"; fi
if [[ ! -e "$base/desk/data/desk.sqlite" && -f data/desk.sqlite ]]; then
 sqlite3 data/desk.sqlite ".backup '$base/desk/data/desk.sqlite'"
fi
if launchctl print "$agent" >/dev/null 2>&1; then launchctl bootout "$agent"; fi
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>$(command -v node)</string><string>$base/desk/server.mjs</string></array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
<key>ThrottleInterval</key><integer>30</integer>
<key>StandardErrorPath</key><string>$HOME/Library/Logs/$label.log</string>
</dict></plist>
PLIST
plutil -lint "$plist"
launchctl bootstrap "gui/$UID" "$plist"
