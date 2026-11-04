"""Hermes backward compatibility facade (aliases aro_startup_watchdog)."""
import sys
import aro_startup_watchdog

sys.modules[__name__] = aro_startup_watchdog
