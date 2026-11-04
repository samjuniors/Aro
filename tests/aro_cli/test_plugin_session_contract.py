"""Real plugin imports across profile, session-grant and teardown boundaries."""

import asyncio
from contextlib import contextmanager
import json
from types import SimpleNamespace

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


@pytest.fixture
def plugin_profiles(tmp_path, monkeypatch):
    from agent.secret_scope import is_multiplex_active, set_multiplex_active
    from hermes_cli import plugins

    monkeypatch.setattr(plugins, "get_bundled_plugins_dir", lambda: tmp_path / "bundled")
    monkeypatch.setattr(plugins.PluginManager, "_scan_entry_points", lambda self: [])
    monkeypatch.setenv("HERMES_HOME", str(tmp_path / "a"))
    multiplex_before = is_multiplex_active()
    set_multiplex_active(True)
    profiles = []
    try:
        for marker in ("a", "b"):
            home = tmp_path / marker
            directory = home / "plugins" / "session_contract"
            directory.mkdir(parents=True)
            (directory / "plugin.yaml").write_text(
                "name: session_contract\nversion: 0.1.0\ndescription: Local contract fixture\n",
                encoding="utf-8",
            )
            (home / "config.yaml").write_text(
                "plugins:\n  enabled: [session_contract]\n", encoding="utf-8",
            )
            (directory / "__init__.py").write_text(
                "import asyncio\n"
                "import json\n"
                "from hermes_constants import get_hermes_home\n"
                "CALLS = []\n"
                "CLEANED = []\n"
                "def register(ctx):\n"
                "    global CONTEXT\n"
                "    CONTEXT = ctx\n"
                "    def handler(args, **kwargs):\n"
                "        home = get_hermes_home().name\n"
                "        CALLS.append(home)\n"
                "        return json.dumps({'home': home})\n"
                "    ctx.register_tool(name='session_contract_probe', toolset='session_contract',\n"
                "        schema={'name': 'session_contract_probe', 'description': 'Local probe',\n"
                "                'parameters': {'type': 'object', 'properties': {}}}, handler=handler)\n"
                "    def cleanup():\n"
                "        CLEANED.append(get_hermes_home().name)\n"
                "        raise RuntimeError('fixture cleanup failure')\n"
                "    ctx.on_unload(cleanup)\n"
                "def start(started, settled):\n"
                "    async def worker():\n"
                "        try:\n"
                "            started.set()\n"
                "            await asyncio.Event().wait()\n"
                "        finally:\n"
                "            settled.set()\n"
                "    return CONTEXT.spawn_task(worker())\n",
                encoding="utf-8",
            )
            with _profile(home):
                manager = plugins.get_plugin_manager()
                profiles.append((home, manager))
                manager.discover_and_load()
                assert manager._plugins["session_contract"].enabled
        yield profiles
    finally:
        for _, manager in reversed(profiles):
            manager.unload()
        set_multiplex_active(multiplex_before)


def test_session_grants_apply_to_real_plugin_dispatch_across_profiles(plugin_profiles):
    import model_tools
    from agent.tool_executor import _unwrap_tool_search_call

    for home, manager in (*plugin_profiles, plugin_profiles[0]):
        module = manager._plugins["session_contract"].module
        with _profile(home):
            for enabled, disabled, allowed in (
                (["session_contract"], [], True),
                ([], [], False),
                (["session_contract"], ["session_contract"], False),
            ):
                scope = {"enabled_toolsets": enabled, "disabled_toolsets": disabled}
                definitions = model_tools.get_tool_definitions(
                    **scope, quiet_mode=True, skip_tool_search_assembly=True,
                )
                names = {item["function"]["name"] for item in definitions}
                assert ("session_contract_probe" in names) is allowed
                before = list(module.CALLS)
                arguments = {"name": "session_contract_probe", "arguments": {}}
                name, _, block = _unwrap_tool_search_call(SimpleNamespace(**scope), "tool_call", arguments)
                assert (block is None) is allowed
                if allowed:
                    assert name == "session_contract_probe"
                    direct = json.loads(model_tools.handle_function_call(name, {}, **scope))
                    assert direct == {"home": home.name}
                else:
                    assert "not available in this session" in block
                result = json.loads(model_tools.handle_function_call("tool_call", arguments, **scope))
                if allowed:
                    assert result == {"home": home.name}
                else:
                    assert "not available in this session" in result["error"]
                assert module.CALLS == before + ([home.name, home.name] if allowed else [])


