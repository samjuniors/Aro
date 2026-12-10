"""Hermes backward compatibility facade (aliases aro_state_health)."""
import sys
import aro_state_health

sys.modules[__name__] = aro_state_health
