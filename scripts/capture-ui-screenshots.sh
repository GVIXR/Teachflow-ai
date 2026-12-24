#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/out/ui-screenshots}"
BIN="${TAURI_BIN:-$ROOT/src-tauri/target/release/teachflow-ai}"
WIDTH=1366
HEIGHT=716
SIDEBAR_WIDTH=260

if [[ ! -x "$BIN" ]]; then
  echo "Tauri binary not found: $BIN" >&2
  echo "Build it first (for example: npm run tauri build) or set TAURI_BIN." >&2
  exit 1
fi

for tool in xvfb-run xdotool ffmpeg python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing required tool: $tool" >&2
    exit 1
  fi
done

mkdir -p "$OUT"
rm -f "$OUT/dashboard-light.png" "$OUT/dashboard-dark.png" \
  "$OUT/sidebar-light.png" "$OUT/sidebar-dark.png" "$OUT/validation.json"

TMP_ROOT="${RUNNER_TEMP:-/tmp}/teachflow-ui-screenshots-$$"
mkdir -p "$TMP_ROOT"
trap 'rm -rf "$TMP_ROOT"' EXIT

capture_theme() {
  local theme="$1"
  local out="$2"
  local data="$TMP_ROOT/data-$theme"
  local log="$TMP_ROOT/app-$theme.log"
  local frame="$TMP_ROOT/frame-$theme.png"

  mkdir -p "$data/com.teachflow.ai"
  export XDG_DATA_HOME="$data"

  # Let the app create and migrate its schema before seeding; the app's
  # migrations are not idempotent against a pre-seeded empty schema.
  xvfb-run -a -s "-screen 0 1366x716x24" bash -c '
    set -euo pipefail
    bin="$1"
    log="$2"
    "$bin" >"$log" 2>&1 &
    app=$!
    cleanup() { kill "$app" 2>/dev/null || true; wait "$app" 2>/dev/null || true; }
    trap cleanup EXIT
    for _ in $(seq 1 100); do
      xdotool search --onlyvisible --name "TeachFlow AI" >/dev/null 2>&1 && break
      sleep 0.2
    done
    sleep 3
  ' _ "$BIN" "$log"

  python3 "$ROOT/scripts/seed-demo-data.py" \
    "$data/com.teachflow.ai/teachflow.sqlite3" "$theme"

  export WEBKIT_DISABLE_COMPOSITING=1
  export LIBGL_ALWAYS_SOFTWARE=1

  xvfb-run -a -s "-screen 0 1366x716x24" bash -c '
    set -euo pipefail
    bin="$1"
    log="$2"
    out="$3"
    frame="$4"
    check="$5"

    "$bin" >"$log" 2>&1 &
    app=$!
    cleanup() {
      kill "$app" 2>/dev/null || true
      wait "$app" 2>/dev/null || true
    }
    trap cleanup EXIT

    wid=""
    for _ in $(seq 1 150); do
      wid=$(xdotool search --onlyvisible --name "TeachFlow AI" 2>/dev/null | head -n1 || true)
      [[ -n "$wid" ]] && break
      sleep 0.2
    done
    if [[ -z "$wid" ]]; then
      echo "Tauri window did not appear" >&2
      cat "$log" >&2
      exit 1
    fi

    xdotool windowmove "$wid" 0 0
    xdotool windowsize "$wid" 1366 716
    sleep 1

    ready=0
    for _ in $(seq 1 120); do
      if ffmpeg -loglevel error -f x11grab -video_size 1366x716 \
        -i "${DISPLAY}.0+0,0" -frames:v 1 "$frame" -y \
        && python3 "$check" "$frame"; then
        ready=1
        break
      fi
      sleep 0.5
    done
    if [[ "$ready" != 1 ]]; then
      echo "Tauri window did not become render-ready" >&2
      cat "$log" >&2
      exit 1
    fi

    ffmpeg -loglevel error -f x11grab -video_size 1366x716 \
      -i "${DISPLAY}.0+0,0" -frames:v 1 "$out" -y
  ' _ "$BIN" "$log" "$out" "$frame" "$ROOT/scripts/check-frame.py"

  ffmpeg -loglevel error -i "$out" \
    -vf "crop=${SIDEBAR_WIDTH}:ih:0:0" -y "${out/dashboard-/sidebar-}"
}

capture_theme light "$OUT/dashboard-light.png"
capture_theme dark "$OUT/dashboard-dark.png"

python3 "$ROOT/scripts/validate-screenshots.py" \
  "$OUT" "${GITHUB_SHA:-local}" "${GITHUB_RUN_ID:-local}" "${GITHUB_RUN_ATTEMPT:-1}"
