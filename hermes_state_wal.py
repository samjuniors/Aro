"""Hermes backward compatibility facade (aliases aro_state_wal)."""
import sys
import aro_state_wal

sys.modules[__name__] = aro_state_wal
