"""Compatibility entry point for hermes_cli.main."""

try:
    import hermes_bootstrap  # noqa: F401
except ModuleNotFoundError as exc:
    if exc.name != "hermes_bootstrap":
        raise  # the bootstrap exists but cannot load: skipping it would skip PM activation

from aro_cli.main import main

if __name__ == "__main__":
    main()
