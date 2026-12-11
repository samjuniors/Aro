"""Hermes backward compatibility facade (aliases aro_state_user_copy)."""
import sys
import aro_state_user_copy

sys.modules[__name__] = aro_state_user_copy
