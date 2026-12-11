"""Acceptance test: Aro direct stdio agent worker runs without Hermes Gateway or Nous account.

Spawns `python -u -m tui_gateway.entry` directly over stdin/stdout pipes against isolated
temporary HERMES_HOME directories with ARO_OPTIONAL_GATEWAYS=1 and verifies:
1. Worker emits `gateway.ready` without HTTP/WebSocket server or Hermes Gateway.
2. Real JSON-RPC 2.0 requests (`session.list`, `config.get`, `setup.status`) succeed.
3. Two independent profile homes (A and B) stay strictly isolated.
4. Worker shuts down cleanly when stdin closes.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest


def _read_until(proc: subprocess.Popen, predicate, timeout_s: float = 25.0):
    deadline = time.monotonic() + timeout_s
    matched = None
    seen: list[dict] = []

    def _reader():
        nonlocal matched
        assert proc.stdout is not None
        for raw in proc.stdout:
            line = raw.strip()
            if not line:
                continue
            try:
                frame = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(frame, dict):
                seen.append(frame)
                if predicate(frame):
                    matched = frame
                    return

    thread = threading.Thread(target=_reader, daemon=True)
    thread.start()
    thread.join(timeout=max(0.1, deadline - time.monotonic()))
    return matched, seen


def test_aro_direct_stdio_worker_boots_and_answers_rpc_without_gateway(tmp_path: Path):
    repo_root = Path(__file__).resolve().parents[2]
    hermes_home = tmp_path / "aro-home"
    hermes_home.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env.update({
        "HERMES_HOME": str(hermes_home),
        "ARO_OPTIONAL_GATEWAYS": "1",
        "ARO_OPTIONAL_REMOTE_GATEWAY": "1",
        "ARO_OPTIONAL_MESSAGING_GATEWAYS": "1",
        "HERMES_DESKTOP": "1",
        "PYTHONUNBUFFERED": "1",
        "PYTHONIOENCODING": "utf-8",
        "PYTHONPATH": str(repo_root),
    })

    proc = subprocess.Popen(
        [sys.executable, "-u", "-m", "tui_gateway.entry"],
        cwd=str(repo_root),
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    try:
        ready, seen = _read_until(
            proc,
            lambda f: f.get("method") == "event"
            and isinstance(f.get("params"), dict)
            and f["params"].get("type") == "gateway.ready",
            timeout_s=25.0,
        )
        assert ready is not None, f"Worker did not emit gateway.ready. Seen: {seen}"

        assert proc.stdin is not None
        proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 1, "method": "session.list", "params": {}}) + "\n")
        proc.stdin.flush()

        resp, _ = _read_until(proc, lambda f: f.get("id") == 1, timeout_s=15.0)
        assert resp is not None, "Did not receive JSON-RPC response for session.list"
        assert "result" in resp, f"Expected result envelope, got: {resp}"

        proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 2, "method": "config.get", "params": {"key": "profile"}}) + "\n")
        proc.stdin.flush()

        cfg_resp, _ = _read_until(proc, lambda f: f.get("id") == 2, timeout_s=15.0)
        assert cfg_resp is not None, "Did not receive JSON-RPC response for config.get"
        assert "result" in cfg_resp, f"Expected config result, got: {cfg_resp}"
        assert Path(cfg_resp["result"]["home"]).resolve() == hermes_home.resolve()

        proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 3, "method": "setup.status", "params": {}}) + "\n")
        proc.stdin.flush()

        setup_resp, _ = _read_until(proc, lambda f: f.get("id") == 3, timeout_s=15.0)
        assert setup_resp is not None, "Did not receive JSON-RPC response for setup.status"
        assert "result" in setup_resp, f"Expected setup.status result, got: {setup_resp}"

        # Clean shutdown on stdin EOF.
        proc.stdin.close()
        exit_code = proc.wait(timeout=15)
        assert exit_code == 0, f"Expected clean exit 0 on stdin EOF, got {exit_code}"
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)


def test_aro_direct_stdio_two_profiles_remain_isolated(tmp_path: Path):
    repo_root = Path(__file__).resolve().parents[2]
    home_a = tmp_path / "profile-a"
    home_b = tmp_path / "profile-b"
    home_a.mkdir(parents=True, exist_ok=True)
    home_b.mkdir(parents=True, exist_ok=True)

    (home_a / ".env").write_text("OPENAI_API_KEY=sk-profile-a-only\n", encoding="utf-8")
    (home_b / ".env").write_text("ANTHROPIC_API_KEY=sk-profile-b-only\n", encoding="utf-8")

    def _probe_home(home: Path) -> Path:
        env = {k: v for k, v in os.environ.items() if k not in {"OPENAI_API_KEY", "ANTHROPIC_API_KEY", "HERMES_PROFILE"}}
        env.update({
            "HERMES_HOME": str(home),
            "ARO_OPTIONAL_GATEWAYS": "1",
            "ARO_OPTIONAL_REMOTE_GATEWAY": "1",
            "ARO_OPTIONAL_MESSAGING_GATEWAYS": "1",
            "HERMES_DESKTOP": "1",
            "PYTHONUNBUFFERED": "1",
            "PYTHONIOENCODING": "utf-8",
            "PYTHONPATH": str(repo_root),
        })
        proc = subprocess.Popen(
            [sys.executable, "-u", "-m", "tui_gateway.entry"],
            cwd=str(repo_root),
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        try:
            ready, seen = _read_until(
                proc,
                lambda f: f.get("method") == "event"
                and isinstance(f.get("params"), dict)
                and f["params"].get("type") == "gateway.ready",
                timeout_s=25.0,
            )
            assert ready is not None, f"Worker for {home} failed to emit gateway.ready: {seen}"
            assert proc.stdin is not None
            proc.stdin.write(json.dumps({"jsonrpc": "2.0", "id": 1, "method": "config.get", "params": {"key": "profile"}}) + "\n")
            proc.stdin.flush()
            resp, _ = _read_until(proc, lambda f: f.get("id") == 1, timeout_s=15.0)
            assert resp is not None and "result" in resp, f"Expected profile result, got {resp}"
            resolved_home = Path(resp["result"]["home"]).resolve()
            proc.stdin.close()
            assert proc.wait(timeout=15) == 0
            return resolved_home
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=5)

    assert _probe_home(home_a) == home_a.resolve()
    assert _probe_home(home_b) == home_b.resolve()
    assert _probe_home(home_a) == home_a.resolve()


def test_aro_direct_stdio_native_skills_hub_read_contract_without_gateway(tmp_path: Path):
    """Real worker RPC contract for bundled catalog; no HTTP backend or Nous auth."""
    repo_root = Path(__file__).resolve().parents[2]
    home = tmp_path / "aro-native-skills"
    home.mkdir()

    env = {k: v for k, v in os.environ.items() if k not in {
        "ARO_SKILLS_INDEX_URL", "HERMES_SKILLS_INDEX_URL", "NOUS_API_KEY", "NOUS_AUTH_TOKEN",
    }}
    env.update({
        "HERMES_HOME": str(home),
        "ARO_OPTIONAL_GATEWAYS": "1",
        "ARO_OPTIONAL_REMOTE_GATEWAY": "1",
        "ARO_OPTIONAL_MESSAGING_GATEWAYS": "1",
        "HERMES_DESKTOP": "1",
        "PYTHONUNBUFFERED": "1",
        "PYTHONIOENCODING": "utf-8",
        "PYTHONPATH": str(repo_root),
    })
    proc = subprocess.Popen(
        [sys.executable, "-u", "-m", "tui_gateway.entry"],
        cwd=str(repo_root),
        env=env,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        text=True, encoding="utf-8", errors="replace",
    )
    try:
        ready, seen = _read_until(
            proc,
            lambda f: f.get("method") == "event" and
                isinstance(f.get("params"), dict) and
                f["params"].get("type") == "gateway.ready",
            timeout_s=25,
        )
        assert ready is not None, f"Worker did not start: {seen}"
        assert proc.stdin is not None
        proc.stdin.write(json.dumps({
            "jsonrpc": "2.0", "id": 100,
            "method": "desktop.skills.hub.official",
            "params": {},
        }) + "\n")
        proc.stdin.flush()
        reply, seen = _read_until(proc, lambda f: f.get("id") == 100, timeout_s=15)
        assert reply is not None, f"No native skills response: {seen}"
        assert "error" not in reply, f"Native skills RPC failed: {reply}"
        assert isinstance(reply["result"]["skills"], list)
        for skill in reply["result"]["skills"]:
            assert isinstance(skill["identifier"], str)
            assert isinstance(skill["installed"], bool)

        proc.stdin.close()
        assert proc.wait(timeout=15) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)


def test_aro_direct_stdio_worker_exits_cleanly_on_eof_even_with_slow_pool_work(tmp_path: Path):
    """Issue #81: stdin EOF must not wait on in-flight background pool/readiness threads."""
    repo_root = Path(__file__).resolve().parents[2]
    home = tmp_path / "aro-eof-pool"
    home.mkdir()

    env = os.environ.copy()
    env.update({
        "HERMES_HOME": str(home),
        "ARO_OPTIONAL_GATEWAYS": "1",
        "ARO_OPTIONAL_REMOTE_GATEWAY": "1",
        "ARO_OPTIONAL_MESSAGING_GATEWAYS": "1",
        "HERMES_DESKTOP": "1",
        "PYTHONUNBUFFERED": "1",
        "PYTHONIOENCODING": "utf-8",
        "PYTHONPATH": str(repo_root),
    })

    # Submit a slow task onto both _pool and _readiness_pool before running entry.main(),
    # mirroring an in-flight setup/RPC probe when the parent closes stdin.
    script = (
        "import time, tui_gateway.entry as e, tui_gateway.server as s, tui_gateway.methods_config as mc; "
        "s._pool.submit(time.sleep, 30); "
        "mc._readiness_pool.submit(time.sleep, 30); "
        "e.main(); e._finalize_process_shutdown()"
    )
    proc = subprocess.Popen(
        [sys.executable, "-u", "-c", script],
        cwd=str(repo_root),
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    try:
        ready, seen = _read_until(
            proc,
            lambda f: f.get("method") == "event"
            and isinstance(f.get("params"), dict)
            and f["params"].get("type") == "gateway.ready",
            timeout_s=25.0,
        )
        assert ready is not None, f"Worker did not emit gateway.ready: {seen}"
        assert proc.stdin is not None
        proc.stdin.close()
        exit_code = proc.wait(timeout=5)
        assert exit_code == 0, f"Expected clean exit 0 on stdin EOF with active pools, got {exit_code}"
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)
