#!/usr/bin/env bash
# ============================================================================
# Hermes Agent Setup Script (delegates to setup-aro.sh)
# ============================================================================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/setup-aro.sh" "$@"
