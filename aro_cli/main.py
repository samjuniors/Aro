#!/usr/bin/env python3
"""Aro CLI - Main entry point.

Usage:
    aro                     # Interactive chat (default)
    aro chat / gateway / setup / status / cron / doctor / update / ...
    aro --version           # Show version and update status
    aro <cmd> --help        # Per-command help
"""

import sys
from hermes_cli.main import main

if __name__ == "__main__":
    main()
