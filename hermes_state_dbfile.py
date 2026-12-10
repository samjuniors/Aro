"""Hermes backward compatibility facade (aliases aro_state_dbfile)."""
import sys
import aro_state_dbfile

sys.modules[__name__] = aro_state_dbfile
