"""Hermes backward compatibility facade (aliases aro_state_lockowners)."""
import sys
import aro_state_lockowners

sys.modules[__name__] = aro_state_lockowners
