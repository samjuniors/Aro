"""Hermes backward compatibility facade (aliases aro_state_lockguard)."""
import sys
import aro_state_lockguard

sys.modules[__name__] = aro_state_lockguard
