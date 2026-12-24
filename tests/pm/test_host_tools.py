"""Reuse of compatible tools the machine already has (pm/host_tools.py)."""

from __future__ import annotations

import os
import stat
from pathlib import Path

import pytest

import pm
from pm import host_tools, paths
from pm.install import check, ensure, is_installed
from pm.lock import Facts
from pm.store import current_target
from tests.pm.test_pm_authority import core_env, pm_env, served  # noqa: F401

posix_only = pytest.mark.platforms("posix")  # the fake tools are shell scripts


def _script(path: Path, body: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n" + body, encoding="utf-8")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return path


@pytest.fixture
def host_reuse(monkeypatch):
    monkeypatch.delenv("OLYQA_BUNDLED_TOOLS", raising=False)
    monkeypatch.delenv("HERMES_BUNDLED_TOOLS", raising=False)
    monkeypatch.delenv("CI", raising=False)


@pytest.fixture
def host_faketool(pm_env, host_reuse, tmp_path, monkeypatch):
    """A 'faketool' already on this machine, outside PM's store."""
    binary = tmp_path / "machine-bin" / "faketool"
    binary.parent.mkdir()
    binary.write_text("#!host", encoding="utf-8")
    monkeypatch.setitem(host_tools.RULES, "faketool",
                        lambda target: host_tools.HostTool(binary, "9.9", {}) if binary.is_file() else None)
    return binary


def _store_entries() -> list[str]:
    root = paths.store_root()
    return sorted(p.name for p in root.iterdir() if p.is_dir() and p.name.startswith("faketool-")) if root.is_dir() else []


def test_fresh_install_reuses_machine_tool_without_download(host_faketool, pm_env):
    ensure("faketool", explicit=True)

    fact = Facts(paths.facts_path()).get("faketool")
    assert fact == {"host": str(host_faketool), "version": "9.9", "target": current_target(), "env": {},
                    "stamp": host_tools.stamp(host_faketool)}
    assert _store_entries() == []
    assert is_installed("faketool") and check() == []
    installed = pm.installed_package("faketool")
    assert installed.binary == host_faketool and installed.version == "9.9"
    # No store path may ever point at the user's own files.
    assert Facts(paths.facts_path()).entries_in_use() == set()


def test_existing_pinned_install_never_switches_to_machine_tool(pm_env, host_reuse, tmp_path, monkeypatch):
    ensure("faketool", explicit=True)
    pinned = Facts(paths.facts_path()).get("faketool")
    probed = []
    monkeypatch.setitem(host_tools.RULES, "faketool", lambda target: probed.append(target))

    ensure("faketool", explicit=True)

    assert Facts(paths.facts_path()).get("faketool") == pinned
    assert probed == []


def test_machine_tool_removed_falls_back_to_pinned_download(host_faketool, pm_env):
    ensure("faketool", explicit=True)
    host_faketool.unlink()
    assert not is_installed("faketool")

    ensure("faketool", explicit=True)

    fact = Facts(paths.facts_path()).get("faketool")
    assert "host" not in fact and fact["entry"] in _store_entries()
    assert pm.installed_package("faketool").binary.read_bytes() == b"#!x"


def test_machine_tool_that_no_longer_qualifies_falls_back_to_pin(host_faketool, pm_env, monkeypatch):
    """A package manager replaced the binary in place with one below the floor."""
    ensure("faketool", explicit=True)
    monkeypatch.setitem(host_tools.RULES, "faketool", lambda target: None)

    ensure("faketool", explicit=True)

    fact = Facts(paths.facts_path()).get("faketool")
    assert "host" not in fact and fact["entry"] in _store_entries()


def test_machine_tool_upgraded_in_place_refreshes_version(host_faketool, pm_env, monkeypatch):
    ensure("faketool", explicit=True)
    monkeypatch.setitem(host_tools.RULES, "faketool",
                        lambda target: host_tools.HostTool(host_faketool, "10.1", {}))

    ensure("faketool", explicit=True)

    fact = Facts(paths.facts_path()).get("faketool")
    assert fact["host"] == str(host_faketool) and fact["version"] == "10.1"


@pytest.mark.parametrize("opt_out", ["OLYQA_BUNDLED_TOOLS", "CI"])
def test_opt_out_always_downloads_the_pin(host_faketool, pm_env, monkeypatch, opt_out):
    monkeypatch.setenv(opt_out, "1")

    ensure("faketool", explicit=True)

    assert "entry" in Facts(paths.facts_path()).get("faketool")


def test_opt_out_after_reuse_switches_back_to_the_pin(host_faketool, pm_env, monkeypatch):
    ensure("faketool", explicit=True)
    assert "host" in Facts(paths.facts_path()).get("faketool")
    monkeypatch.setenv("OLYQA_BUNDLED_TOOLS", "1")
    assert not is_installed("faketool")

    ensure("faketool", explicit=True)

    fact = Facts(paths.facts_path()).get("faketool")
    assert "host" not in fact and fact["entry"] in _store_entries()


def test_ci_blocks_new_reuse_but_keeps_recorded_tools(host_faketool, pm_env, monkeypatch):
    """OLYQA's own build children run with CI=1; they must still see this install's tools."""
    ensure("faketool", explicit=True)
    monkeypatch.setenv("CI", "1")
    assert is_installed("faketool")
    assert pm.installed_package("faketool").binary == host_faketool


def test_changed_machine_tool_is_checked_again(host_faketool, pm_env, monkeypatch):
    ensure("faketool", explicit=True)
    host_faketool.write_text("#!host-upgraded, longer", encoding="utf-8")
    assert not is_installed("faketool")  # file changed since it was checked

    ensure("faketool", explicit=True)  # still qualifies: recorded again, no download
    fact = Facts(paths.facts_path()).get("faketool")
    assert fact["host"] == str(host_faketool) and fact["stamp"] == host_tools.stamp(host_faketool)
    assert _store_entries() == []

    host_faketool.write_text("#!host-downgraded", encoding="utf-8")
    monkeypatch.setitem(host_tools.RULES, "faketool", lambda target: None)  # no longer qualifies
    ensure("faketool", explicit=True)
    assert "entry" in Facts(paths.facts_path()).get("faketool")


def test_cross_target_stage_never_uses_machine_tool(host_faketool, pm_env):
    from pm.install import stage_only

    entry = stage_only("faketool", "linux-arm64-bionic")
    assert (entry / "bin" / "faketool").read_bytes() == b"#!x"


def test_doctor_reports_machine_tool(host_faketool, pm_env, capsys):
    from pm.cli import cmd_doctor

    ensure("faketool", explicit=True)
    assert cmd_doctor(None) == 0
    assert f"faketool 9.9 (already on this machine: {host_faketool})" in capsys.readouterr().out


def test_doctor_requires_the_pin_after_opt_out(host_faketool, pm_env, monkeypatch, capsys):
    from pm.cli import cmd_doctor

    ensure("faketool", explicit=True)
    monkeypatch.setenv("OLYQA_BUNDLED_TOOLS", "1")
    cmd_doctor(None)
    out = capsys.readouterr().out
    assert "faketool: pinned tools required" in out and "already on this machine" not in out


def test_reused_tool_dir_goes_on_path(pm_env, host_reuse, tmp_path, monkeypatch):
    """A desktop or service launch can start with a reduced PATH; the recorded dir keeps the tool findable."""
    from pm.install import store_first_path

    binary = tmp_path / "opt-bin" / "faketool"
    binary.parent.mkdir()
    binary.write_text("#!host", encoding="utf-8")
    monkeypatch.setitem(host_tools.RULES, "faketool",
                        lambda target: host_tools.HostTool(binary, "9.9", host_tools._path_env(binary)))
    ensure("faketool", explicit=True)

    assert str(binary.parent) in store_first_path("/usr/bin").split(os.pathsep)


def test_system_bin_dirs_are_not_prepended():
    assert host_tools._path_env(Path("/usr/bin/ffmpeg")) == {}
    assert host_tools._path_env(Path("/opt/ff/bin/ffmpeg")) == {"PATH": [str(Path("/opt/ff/bin"))]}


def test_which_ignores_pm_store_copies(pm_env, host_reuse, monkeypatch):
    """activate() puts store dirs first on PATH; those are PM's own, never 'host'."""
    store_bin = paths.store_root() / "faketool-1.0-x" / "bin"
    store_bin.mkdir(parents=True)
    tool = store_bin / ("rg.exe" if os.name == "nt" else "rg")
    tool.write_text("x", encoding="utf-8")
    tool.chmod(0o755)
    monkeypatch.setenv("PATH", str(store_bin))
    assert host_tools._which("rg") is None


# --- per-tool rules --------------------------------------------------------

FFMPEG_OK = {
    "-version": "ffmpeg version 7.1.1 Copyright (c) 2000-2025",
    "-encoders": " A....D aac   AAC\n A....D libopus   Opus\n",
    "-muxers": "  E ipod iPod\n  E mp4  MP4\n  E ogg  Ogg\n  E s16le PCM\n  E wav  WAV\n",
    "-devices": " D  x11grab  X11\n D  avfoundation AVF\n  E audiotoolbox AT\n",
}


def _fake_ffmpeg(bindir: Path, answers: dict, ffprobe: bool = True) -> None:
    cases = "".join(f'  *{flag}*) printf "%s\\n" "{text}" ;;\n' for flag, text in answers.items())
    _script(bindir / "ffmpeg", f'case "$*" in\n{cases}  *) exit 1 ;;\nesac\n')
    if ffprobe:
        _script(bindir / "ffprobe", "exit 0\n")


@posix_only
@pytest.mark.parametrize("change, ok", [
    ({}, True),
    ({"-version": "ffmpeg version 5.1.6"}, False),
    ({"-version": "ffmpeg version N-118000-gdeadbeef"}, False),
    ({"-encoders": " A....D aac   AAC\n"}, False),
    ({"-muxers": "  E wav  WAV\n"}, False),
    ({"-muxers": "  E ogg  Ogg\n  E s16le PCM\n  E wav  WAV\n"}, False),  # no .m4a muxer
])
def test_ffmpeg_rule_needs_floor_and_features(tmp_path, monkeypatch, host_reuse, change, ok):
    bindir = tmp_path / "bin"
    _fake_ffmpeg(bindir, {**FFMPEG_OK, **change})
    monkeypatch.setenv("PATH", str(bindir))
    found = host_tools._ffmpeg("linux-x64")
    assert (found is not None) is ok
    if ok:
        assert found.binary == bindir / "ffmpeg" and found.version == "7.1.1"


@posix_only
def test_ffmpeg_rule_needs_platform_grab_device_and_ffprobe(tmp_path, monkeypatch, host_reuse):
    bindir = tmp_path / "bin"
    _fake_ffmpeg(bindir, {**FFMPEG_OK, "-devices": " D  avfoundation AVF\n  E audiotoolbox AT\n"})
    monkeypatch.setenv("PATH", str(bindir))
    assert host_tools._ffmpeg("linux-x64") is None  # no x11grab
    assert host_tools._ffmpeg("darwin-arm64") is not None
    (bindir / "ffprobe.exe").write_text("", encoding="utf-8")
    assert host_tools._ffmpeg("win32-x64") is None  # no gdigrab
    (bindir / "ffprobe").unlink()
    _fake_ffmpeg(bindir, FFMPEG_OK, ffprobe=False)
    assert host_tools._ffmpeg("linux-x64") is None  # Linux pin ships ffprobe
    assert host_tools._ffmpeg("darwin-arm64") is not None  # macOS pin never did


@posix_only
@pytest.mark.parametrize("output, ok", [("ripgrep 14.1.0", True), ("ripgrep 13.0.0", False), ("", False)])
def test_ripgrep_rule_floor(tmp_path, monkeypatch, host_reuse, output, ok):
    bindir = tmp_path / "bin"
    _script(bindir / "rg", f'echo "{output}"\n')
    monkeypatch.setenv("PATH", str(bindir))
    assert (host_tools._ripgrep("linux-x64") is not None) is ok


def test_git_rule_is_windows_only(host_reuse):
    assert host_tools._git("linux-x64") is None
    assert host_tools._git("darwin-arm64") is None


def test_git_for_windows_root_needs_bash_layout(tmp_path):
    root = tmp_path / "Git"
    (root / "cmd").mkdir(parents=True)
    (root / "cmd" / "git.exe").write_text("x", encoding="utf-8")
    (root / "mingw64" / "bin").mkdir(parents=True)
    (root / "mingw64" / "bin" / "git.exe").write_text("x", encoding="utf-8")
    assert host_tools.git_for_windows_root(root / "cmd" / "git.exe") is None  # no usr/bin/bash.exe
    (root / "usr" / "bin").mkdir(parents=True)
    (root / "usr" / "bin" / "bash.exe").write_text("x", encoding="utf-8")
    assert host_tools.git_for_windows_root(root / "cmd" / "git.exe") == root
    assert host_tools.git_for_windows_root(root / "mingw64" / "bin" / "git.exe") == root


def test_engines_mirror_package_json():
    import json

    engines = json.loads((paths.repo_root() / "package.json").read_text(encoding="utf-8-sig"))["engines"]
    assert engines == {"node": host_tools.NODE_ENGINES, "npm": host_tools.NPM_ENGINES}


@pytest.mark.parametrize("version, ok", [
    ((22, 22), True), ((22, 21), False), ((23, 5), False), ((24, 11), True), ((24, 10), False),
    ((25, 9), False), ((26, 0), True), ((27, 1), True), ((20, 18), False),
])
def test_node_engines(version, ok):
    assert host_tools.node_engines_ok(*version) is ok


@pytest.mark.parametrize("version, ok", [((10, 9), True), ((11, 9), True), ((11, 10), False),
                                         ((11, 16), False), ((11, 17), True), ((12, 0), True)])
def test_npm_engines(version, ok):
    assert host_tools.npm_engines_ok(*version) is ok


def _fake_node(bindir: Path, node_version: str, npm_version: str | None, bundled_cli: bool = True) -> None:
    _script(bindir / "node", f'echo "v{node_version}"\n')
    if npm_version is not None:
        _script(bindir / "npm", f'echo "{npm_version}"\n')
    if bundled_cli:
        cli = bindir.parent / "lib" / "node_modules" / "npm" / "bin" / "npm-cli.js"
        cli.parent.mkdir(parents=True, exist_ok=True)
        cli.write_text("// npm", encoding="utf-8")


@posix_only
@pytest.mark.parametrize("node_version, npm_version, ok", [
    ("24.12.0", "11.6.2", True),
    ("22.22.1", "10.9.4", True),
    ("22.12.0", "10.9.0", False),   # below engines
    ("24.12.0", "11.12.0", False),  # npm in the excluded band
    ("24.12.0", None, False),       # no npm beside node
    ("24.11.0-rc.1", "11.6.2", False),  # prerelease is outside ^24.11.0
    ("24.12.0", "11.17.0-pre.0", False),
])
def test_node_rule_needs_engines_and_npm_beside_it(tmp_path, monkeypatch, host_reuse,
                                                   node_version, npm_version, ok):
    bindir = tmp_path / "nvm" / "bin"
    _fake_node(bindir, node_version, npm_version)
    monkeypatch.setenv("PATH", str(bindir))
    found = host_tools._node("linux-x64")
    assert (found is not None) is ok
    if ok:
        assert found.version == node_version and found.env == {"PATH": [str(bindir)]}


@posix_only
def test_npm_rule_only_beside_recorded_host_node(pm_env, tmp_path, monkeypatch, host_reuse):
    bindir = tmp_path / "nvm" / "bin"
    _fake_node(bindir, "24.12.0", "11.6.2")
    monkeypatch.setenv("PATH", str(bindir))
    assert host_tools._npm("linux-x64") is None  # PM's node is not this host node
    Facts(paths.facts_path()).record_host("node", binary=bindir / "node", host_version="24.12.0",
                                          env={}, target="linux-x64")
    assert host_tools._npm("linux-x64").binary == bindir / "npm"


@posix_only
def test_node_without_bundled_npm_cli_keeps_the_pin(tmp_path, monkeypatch, host_reuse):
    """A distro node whose npm lives elsewhere could not stage PM's pinned npm later."""
    bindir = tmp_path / "usr" / "bin"
    _fake_node(bindir, "24.12.0", "11.6.2", bundled_cli=False)
    monkeypatch.setenv("PATH", str(bindir))
    assert host_tools._node_pair("linux-x64") is None


def test_ci_still_confirms_recorded_tools_on_explicit_install(host_faketool, pm_env, monkeypatch):
    ensure("faketool", explicit=True)
    monkeypatch.setenv("CI", "1")
    ensure("faketool", explicit=True)
    assert "host" in Facts(paths.facts_path()).get("faketool")
    assert _store_entries() == []


def test_unstamped_host_fact_is_rechecked(tmp_path, host_reuse):
    binary = tmp_path / "rg"
    binary.write_text("#!host", encoding="utf-8")
    fact = {"host": str(binary), "version": "14.1.0", "target": "linux-x64", "env": {}}
    assert host_tools.still_usable(fact, "linux-x64") is False  # an older PM wrote it
    fact["stamp"] = host_tools.stamp(binary)
    assert host_tools.still_usable(fact, "linux-x64") is True


@posix_only
def test_host_npm_falls_with_its_host_node(pm_env, tmp_path, host_reuse):
    bindir = tmp_path / "nvm" / "bin"
    _fake_node(bindir, "24.12.0", "11.6.2")
    facts = Facts(paths.facts_path())
    facts.record_host("npm", binary=bindir / "npm", host_version="11.6.2", env={}, target="linux-x64")
    npm_fact = facts.get("npm")
    assert host_tools.still_usable(npm_fact, "linux-x64") is False  # node is not the host node
    facts.record_host("node", binary=bindir / "node", host_version="24.12.0", env={}, target="linux-x64")
    assert host_tools.still_usable(npm_fact, "linux-x64") is True
    _script(bindir / "node", 'echo "v20.0.0"\n')  # node swapped in place; npm script unchanged
    assert host_tools.still_usable(npm_fact, "linux-x64") is False


def test_probe_skips_unlisted_packages_and_other_targets(host_reuse):
    assert host_tools.probe("uv", current_target()) is None
    assert host_tools.probe("python", current_target()) is None
    assert host_tools.probe("ripgrep", "linux-arm64-bionic" if current_target() != "linux-arm64-bionic"
                            else "linux-x64") is None


def test_node_is_never_reused_on_windows(host_reuse):
    assert host_tools.probe("node", "win32-x64") is None
    assert host_tools._node_pair("win32-x64") is None
