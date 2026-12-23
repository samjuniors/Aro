"""Hermes backward compatibility facade (aliases aro_state_titles)."""
import sys
import aro_state_titles

sys.modules[__name__] = aro_state_titles
