"""Hermes backward compatibility facade (aliases aro_state_portability)."""
import sys
import aro_state_portability

sys.modules[__name__] = aro_state_portability
