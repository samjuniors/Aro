"""Hermes backward compatibility facade (aliases aro_bootstrap)."""
import sys
import aro_bootstrap

sys.modules[__name__] = aro_bootstrap
