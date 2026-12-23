"""The reinstall commands shown to users must install this project, not the upstream one."""

import pytest

from aro_cli.uninstall import _REINSTALL_HINT
from aro_cli.update_cmd_git import OFFICIAL_REPO_URL
from aro_cli.update_cmd_maint import _REINSTALL_ONE_LINER


@pytest.mark.parametrize("hints", [_REINSTALL_HINT, _REINSTALL_ONE_LINER])
def test_reinstall_hints_use_the_official_repo_installer(hints):
    repo = OFFICIAL_REPO_URL.removeprefix("https://github.com/").removesuffix(".git")
    for windows, command in hints.items():
        script = "install.ps1" if windows else "install.sh"
        assert f"https://raw.githubusercontent.com/{repo}/main/scripts/{script}" in command
