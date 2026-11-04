"""Hermes backward compatibility facade (aliases aro_yaml)."""
import sys
import aro_yaml

sys.modules[__name__] = aro_yaml
