"""Hermes backward compatibility facade (aliases aro_state_compression)."""
import sys
import aro_state_compression

sys.modules[__name__] = aro_state_compression
