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
