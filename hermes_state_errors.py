"""Hermes backward compatibility facade (aliases aro_state_errors)."""
import sys
import aro_state_errors

sys.modules[__name__] = aro_state_errors
