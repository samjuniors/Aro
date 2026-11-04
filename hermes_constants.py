"""Hermes backward compatibility facade (aliases aro_constants)."""
import sys
import aro_constants

sys.modules[__name__] = aro_constants
