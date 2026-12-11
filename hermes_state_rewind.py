"""Hermes backward compatibility facade (aliases aro_state_rewind)."""
import sys
import aro_state_rewind

sys.modules[__name__] = aro_state_rewind