def test_unload_from_another_profile_cancels_only_the_owning_task(plugin_profiles):
    from tools.registry import registry

    (home_a, manager_a), (home_b, manager_b) = plugin_profiles
    module_a = manager_a._plugins["session_contract"].module
    module_b = manager_b._plugins["session_contract"].module

    async def scenario():
        started_a, started_b = asyncio.Event(), asyncio.Event()
        settled_a, settled_b = asyncio.Event(), asyncio.Event()
        with _profile(home_a):
            task_a = module_a.start(started_a, settled_a)
        with _profile(home_b):
            task_b = module_b.start(started_b, settled_b)
        try:
            await asyncio.wait_for(asyncio.gather(started_a.wait(), started_b.wait()), timeout=10)
            with _profile(home_b):
                assert manager_a.unload("session_contract")
                assert registry.get_entry("session_contract_probe") is not None
            with pytest.raises(asyncio.CancelledError):
                await asyncio.wait_for(task_a, timeout=10)
            assert settled_a.is_set()
            assert not settled_b.is_set() and not task_b.done()
            assert module_a.CLEANED == [home_a.name]
            assert module_b.CLEANED == []
            with _profile(home_a):
                assert registry.get_entry("session_contract_probe") is None
            with _profile(home_b):
                assert json.loads(registry.dispatch("session_contract_probe", {})) == {"home": home_b.name}
            assert not manager_a.unload("session_contract")
            assert module_a.CLEANED == [home_a.name]
        finally:
            manager_a.unload()
            manager_b.unload()
            await asyncio.wait_for(asyncio.gather(task_a, task_b, return_exceptions=True), timeout=10)
        assert settled_b.is_set()
        assert module_b.CLEANED == [home_b.name]

    asyncio.run(scenario())


def test_gateway_worker_reload_settles_tasks_on_their_own_loop(plugin_profiles):
    from gateway.run_plugin_rewire import reload_plugins_verb
    from tools.registry import registry

    (home_a, manager_a), (home_b, manager_b) = plugin_profiles
    module_a = manager_a._plugins["session_contract"].module
    module_b = manager_b._plugins["session_contract"].module
    loop = asyncio.new_event_loop()
    loop.set_debug(True)

    async def scenario():
        started_a, started_b = asyncio.Event(), asyncio.Event()
        settled_a, settled_b = asyncio.Event(), asyncio.Event()
        with _profile(home_a):
            task_a = module_a.start(started_a, settled_a)
        with _profile(home_b):
            task_b = module_b.start(started_b, settled_b)
        try:
            await asyncio.wait_for(asyncio.gather(started_a.wait(), started_b.wait()), timeout=10)
            reload = reload_plugins_verb(SimpleNamespace(adapters={}), loop)
            with _profile(home_a):
                result = await asyncio.to_thread(reload)
                assert result["reloaded"]
                assert registry.get_entry("session_contract_probe") is not None
            await asyncio.wait_for(settled_a.wait(), timeout=5)
            assert task_a.cancelled()
            assert module_a.CLEANED == [home_a.name]
            assert not settled_b.is_set() and not task_b.done()
            with _profile(home_b):
                assert json.loads(registry.dispatch("session_contract_probe", {})) == {"home": home_b.name}
            with _profile(home_a):
                assert json.loads(registry.dispatch("session_contract_probe", {})) == {"home": home_a.name}
        finally:
            manager_a.unload()
            manager_b.unload()
            # Keep even the pre-fix orphaned-task failure bounded: Task.cancel from
            # the wrong thread can lose its wakeup before debug mode raises.
            await asyncio.wait({task_a, task_b}, timeout=2)

    try:
        loop.run_until_complete(scenario())
    finally:
        loop.run_until_complete(loop.shutdown_default_executor(timeout=10))
        loop.close()


def test_failed_plugin_reload_rolls_back_only_its_own_registrations(plugin_profiles):
    from tools.registry import registry

    (home_a, manager_a), (home_b, manager_b) = plugin_profiles
    source = home_a / "plugins/session_contract/__init__.py"
    source.write_text(
        source.read_text(encoding="utf-8")
        + "\n_original_register = register\n"
        + "def register(ctx):\n"
        + "    _original_register(ctx)\n"
        + "    ctx.subscribe('fixture:ping', lambda **kwargs: None)\n"
        + "    raise RuntimeError('fixture register failure')\n",
        encoding="utf-8",
    )
    with _profile(home_b):
        manager_a.discover_and_load(force=True)
        assert json.loads(registry.dispatch("session_contract_probe", {})) == {"home": home_b.name}
        assert manager_b._plugins["session_contract"].enabled
    with _profile(home_a):
        failed = manager_a._plugins["session_contract"]
        assert not failed.enabled and failed.error == "fixture register failure"
        assert registry.get_entry("session_contract_probe") is None
        assert failed.module.CLEANED == [home_a.name]
        assert "session_contract" not in manager_a._ownership_ledger
        assert "fixture:ping" not in manager_a._subscriptions
    with _profile(home_b):
        assert json.loads(registry.dispatch("session_contract_probe", {})) == {"home": home_b.name}
