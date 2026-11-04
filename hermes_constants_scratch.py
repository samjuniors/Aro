"""Hermes backward compatibility facade (aliases aro_constants_scratch)."""
import sys
import aro_constants_scratch

sys.modules[__name__] = aro_constants_scratch
