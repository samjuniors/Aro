"""Hermes backward compatibility facade (aliases aro_state_registry)."""
import sys
import aro_state_registry

sys.modules[__name__] = aro_state_registry
