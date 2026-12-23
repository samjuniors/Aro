"""The user-facing command is `olyqa`; self-termination guards must cover it like `hermes`."""
import pytest

from cron.lifecycle_guard import contains_gateway_lifecycle_command
from tools.approval_detection import detect_dangerous_command


@pytest.mark.parametrize("command", [
    "olyqa gateway restart", "aro.exe gateway stop", "olyqa -p default gateway restart",
    "pkill -f 'olyqa gateway'",
])
def test_cron_guard_blocks_aro_gateway_lifecycle(command):
    assert contains_gateway_lifecycle_command(command)


def test_cron_guard_allows_aro_gateway_status():
    assert not contains_gateway_lifecycle_command("olyqa gateway status")


@pytest.mark.parametrize("command", ["olyqa gateway stop", "olyqa update", "pkill aro"])
def test_approval_flags_aro_self_termination(command):
    assert detect_dangerous_command(command)[0]


def test_approval_allows_plain_aro_status():
    assert not detect_dangerous_command("olyqa status")[0]
