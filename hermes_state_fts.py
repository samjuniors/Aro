"""Hermes backward compatibility facade (aliases aro_state_fts)."""
import sys
import aro_state_fts

sys.modules[__name__] = aro_state_fts
