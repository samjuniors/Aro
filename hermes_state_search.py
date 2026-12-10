"""Hermes backward compatibility facade (aliases aro_state_search)."""
import sys
import aro_state_search

sys.modules[__name__] = aro_state_search
