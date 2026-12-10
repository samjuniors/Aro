"""Hermes backward compatibility facade (aliases aro_state_holders)."""
import sys
import aro_state_holders

sys.modules[__name__] = aro_state_holders
