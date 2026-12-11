"""Hermes backward compatibility facade (aliases aro_state_usage)."""
import sys
import aro_state_usage

sys.modules[__name__] = aro_state_usage
