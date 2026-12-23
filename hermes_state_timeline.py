"""Hermes backward compatibility facade (aliases aro_state_timeline)."""
import sys
import aro_state_timeline

sys.modules[__name__] = aro_state_timeline
