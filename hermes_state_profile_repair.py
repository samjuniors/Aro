"""Hermes backward compatibility facade (aliases aro_state_profile_repair)."""
import sys
import aro_state_profile_repair

sys.modules[__name__] = aro_state_profile_repair
