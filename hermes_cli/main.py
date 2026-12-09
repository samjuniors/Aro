"""Compatibility entry point for hermes_cli.main, for launchers that run this file by path."""
try:
    import hermes_bootstrap  # noqa: F401  # must run before any application import, as in aro_cli/main.py
except ModuleNotFoundError as exc:
    if exc.name != "hermes_bootstrap":
        raise
from aro_cli.main import main

if __name__ == "__main__":
    main()
