"""Hermes backward compatibility facade (aliases aro_state_identity)."""
import sys
import aro_state_identity

sys.modules[__name__] = aro_state_identity
