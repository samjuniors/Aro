#!/usr/bin/env bash
# ============================================================================
# OLYQA Setup Script (delegates to setup-aro.sh, which keeps its name so
# existing checkouts, tests and mirrors keep working)
# ============================================================================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$SCRIPT_DIR/setup-aro.sh" "$@"
