#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/expo"
export EXPO_NO_TELEMETRY=1
device=$(xcrun simctl list devices available -j | node -e '
let list = Object.entries(JSON.parse(require("fs").readFileSync(0,"utf8")).devices)
  .filter(([key])=>key.includes(".iOS-")).flatMap(([,devices])=>devices)
  .filter(d=>d.name.startsWith("iPhone"));
let target=list.find(d=>d.name==="iPhone 18 Pro Max" && d.state==="Booted") ||
  list.find(d=>d.state==="Booted") || list.find(d=>d.name==="iPhone 18 Pro Max") || list.at(-1);
if(!target) throw Error("Install an iPhone simulator in Xcode first.");
console.log(target.udid)')
xcrun simctl bootstatus "$device" -b
# Xcode 27 moved simulator windows into DeviceHub. Open only after boot.
developer=$(xcode-select -p)
hub="$(dirname "$developer")/Applications/DeviceHub.app"
if [[ -d "$hub" ]]; then
  open -a "$hub" "devices://device/open?id=$device" || open "devices://device/open?id=$device"
elif [[ -d "$developer/Applications/Simulator.app" ]]; then
  open -a "$developer/Applications/Simulator.app" --args -CurrentDeviceUDID "$device"
else
  open "devices://device/open?id=$device" || open -a Simulator --args -CurrentDeviceUDID "$device"
fi
if ! xcrun simctl get_app_container "$device" host.exp.Exponent app >/dev/null 2>&1; then
  xcrun simctl install "$device" "$HOME/.expo/ios-simulator-app-cache/Expo-Go-54.0.6.tar.app"
fi
free_port() {
  node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'
}
port=$(free_port)
prices_pid=""
if [[ -z "${EXPO_PUBLIC_PRICING_ORIGIN:-}" ]] && ! grep -qs '^EXPO_PUBLIC_PRICING_ORIGIN=.' .env .env.local .env.development .env.development.local; then
  price_port=$(free_port)
  while [[ "$price_port" == "$port" ]]; do price_port=$(free_port); done
  node ../pricing/simulator.mjs "$price_port" &
  prices_pid=$!
  export EXPO_PUBLIC_PRICING_ORIGIN="http://127.0.0.1:$price_port"
fi
(
  for ((i=0;i<100;i++)); do
    if curl -fs --max-time 2 "http://127.0.0.1:$port/status" | grep -q 'packager-status:running'; then
      xcrun simctl openurl "$device" "exp://127.0.0.1:$port"
      exit 0
    fi
    sleep 1
  done
  echo 'Metro did not become ready. Check the Expo output above.' >&2
) &
waiter=$!
cleanup() {
  kill "$waiter" 2>/dev/null || true
  if [[ -n "$prices_pid" ]]; then kill "$prices_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT
EXPO_OFFLINE=1 ./node_modules/.bin/expo start --localhost --port "$port" --go
