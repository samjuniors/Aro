"""Hermes backward compatibility facade (aliases aro_logging)."""
import sys
import aro_logging

sys.modules[__name__] = aro_logging
