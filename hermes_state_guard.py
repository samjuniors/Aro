"""Hermes backward compatibility facade (aliases aro_state_guard)."""
import sys
import aro_state_guard

sys.modules[__name__] = aro_state_guard
