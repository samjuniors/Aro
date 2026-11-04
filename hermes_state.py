"""Hermes backward compatibility facade (aliases aro_state)."""
import sys
import aro_state

sys.modules[__name__] = aro_state
