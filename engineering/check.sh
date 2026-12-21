#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --experimental-vm-modules --test "evidence-review/*.test.mjs" "tools/*.test.mjs"
