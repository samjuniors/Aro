"""``olyqa connectors``: list, connect and remove Nous connector accounts from the terminal.

The desktop app manages connectors through ``tui_gateway``'s account-owned RPCs; this is the same
backend (``tools.connectors``), called in-process so terminal users have the same controls.
"""

from __future__ import annotations

import sys
import time
import webbrowser
from typing import Callable, Optional

_CONNECT_TIMEOUT_SECONDS = 600.0
_POLL_SECONDS = 2.0


def _unavailable() -> int:
    print("Connectors are not available. Sign in with a Nous account (`olyqa auth`) first.", file=sys.stderr)
    return 1


def cmd_list(args, *, available: Optional[Callable[[], bool]] = None, client_factory: Optional[Callable] = None) -> int:  # noqa: ANN001
    from tools.connectors import connectors_available
    from tools.connectors.managed import managed_client

    if not (available or connectors_available)():
        return _unavailable()
    rows = (client_factory or managed_client)().list_connectors()
    if not rows:
        print("No connectors are offered for this account.")
        return 0
    width = max(len(str(row.get("connector", ""))) for row in rows)
    for row in sorted(rows, key=lambda r: str(r.get("connector", ""))):
        status = "connected" if row.get("connected") else "not connected"
        if row.get("enabled") is False:
            status += ", turned off"
        print(f"{str(row.get('connector', '')).ljust(width)}  {status}")
    return 0


def cmd_accounts(args, *, available: Optional[Callable[[], bool]] = None, client_factory: Optional[Callable] = None) -> int:  # noqa: ANN001
    from tools.connectors import connectors_available
    from tools.connectors.portal.client import PortalConnectorClient

    if not (available or connectors_available)():
        return _unavailable()
    accounts = (client_factory or PortalConnectorClient)().list_accounts()
    accounts = [a for a in accounts if not args.connector or a.get("connector") == args.connector]
    if not accounts:
        print("No connected accounts.")
        return 0
    for a in accounts:
        active = " (active)" if a.get("active") else ""
        print(f"{a.get('connector')}  {a.get('label')}{active}  {a.get('status')}  id={a.get('connectionId')}")
    return 0


def _target_line(target) -> str:  # noqa: ANN001
    return f"{target.name}: {target.state.value}" + (f" ({target.detail})" if target.detail else "")


def cmd_connect(args, *, available: Optional[Callable[[], bool]] = None, open_url: Optional[Callable[[str], bool]] = None,
                sleep: Callable[[float], None] = time.sleep, clock: Callable[[], float] = time.monotonic) -> int:  # noqa: ANN001
    from tools.connectors import account, connectors_available
    from tools.connectors.contract import TargetState

    if not (available or connectors_available)():
        return _unavailable()
    names = [name.strip() for name in args.names if name.strip()]
    start = account.find_or_start_operation(names, action="reconnect" if args.reconnect else "connect",
                                            profile_home=None)
    operation = start.operation
    try:
        if start.started:
            # Preparation (list, then mint) can outlast this wait; the loop below keeps polling until it lands.
            account.wait_for_prepare(start)
        elif any(t is not None and t.state in (TargetState.failed, TargetState.expired)
                 for t in (operation.target(name) for name in names)):
            # A stale link in a still-open operation gets a fresh one, as the desktop does.
            from tools.connectors.run import reissue

            reason = reissue(operation, names)
            if reason is not None:
                print(f"Could not get a new link ({reason.replace('_', ' ')}). Try again.", file=sys.stderr)
                return 1
        opened: set[str] = set()
        deadline = clock() + _CONNECT_TIMEOUT_SECONDS
        while True:
            if start.failed:
                print("Connector request failed. Try again.", file=sys.stderr)
                return 1
            targets = [t for t in (operation.target(name) for name in names) if t is not None]
            if not targets:
                if start.started and not start.done.is_set() and clock() < deadline:
                    sleep(_POLL_SECONDS)
                    continue
                print("The connector service returned no connection for those names.", file=sys.stderr)
                return 1
            for target in targets:
                if target.connect_url and target.name not in opened:
                    opened.add(target.name)
                    print(f"Open this link to connect {target.name}:\n  {target.connect_url}")
                    if not args.no_browser:
                        (open_url or webbrowser.open)(target.connect_url)
            if all(target.resolved for target in targets):
                break
            if clock() >= deadline:
                print("Still waiting after 10 minutes; run the command again to check.", file=sys.stderr)
                return 1
            sleep(_POLL_SECONDS)
        for target in targets:
            print(_target_line(target))
        return 0 if all(t.state.value == "connected" for t in targets) else 1
    except KeyboardInterrupt:
        print("\nStopped waiting. The connection may still finish in the browser.")
        return 130


def cmd_remove(args, *, available: Optional[Callable[[], bool]] = None, client_factory: Optional[Callable] = None,
               confirm: Optional[Callable[[str], str]] = None) -> int:  # noqa: ANN001
    from tools.connectors import connectors_available
    from tools.connectors.portal.client import PortalConnectorClient

    if not (available or connectors_available)():
        return _unavailable()
    if not args.yes:
        answer = (confirm or input)(f"Remove connector account {args.connection_id}? [y/N] ")
        if answer.strip().lower() not in ("y", "yes"):
            print("Not removed.")
            return 1
    removed = (client_factory or PortalConnectorClient)().delete_account(args.connection_id)
    print(f"Removed {removed.get('connector')} account {removed.get('connectionId')}.")
    return 0


def dispatch(args) -> int:  # noqa: ANN001
    from tools.connectors.gateway.errors import ToolGatewayError

    handler = {"list": cmd_list, "accounts": cmd_accounts, "connect": cmd_connect,
               "remove": cmd_remove}.get(getattr(args, "connectors_action", None) or "list")
    try:
        return handler(args)
    except ValueError as exc:
        print(f"Invalid connector request: {exc}", file=sys.stderr)
        return 2
    except ToolGatewayError as exc:
        print(f"Connector service error: {getattr(exc, 'code', '') or exc}", file=sys.stderr)
        return 1
