"""Timed-out real plugin loads must not recreate profile-owned resources."""

from contextlib import contextmanager
import inspect
import json
import sys
import threading
from types import ModuleType, SimpleNamespace

import pytest


@contextmanager
def _profile(home):
    from agent.secret_scope import reset_secret_scope, set_secret_scope
    from hermes_constants import reset_hermes_home_override, set_hermes_home_override

    home_token = set_hermes_home_override(home)
    secret_token = set_secret_scope({}, profile_home=str(home))
    try:
        yield
    finally:
        reset_secret_scope(secret_token)
        reset_hermes_home_override(home_token)


PLUGIN = '''
import asyncio
import json
import threading
from hermes_constants import get_hermes_home
from _aro_abandon_controls import state

def register(ctx):
    global CONTEXT
    CONTEXT = ctx
    home = get_hermes_home().name
    def add_tool(name):
        return ctx.register_tool(name=name, toolset='abandonment_probe',
            schema={'name': name, 'description': 'Local fixture',
                    'parameters': {'type': 'object', 'properties': {}}},
            handler=lambda args, **kwargs: json.dumps({'home': get_hermes_home().name}))
    add_tool('abandonment_probe')
    ctx.register_hook('pre_tool_call', lambda **kwargs: None)
    ctx.subscribe('fixture:ping', lambda **kwargs: None)
    ctx.on_unload(lambda: state.cleaned.append(get_hermes_home().name))
    if home == 'b':
        return
    state.worker = threading.current_thread()
    try:
        if state.mode != 'attachment':
            state.started.set()
            assert state.release.wait(timeout=15)
        if state.mode == 'registrations':
            add_tool('abandonment_late_probe')
            ctx.register_hook('pre_tool_call', lambda **kwargs: None)
            ctx.subscribe('fixture:ping', lambda **kwargs: None)
            ctx.on_unload(lambda: state.cleaned.append('late'))
        else:
            async def body():
                state.body_started.set()
                await asyncio.Event().wait()
            async def attempt():
                state.coro = body()
                try:
                    task = ctx.spawn_task(state.coro)
                except RuntimeError as error:
                    state.refused = str(error)
                else:
                    state.accepted = task
                    await asyncio.sleep(0)
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
            asyncio.run(attempt())
    finally:
        state.finished.set()
'''


@pytest.fixture
def timed_out_plugin(tmp_path, monkeypatch):
    from agent.secret_scope import is_multiplex_active, set_multiplex_active
    from hermes_cli import plugins

    monkeypatch.setattr(plugins, 'get_bundled_plugins_dir', lambda: tmp_path / 'bundled')
    monkeypatch.setattr(plugins.PluginManager, '_scan_entry_points', lambda self: [])
    launch = tmp_path / 'launch'
    launch.mkdir()
    monkeypatch.setenv('HERMES_HOME', str(launch))
    multiplex_before = is_multiplex_active()
    set_multiplex_active(True)
    worlds = []

    def load(mode):
        state = SimpleNamespace(mode=mode, started=threading.Event(), release=threading.Event(),
                                finished=threading.Event(), body_started=threading.Event(),
                                cleaned=[], worker=None, coro=None, accepted=None, refused=None)
        controls = ModuleType('_aro_abandon_controls')
        controls.state = state
        monkeypatch.setitem(sys.modules, '_aro_abandon_controls', controls)
        managers, homes = {}, {}
        worlds.append((state, managers))
        for marker in ('b', 'a'):
            home = tmp_path / mode / marker
            directory = home / 'plugins' / 'abandonment_probe'
            directory.mkdir(parents=True)
            (directory / 'plugin.yaml').write_text(
                'name: abandonment_probe\nversion: 0.1.0\ndescription: Local fixture\n', encoding='utf-8')
            (directory / '__init__.py').write_text(PLUGIN, encoding='utf-8')
            (home / 'config.yaml').write_text(
                'plugins:\n  enabled: [abandonment_probe]\n  load_timeout_seconds: 2\n', encoding='utf-8')
            with _profile(home):
                manager = plugins.get_plugin_manager()
                managers[marker], homes[marker] = manager, home
                if marker == 'a' and mode == 'attachment':
                    track = manager._track_registration

                    def delayed_track(manifest, kind, key, release, *, persistent=False):
                        if kind == 'background_task':
                            state.started.set()
                            assert state.release.wait(timeout=15)
                        return track(manifest, kind, key, release, persistent=persistent)

                    monkeypatch.setattr(manager, '_track_registration', delayed_track)
                manager.discover_and_load()
        assert state.started.is_set()
        failed = managers['a']._plugins['abandonment_probe']
        assert not failed.enabled and 'timed out' in failed.error
        assert failed.module.CONTEXT._load_abandoned
        assert state.cleaned == ['a']
        return state, managers, homes

    try:
        yield load
    finally:
        for state, managers in reversed(worlds):
            state.release.set()
            if state.worker is not None:
                state.worker.join(timeout=10)
                assert not state.worker.is_alive()
            for manager in managers.values():
                manager.unload()
        set_multiplex_active(multiplex_before)


def _finish(state):
    state.release.set()
    assert state.finished.wait(timeout=10)
    state.worker.join(timeout=10)
    assert not state.worker.is_alive()


def _assert_profile_cleanup(managers, homes):
    from tools.registry import registry

    with _profile(homes['b']):
        assert json.loads(registry.dispatch('abandonment_probe', {})) == {'home': 'b'}
    with _profile(homes['a']):
        assert registry.get_entry('abandonment_probe') is None
        assert registry.get_entry('abandonment_late_probe') is None
        assert 'pre_tool_call' not in managers['a']._hooks
        assert 'fixture:ping' not in managers['a']._subscriptions
        assert 'abandonment_probe' not in managers['a']._ownership_ledger
    with _profile(homes['b']):
        assert json.loads(registry.dispatch('abandonment_probe', {})) == {'home': 'b'}


def test_abandoned_load_cannot_recreate_tool_hook_subscription_or_cleanup(timed_out_plugin):
    state, managers, homes = timed_out_plugin('registrations')
    _finish(state)
    _assert_profile_cleanup(managers, homes)
    assert state.cleaned == ['a']


def test_abandoned_load_refuses_tasks_and_closes_unowned_coroutines(timed_out_plugin):
    violations = []
    for mode in ('late', 'attachment'):
        state, managers, homes = timed_out_plugin(mode)
        _finish(state)
        if state.body_started.is_set() or state.accepted is not None:
            violations.append(f'{mode}: abandoned task executed or was returned as active')
        if not state.refused or 'timed out' not in state.refused:
            violations.append(f'{mode}: no explicit timeout refusal')
        assert inspect.getcoroutinestate(state.coro) == inspect.CORO_CLOSED
        _assert_profile_cleanup(managers, homes)
    assert not violations, '; '.join(violations)
