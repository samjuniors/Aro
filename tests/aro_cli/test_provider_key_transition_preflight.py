"""SEC-01 fail-closed process-ownership preflight, census, and legacy quiescence tests."""

from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys
import textwrap
import time

import psutil
import pytest

from aro_cli.profile_lease import (
    ProfileLeaseError,
    canonical_profile_identity,
    verify_process_lease_claim,
)
from aro_cli.provider_key_legacy_policy import OPENAI_SLOT, is_provider_key_runtime_path
from aro_cli.provider_key_migration import migrate_legacy_provider_keys_exclusive
from aro_cli.provider_key_transition_preflight import (
    OwnedWorkerHandle,
    TransitionPreflightBlocked,
    exclusive_profile_transition,
    preflight_profile_transition,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


class _FakeProc:
    def __init__(
        self,
        *,
        pid: int,
        create_time: float = 1000.0,
        exe: str | Exception = "",
        cmdline: list[str] | Exception = (),
        environ: dict[str, str] | Exception = None,
        ppid: int = 1,
        name: str = "proc.exe",
    ):
        self.pid = pid
        self._create_time = create_time
        self._exe = exe
        self._cmdline = list(cmdline) if isinstance(cmdline, (list, tuple)) else cmdline
        self._environ = {} if environ is None else environ
        self._ppid = ppid
        self._name = name

    def create_time(self):
        if isinstance(self._create_time, BaseException):
            raise self._create_time
        return self._create_time

    def exe(self):
        if isinstance(self._exe, BaseException):
            raise self._exe
        return self._exe

    def cmdline(self):
        if isinstance(self._cmdline, BaseException):
            raise self._cmdline
        return list(self._cmdline)

    def environ(self):
        if isinstance(self._environ, BaseException):
            raise self._environ
        return dict(self._environ)

    def ppid(self):
        return self._ppid

    def name(self):
        return self._name


def _spawn_worker_process(
    home: Path,
    *,
    use_bootstrap: bool,
    acquire_lease: bool,
    proto_override: str | None = None,
    extra_args: list[str] | None = None,
) -> subprocess.Popen[str]:
    code = textwrap.dedent(
        """
        import os, sys
        use_bootstrap = sys.argv[1] == "1"
        acquire_lease = sys.argv[2] == "1"
        home = sys.argv[3]
        if use_bootstrap:
            import aro_bootstrap  # noqa: F401
        if acquire_lease:
            from aro_cli.profile_lease import acquire_profile_reader_lease, release_profile_reader_lease
            acquire_profile_reader_lease(home, ensure_dir=False)
        print("READY", flush=True)
        sys.stdin.readline()
        if acquire_lease:
            release_profile_reader_lease(home)
        """
    )
    env = {
        **os.environ,
        "HERMES_HOME": str(home),
        "PYTHONPATH": str(REPO_ROOT),
        "PYTHONDONTWRITEBYTECODE": "1",
    }
    env.pop("SEC01_LEASE_PROTO", None)
    if proto_override is not None:
        env["SEC01_LEASE_PROTO"] = proto_override
    cmd = [
        sys.executable,
        "-c",
        code,
        "1" if use_bootstrap else "0",
        "1" if acquire_lease else "0",
        str(home),
        *(extra_args or ["tui_gateway.entry"]),
    ]
    proc = subprocess.Popen(
        cmd,
        cwd=str(REPO_ROOT),
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    line = proc.stdout.readline().strip()
    assert line == "READY", f"worker failed to boot: stderr={proc.stderr.read()}"
    return proc


def _stop_proc(proc: subprocess.Popen[str]) -> None:
    if proc.poll() is not None:
        return
    try:
        if proc.stdin:
            proc.stdin.write("stop\n")
            proc.stdin.flush()
        proc.wait(timeout=5)
    except Exception:
        proc.kill()
        proc.wait(timeout=5)


def _real_psutil_proc_list(*include_procs: subprocess.Popen[str]):
    """Scoped real psutil handles for spawned children + trampoline descendants (plus self)."""
    def _collect():
        seen: dict[int, psutil.Process] = {}
        for root_pid in (os.getpid(), *(p.pid for p in include_procs)):
            if not psutil.pid_exists(root_pid):
                continue
            try:
                proc = psutil.Process(root_pid)
                seen[proc.pid] = proc
                if root_pid != os.getpid():
                    for child in proc.children(recursive=True):
                        seen[child.pid] = child
            except psutil.NoSuchProcess:
                continue
        return list(seen.values())

    return _collect


def _worker_leaf_proc(proc: subprocess.Popen[str]) -> psutil.Process:
    """Return the actual Python child process (past any Windows venv trampoline launcher)."""
    parent = psutil.Process(proc.pid)
    children = parent.children(recursive=False)
    return children[0] if len(children) == 1 else parent


def test_real_subprocesses_different_profile_allowed_while_same_or_legacy_blocked(tmp_path: Path):
    profile_a = tmp_path / "profiles" / "alpha"
    profile_b = tmp_path / "profiles" / "beta"
    profile_a.mkdir(parents=True)
    profile_b.mkdir(parents=True)
    original_a = b"\xef\xbb\xbf# keep\r\nOPENAI_API_KEY=sk-alpha-fixture\r\nOTHER=1\r\n"
    (profile_a / ".env").write_bytes(original_a)
    (profile_b / ".env").write_bytes(b"OPENAI_API_KEY=sk-beta-fixture\n")

    # 1. Participating v1 worker bound strictly to profile_b MUST allow profile_a exclusive migration.
    worker_b = _spawn_worker_process(profile_b, use_bootstrap=True, acquire_lease=True)
    try:
        leaf_b = _worker_leaf_proc(worker_b)
        claim = verify_process_lease_claim(
            profile_b,
            leaf_b.pid,
            create_time=leaf_b.create_time(),
            exe=leaf_b.exe(),
        )
        assert claim is not None and claim["protocol"] == "1"

        def _ack(line: str) -> str:
            offer = json.loads(line)
            return json.dumps({"jsonrpc": "2.0", "id": offer["id"], "result": [OPENAI_SLOT]})

        migrated = migrate_legacy_provider_keys_exclusive(
            profile_a,
            {OPENAI_SLOT},
            _ack,
            process_iter_fn=_real_psutil_proc_list(worker_b),
            project_root=tmp_path / "app-root",
        )
        assert migrated is True
        assert (profile_a / ".env").read_bytes() == b"\xef\xbb\xbf# keep\r\nOTHER=1\r\n"
        assert (profile_a / ".aro-openai-key-managed").is_file()
        assert worker_b.poll() is None  # Unrelated profile_b worker stays alive.
    finally:
        _stop_proc(worker_b)

    # 2. Legacy/unleased worker on profile_b (no SEC01_LEASE_PROTO, no lease claim) MUST block profile_a.
    profile_c = tmp_path / "profiles" / "gamma"
    profile_c.mkdir(parents=True)
    (profile_c / ".env").write_bytes(original_a)
    legacy_b = _spawn_worker_process(profile_b, use_bootstrap=False, acquire_lease=False)
    try:
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            migrate_legacy_provider_keys_exclusive(
                profile_c,
                {OPENAI_SLOT},
                lambda _line: "",
                process_iter_fn=_real_psutil_proc_list(legacy_b),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "legacy_unleased_worker"
        assert (profile_c / ".env").read_bytes() == original_a
        assert not (profile_c / ".aro-openai-key-managed").exists()
    finally:
        _stop_proc(legacy_b)

    # 3. Mixed-version worker (SEC01_LEASE_PROTO=2) MUST block.
    mixed_b = _spawn_worker_process(profile_b, use_bootstrap=True, acquire_lease=True, proto_override="2")
    try:
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                profile_c,
                process_iter_fn=_real_psutil_proc_list(mixed_b),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "mixed_version_worker"
    finally:
        _stop_proc(mixed_b)

    # 4. Participating v1 worker on the SAME profile MUST block.
    worker_c = _spawn_worker_process(profile_c, use_bootstrap=True, acquire_lease=True)
    try:
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                profile_c,
                process_iter_fn=_real_psutil_proc_list(worker_c),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "same_profile_worker"
    finally:
        _stop_proc(worker_c)


def test_racing_reader_start_blocked_by_exclusive_transition(tmp_path: Path):
    home = tmp_path / "profiles" / "race"
    home.mkdir(parents=True)
    (home / ".env").write_bytes(b"OPENAI_API_KEY=sk-race\n")

    probe = textwrap.dedent(
        """
        import sys
        from aro_cli.profile_lease import ProfileLeaseError, acquire_profile_reader_lease
        try:
            acquire_profile_reader_lease(sys.argv[1])
        except ProfileLeaseError:
            print("BLOCKED")
        else:
            raise AssertionError("racing worker acquired reader lease under exclusive transition")
        """
    )
    with exclusive_profile_transition(
        home,
        process_iter_fn=lambda: [],
        project_root=tmp_path / "app-root",
    ):
        res = subprocess.run(
            [sys.executable, "-c", probe, str(home)],
            cwd=str(REPO_ROOT),
            env={**os.environ, "PYTHONPATH": str(REPO_ROOT)},
            capture_output=True,
            text=True,
            timeout=15,
        )
        assert res.returncode == 0, res.stderr
        assert res.stdout.strip() == "BLOCKED"


def test_real_windows_kernel_processes_do_not_block_census(tmp_path: Path):
    """Real psutil.process_iter on Windows clears OS kernel PIDs and unrelated apps."""
    if sys.platform != "win32":
        pytest.skip("Windows kernel virtual process census check")
    home = tmp_path / "profiles" / "clean-host"
    home.mkdir(parents=True)
    # Use a disjoint project_root so parallel test-runner python.exe workers aren't treated as Aro install procs.
    # Also ensure we only run if no unrelated Aro/Hermes Desktop is currently running on the developer host.
    try:
        result = preflight_profile_transition(home, project_root=tmp_path / "isolated-app")
        assert result.target_identity == canonical_profile_identity(home)
    except TransitionPreflightBlocked as exc:
        # If the host machine happens to have a live Aro Desktop/Hermes process, verify none of the
        # blockers are kernel virtual PIDs (0, 4, Secure System, MemCompression).
        for blocker in exc.blockers:
            assert blocker.pid not in (0, 4)
            assert blocker.reason_code not in ("inaccessible_executable", "unknown_executable")


def test_forged_unlocked_claim_file_rejected(tmp_path: Path):
    profile_a = tmp_path / "profiles" / "alpha"
    profile_b = tmp_path / "profiles" / "beta"
    profile_a.mkdir(parents=True)
    profile_b.mkdir(parents=True)

    # Spawn worker on profile_b WITHOUT acquiring OS lease, then drop a forged unlocked claim JSON.
    worker_b = _spawn_worker_process(
        profile_b,
        use_bootstrap=True,
        acquire_lease=False,
    )
    try:
        proc = _worker_leaf_proc(worker_b)
        claims_dir = profile_b / ".profile-reader-claims"
        claims_dir.mkdir()
        (claims_dir / f"{proc.pid}.json").write_text(
            json.dumps(
                {
                    "protocol": "1",
                    "pid": proc.pid,
                    "create_time": proc.create_time(),
                    "profile_identity": list(canonical_profile_identity(profile_b)),
                    "exe": proc.exe(),
                }
            ),
            encoding="utf-8",
        )
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                profile_a,
                process_iter_fn=_real_psutil_proc_list(worker_b),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "unverified_lease_claim"
    finally:
        _stop_proc(worker_b)


@pytest.mark.parametrize(
    "proc_kwargs,expected_reason",
    [
        ({"pid": 1001, "exe": PermissionError("denied")}, "inaccessible_executable"),
        ({"pid": 1002, "exe": ""}, "unknown_executable"),
        ({"pid": 1003, "exe": r"C:\venv\Scripts\python.exe", "create_time": PermissionError("denied")}, "inaccessible_process"),
        ({"pid": 1004, "exe": r"C:\venv\Scripts\python.exe", "cmdline": PermissionError("denied")}, "inaccessible_cmdline"),
        ({"pid": 1005, "exe": r"C:\venv\Scripts\python.exe", "cmdline": []}, "unknown_cmdline"),
        ({"pid": 1006, "exe": r"C:\venv\Scripts\python.exe", "cmdline": ["python", "-m", "tui_gateway.entry"], "environ": PermissionError("denied")}, "inaccessible_environ"),
        ({"pid": 1007, "exe": r"C:\bin\bash.exe", "cmdline": ["bash", "scripts/install.sh"], "environ": {}}, "installer_or_shell_holder"),
        ({"pid": 1008, "exe": r"C:\Program Files\PowerShell\7\pwsh.exe", "cmdline": ["pwsh", "-File", "install.ps1"], "environ": {}}, "installer_or_shell_holder"),
        ({"pid": 1009, "exe": r"C:\Aro\Aro.exe", "cmdline": ["Aro.exe"], "environ": {}}, "legacy_unleased_worker"),
        ({"pid": 1010, "exe": r"C:\Program Files\nodejs\node.exe", "cmdline": ["node", "apps/desktop/electron/main.js"], "environ": {}}, "desktop_or_bridge_holder"),
        ({"pid": 1011, "exe": r"C:\venv\Scripts\python.exe", "cmdline": ["python", "-m", "gateway.run"], "environ": {"SEC01_LEASE_PROTO": "1"}}, "multiplex_host_active"),
        ({"pid": 1012, "exe": r"C:\venv\Scripts\python.exe", "cmdline": ["python", "-m", "aro_cli.main", "serve", "--host", "127.0.0.1"], "environ": {"SEC01_LEASE_PROTO": "1"}}, "multiplex_host_active"),
    ],
)
def test_adversarial_census_cases_fail_closed(tmp_path: Path, proc_kwargs: dict, expected_reason: str):
    home = tmp_path / "profiles" / "target"
    home.mkdir(parents=True)
    fake = _FakeProc(**proc_kwargs)
    with pytest.raises(TransitionPreflightBlocked) as exc_info:
        preflight_profile_transition(
            home,
            process_iter_fn=lambda: [fake],
            project_root=tmp_path / "app-root",
        )
    assert exc_info.value.reason_code == expected_reason


def test_unrelated_non_candidate_and_unrelated_shell_node_processes_are_cleared(tmp_path: Path):
    home = tmp_path / "profiles" / "target"
    home.mkdir(parents=True)
    unrelated = [
        _FakeProc(pid=2001, exe=r"C:\Windows\System32\svchost.exe", cmdline=PermissionError("denied")),
        _FakeProc(pid=2002, exe=r"C:\Program Files\Git\bin\bash.exe", cmdline=["bash", "-c", "git status"], environ={"PATH": "C:\\bin"}),
        _FakeProc(pid=2003, exe=r"C:\Program Files\nodejs\node.exe", cmdline=["node", "vite", "dev"], environ={"PATH": "C:\\bin"}),
        _FakeProc(pid=2004, exe=r"C:\Python312\python.exe", cmdline=["python", "unrelated_script.py"], environ={"PATH": "C:\\bin"}),
    ]
    res = preflight_profile_transition(
        home,
        process_iter_fn=lambda: unrelated,
        project_root=tmp_path / "app-root",
    )
    assert res.verified_candidates == ()


def test_pid_reuse_and_launch_during_scan_detected_on_post_lease_recheck(tmp_path: Path):
    profile_a = tmp_path / "profiles" / "alpha"
    profile_b = tmp_path / "profiles" / "beta"
    profile_a.mkdir(parents=True)
    profile_b.mkdir(parents=True)

    worker_b = _spawn_worker_process(profile_b, use_bootstrap=True, acquire_lease=True)
    try:
        real_proc = _worker_leaf_proc(worker_b)
        real_ct = real_proc.create_time()
        real_exe = real_proc.exe()
        real_cmd = real_proc.cmdline()
        real_env = real_proc.environ()

        # Pass 1 sees worker_b; Pass 2 sees same PID with a different create_time (PID reuse).
        calls = {"n": 0}

        def _reused_iter():
            calls["n"] += 1
            ct = real_ct if calls["n"] == 1 else real_ct + 10.0
            return [
                _FakeProc(
                    pid=real_proc.pid,
                    create_time=ct,
                    exe=real_exe,
                    cmdline=real_cmd,
                    environ=real_env,
                )
            ]

        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            with exclusive_profile_transition(
                profile_a,
                process_iter_fn=_reused_iter,
                project_root=tmp_path / "app-root",
            ):
                pass
        assert exc_info.value.reason_code in ("pid_reused_during_transition", "unverified_lease_claim")

        # Pass 1 sees empty; Pass 2 sees a newly launched candidate worker during scan.
        scan_calls = {"n": 0}

        def _launch_during_scan_iter():
            scan_calls["n"] += 1
            if scan_calls["n"] == 1:
                return []
            return [real_proc]

        with pytest.raises(TransitionPreflightBlocked) as exc_info2:
            with exclusive_profile_transition(
                profile_a,
                process_iter_fn=_launch_during_scan_iter,
                project_root=tmp_path / "app-root",
            ):
                pass
        assert exc_info2.value.reason_code == "process_launched_during_scan"
    finally:
        _stop_proc(worker_b)


def test_owned_worker_exit_timeout_and_graceful_stop(tmp_path: Path):
    home = tmp_path / "profiles" / "target"
    home.mkdir(parents=True)
    (home / ".env").write_bytes(b"OPENAI_API_KEY=sk-stay-intact\n")

    worker = _spawn_worker_process(home, use_bootstrap=True, acquire_lease=True)
    try:
        leaf = _worker_leaf_proc(worker)
        ct = leaf.create_time()
        handle = OwnedWorkerHandle(pid=leaf.pid, create_time=ct, profile_home=home)

        # Uncooperative worker that ignores stop -> fails with worker_exit_timeout and leaves .env untouched.
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                home,
                owned_workers=[handle],
                stop_owned_worker=lambda _w: None,
                exit_timeout=0.15,
                process_iter_fn=_real_psutil_proc_list(worker),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "worker_exit_timeout"
        assert worker.poll() is None
        assert (home / ".env").read_bytes() == b"OPENAI_API_KEY=sk-stay-intact\n"

        # Cooperative stop_owned_worker exits cleanly -> preflight passes.
        result = preflight_profile_transition(
            home,
            owned_workers=[handle],
            stop_owned_worker=lambda _w: _stop_proc(worker),
            exit_timeout=3.0,
            process_iter_fn=_real_psutil_proc_list(worker),
            project_root=tmp_path / "app-root",
        )
        assert result.target_identity == canonical_profile_identity(home)
        assert worker.poll() is not None
    finally:
        _stop_proc(worker)


def test_ambiguous_profile_flag_and_challenge_failure_block(tmp_path: Path):
    profile_a = tmp_path / "profiles" / "alpha"
    profile_b = tmp_path / "profiles" / "beta"
    profile_a.mkdir(parents=True)
    profile_b.mkdir(parents=True)

    worker_b = _spawn_worker_process(
        profile_b,
        use_bootstrap=True,
        acquire_lease=True,
        extra_args=["-m", "aro_cli.main", "--profile", "alpha", "chat"],
    )
    try:
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                profile_a,
                process_iter_fn=_real_psutil_proc_list(worker_b),
                project_root=tmp_path / "app-root",
            )
        assert exc_info.value.reason_code == "ambiguous_profile_binding"
    finally:
        _stop_proc(worker_b)

    worker_b_ok = _spawn_worker_process(profile_b, use_bootstrap=True, acquire_lease=True)
    try:
        with pytest.raises(TransitionPreflightBlocked) as exc_info:
            preflight_profile_transition(
                profile_a,
                process_iter_fn=_real_psutil_proc_list(worker_b_ok),
                project_root=tmp_path / "app-root",
                challenge_fn=lambda _cand: False,
            )
        assert exc_info.value.reason_code == "challenge_failed"
    finally:
        _stop_proc(worker_b_ok)


def test_lease_artifacts_excluded_from_portable_profile_transfers():
    assert is_provider_key_runtime_path((".profile-reader.lock",))
    assert is_provider_key_runtime_path((".profile-reader-claims", "1234.json"))
