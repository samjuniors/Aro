"""`olyqa connectors`: the terminal's connect and remove flows over the account connector backend."""

from __future__ import annotations

from argparse import Namespace

from aro_cli import connectors_cli
from tools.connectors import account
from tools.connectors.contract import TargetState
from tools.connectors.operation import ConnectionOperation, Target


def test_connect_opens_each_link_once_and_succeeds_when_connected(monkeypatch):
    operation = ConnectionOperation([Target("gmail", "connector", "connect")])
    start = account.AccountOperationStart(operation=operation, started=False)
    monkeypatch.setattr(account, "find_or_start_operation", lambda names, **_: start)
    target = operation.targets[0]
    target.state, target.connect_url = TargetState.initiated, "https://example.test/oauth"
    opened, polls = [], []

    def sleep(_seconds):
        polls.append(1)
        target.state = TargetState.connected  # the browser flow finishes between polls

    code = connectors_cli.cmd_connect(
        Namespace(names=["gmail"], reconnect=False, no_browser=False),
        available=lambda: True, open_url=opened.append, sleep=sleep)

    assert code == 0
    assert opened == ["https://example.test/oauth"]
    assert polls == [1]


def test_remove_without_confirmation_deletes_nothing():
    deleted = []

    class Client:
        def delete_account(self, connection_id):
            deleted.append(connection_id)
            return {"connector": "gmail", "connectionId": connection_id}

    code = connectors_cli.cmd_remove(
        Namespace(connection_id="conn_1", yes=False),
        available=lambda: True, client_factory=Client, confirm=lambda _prompt: "n")

    assert code == 1
    assert deleted == []


class _Gateway:
    """Only the network transport is faked: the real account operation, mint and watcher run on it."""

    def __init__(self, connected=()):
        self.connected, self.mints, self.reads = set(connected), [], []

    def list_connectors(self, *, timeout=None):
        return [{"connector": s, "enabled": True, "connected": s in self.connected} for s in ("gmail", "notion")]

    def connections(self, connectors, *, reinitiate=False, **_):
        self.mints.append((tuple(connectors), reinitiate))
        return {"results": [{"connector": s, "status": "initiated", "connection_id": f"ca_{s}",
                             "connect_url": f"https://connect.example/{s}"} for s in connectors]}

    def account_status(self, connection_id, *, timeout=None):
        self.reads.append(connection_id)
        slug = connection_id.removeprefix("ca_")
        return {"connectionId": connection_id, "connector": slug, "status": "active", "label": slug,
                "active": True, "statusReason": ""}


def _real_path(monkeypatch, gateway):
    from tools.connectors import live, managed

    live.reset_for_tests()
    monkeypatch.setattr("tools.connectors.gateway.client.ConnectorClient", lambda: gateway)
    monkeypatch.setattr(managed, "WATCH_TICK_SECONDS", 0.05)


def test_connect_runs_the_real_account_operation_to_connected(monkeypatch):
    gateway, opened = _Gateway(), []
    _real_path(monkeypatch, gateway)

    code = connectors_cli.cmd_connect(
        Namespace(names=["gmail"], reconnect=False, no_browser=False),
        available=lambda: True, open_url=opened.append, sleep=lambda _s: __import__("time").sleep(0.02))

    assert code == 0
    assert gateway.mints == [(("gmail",), False)]
    assert opened == ["https://connect.example/gmail"]
    assert gateway.reads and set(gateway.reads) == {"ca_gmail"}


def test_reconnect_repairs_only_broken_connections(monkeypatch):
    """--reconnect re-mints a connector that is not connected and leaves a working one alone, as the desktop does."""
    gateway, opened = _Gateway(connected={"gmail"}), []
    _real_path(monkeypatch, gateway)

    code = connectors_cli.cmd_connect(
        Namespace(names=["gmail", "notion"], reconnect=True, no_browser=False),
        available=lambda: True, open_url=opened.append, sleep=lambda _s: __import__("time").sleep(0.02))

    assert code == 0
    assert gateway.mints == [(("notion",), True)]
    assert opened == ["https://connect.example/notion"]


def test_connect_reissues_a_stale_link_in_an_open_operation(monkeypatch):
    """An expired link in a still-open operation gets a fresh one instead of failing, as on the desktop."""
    from tools.connectors import run

    operation = ConnectionOperation([Target("gmail", "connector", "connect")])
    target = operation.targets[0]
    target.state = TargetState.expired
    monkeypatch.setattr(account, "find_or_start_operation",
                        lambda names, **_: account.AccountOperationStart(operation=operation, started=False))
    reissued = []

    def fake_reissue(op, names):
        reissued.append(list(names))
        target.state, target.connect_url = TargetState.initiated, "https://example.test/fresh"

    monkeypatch.setattr(run, "reissue", fake_reissue)
    opened = []

    def sleep(_seconds):
        target.state = TargetState.connected

    code = connectors_cli.cmd_connect(
        Namespace(names=["gmail"], reconnect=False, no_browser=False),
        available=lambda: True, open_url=opened.append, sleep=sleep)

    assert code == 0
    assert reissued == [["gmail"]]
    assert opened == ["https://example.test/fresh"]


def test_connect_keeps_waiting_when_preparation_outlasts_the_first_wait(monkeypatch):
    """A slow list-then-mint must not end the command before the link exists."""
    operation = ConnectionOperation([])
    start = account.AccountOperationStart(operation=operation, started=True)
    monkeypatch.setattr(account, "find_or_start_operation", lambda names, **_: start)
    monkeypatch.setattr(account, "wait_for_prepare", lambda _start: False)
    opened, polls = [], []

    def sleep(_seconds):
        polls.append(1)
        if len(polls) == 2:  # preparation lands late
            target = Target("gmail", "connector", "connect")
            target.state, target.connect_url = TargetState.initiated, "https://example.test/late"
            operation.targets.append(target)
            start.done.set()
        elif len(polls) == 3:
            operation.targets[0].state = TargetState.connected

    code = connectors_cli.cmd_connect(
        Namespace(names=["gmail"], reconnect=False, no_browser=False),
        available=lambda: True, open_url=opened.append, sleep=sleep)

    assert code == 0
    assert opened == ["https://example.test/late"]
