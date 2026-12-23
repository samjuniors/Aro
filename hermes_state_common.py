"""Hermes backward compatibility facade (aliases aro_state_common)."""
import sys
import aro_state_common

sys.modules[__name__] = aro_state_common
