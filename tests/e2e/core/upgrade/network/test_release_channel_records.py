"""Release-channel records: a stable subscriber is never moved without one.

Upstream Hermes resolves a ``stable`` source install from the channel record at
``https://hermes-assets.nousresearch.com/releases/channels/stable.json``. OLYQA publishes no
channel records yet (``source_releases._PUBLIC_BASE`` is empty), so it must never read that
host: whatever the edge serves there (a valid record, a 404, a 503, a cut tunnel, malformed
objects), the update refuses stable with a clear message, changes nothing, and never falls
through to main. In every cell origin/main has moved past what the record pins, so "the
updater silently followed main" is visible as a HEAD that landed on the main tip.

When OLYQA publishes its own channel host, the valid-record cell should go back to landing
exactly on the record's commit (#124309 is the upstream missing-record case).
"""

from __future__ import annotations

import json
import shutil

import pytest

from tests.e2e.core.upgrade import _helpers as H
from tests.e2e.core.upgrade import _install_helpers as I
from tests.e2e.core.upgrade.network import _netedge as N
from tests.e2e.core.upgrade.network import _seed as S

pytestmark = [
    pytest.mark.platforms("linux"),
    # Every `hermes update` here targets a throwaway sandboxed install, never the real checkout.
    pytest.mark.live_system_guard_bypass,
    pytest.mark.skipif(H.sandbox_required_reason() is not None, reason=str(H.sandbox_required_reason())),
    pytest.mark.skipif(N.netns_required_reason() is not None, reason=str(N.netns_required_reason())),
    pytest.mark.skipif(shutil.which("git") is None, reason="git required"),
    pytest.mark.skipif(I.real_uv() is None, reason="uv required"),
]

STABLE = "/releases/channels/stable.json"


@pytest.fixture(scope="module")
def inst(tmp_path_factory):
    inst = S.seed_install(tmp_path_factory.mktemp("net-channels"))
    r = inst.hermes("update", "--set-channel", "stable", edge=None, timeout=120)
    assert r.rc == 0, "could not subscribe the install to stable\n" + r.report(inst)
    return inst


def _release_and_main_tip(inst: S.Installed, tag: str) -> tuple[str, str]:
    """A stable candidate commit on top of the install, then a newer main tip on top of it."""
    release = inst.publish(f"{tag}-release")
    tip = I.publish_commit(inst.origin, inst.root, f"e2e network: {tag} main tip",
                           {f"E2E_NETWORK_{tag}_TIP.txt": "unreleased\n"})
    return release, tip


def _update(inst: S.Installed, assets: N.App | None = None, **edge_kw) -> S.Result:
    edge = inst.edge(assets=assets, **edge_kw)
    try:
        return inst.hermes("update", "--yes", edge=edge, timeout=600)
    finally:
        edge.close()


def _refused(inst: S.Installed, r: S.Result, before: dict, what: str) -> None:
    S.assert_nothing_changed(inst, before, r, what)
    assert "stable" in r.out and "No update was applied" in r.out, (
        f"{what}: the refusal does not name the stable channel and say nothing was applied\n" + r.report(inst))


def test_stable_refuses_without_a_channel_host_even_if_upstream_publishes(inst):
    """OLYQA publishes no channel records (``source_releases._PUBLIC_BASE`` is empty), so a stable
    subscriber has nothing to resolve: even with a valid stable record served at the upstream host,
    the update refuses stable with a clear message, never moves to main, and never reads that record."""
    release, tip = _release_and_main_tip(inst, "valid")
    before = inst.state()
    r = _update(inst, N.static_app(S.stable_objects(release)))
    _refused(inst, r, before, "stable with no channel host")
    assert inst.head() not in (release, tip), "stable subscriber moved without a channel record\n" + r.report(inst)
    reads = [h.path for h in r.edge.proxy.requests(S.ASSETS)] if r.edge else []
    assert not reads, f"the update read the upstream release host OLYQA does not use: {reads}\n" + r.report(inst)


UNAVAILABLE = {
    "not-published-404": dict(assets=N.static_app({})),
    "outage-503": dict(assets=N.static_app({}, always={STABLE: N.Response(503, b"down\n")})),
    "tunnel-cut": dict(eof_hosts=[S.ASSETS]),
}


@pytest.mark.parametrize("fault", sorted(UNAVAILABLE))
def test_unavailable_stable_record_refuses_and_never_moves_to_main(inst, fault):
    _release_and_main_tip(inst, f"unavailable-{fault}")
    before = inst.state()
    r = _update(inst, **UNAVAILABLE[fault])
    _refused(inst, r, before, f"stable record {fault}")


def _malformed(release: str) -> dict[str, dict[str, bytes]]:
    good = S.stable_objects(release)
    manifest_key = next(k for k in good if k != STABLE)
    tampered = dict(good)
    manifest = json.loads(good[manifest_key])
    manifest["request"]["commit"] = "f" * 40  # a different build than the record's digest pins
    tampered[manifest_key] = S.canonical(manifest)
    return {
        "not-json": {STABLE: b"<html>502 Bad Gateway</html>\n"},
        "manifest-digest-mismatch": tampered,
        "other-repository": S.stable_objects(release, repository="someone-else/hermes-agent"),
    }


@pytest.mark.parametrize("fault", ["manifest-digest-mismatch", "not-json", "other-repository"])
def test_malformed_stable_record_refuses(inst, fault):
    release, _ = _release_and_main_tip(inst, f"malformed-{fault}")
    before = inst.state()
    r = _update(inst, N.static_app(_malformed(release)[fault]))
    _refused(inst, r, before, f"stable record {fault}")


def test_stable_record_naming_a_commit_the_forge_does_not_have(inst):
    """The record was published for a build whose commit never reached the forge (or was
    force-pushed away): the fetch of that exact commit fails and nothing may change."""
    _release_and_main_tip(inst, "unpublished-commit")
    before = inst.state()
    r = _update(inst, N.static_app(S.stable_objects("0123456789abcdef0123456789abcdef01234567")))
    S.assert_nothing_changed(inst, before, r, "stable record naming an unpublished commit")
