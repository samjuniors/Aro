"""Hermes backward compatibility facade (aliases aro_state_repair)."""
import sys
import aro_state_repair

sys.modules[__name__] = aro_state_repair
