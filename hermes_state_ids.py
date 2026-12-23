"""Hermes backward compatibility facade (aliases aro_state_ids)."""
import sys
import aro_state_ids

sys.modules[__name__] = aro_state_ids
