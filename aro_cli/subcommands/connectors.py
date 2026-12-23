"""``olyqa connectors`` subcommand parser."""

from __future__ import annotations


def build_connectors_parser(subparsers) -> None:
    """Attach the ``connectors`` subcommand to ``subparsers``."""
    parser = subparsers.add_parser(
        "connectors", help="List, connect and remove Nous connector accounts (mail, calendar and other apps)",
        description="Manage the apps your Nous account connects to OLYQA, the same connectors the desktop "
            "app's Capabilities page manages. Needs a Nous account sign-in.")
    sub = parser.add_subparsers(dest="connectors_action")
    sub.add_parser("list", help="List the connectors offered to this account and whether each is connected")
    accounts = sub.add_parser("accounts", help="List connected accounts and their ids")
    accounts.add_argument("connector", nargs="?", default=None, help="Only this connector")
    connect = sub.add_parser("connect", help="Connect one or more connectors in the browser")
    connect.add_argument("names", nargs="+", help="Connector names, as shown by `olyqa connectors list`")
    connect.add_argument("--reconnect", action="store_true", help="Repair connections that stopped working; working ones are left as they are")
    connect.add_argument("--no-browser", action="store_true", help="Print the link instead of opening the browser")
    remove = sub.add_parser("remove", help="Remove a connected account")
    remove.add_argument("connection_id", help="Account id, as shown by `olyqa connectors accounts`")
    remove.add_argument("-y", "--yes", action="store_true", help="Do not ask for confirmation")

    def _dispatch(args):  # noqa: ANN001
        from aro_cli import connectors_cli
        return connectors_cli.dispatch(args)

    parser.set_defaults(func=_dispatch)
