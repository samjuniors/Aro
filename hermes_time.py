"""Hermes backward compatibility facade (aliases aro_time)."""
import sys
import aro_time

sys.modules[__name__] = aro_time
