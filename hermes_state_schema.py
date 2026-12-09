"""Hermes backward compatibility facade (aliases aro_state_schema)."""
import sys
import aro_state_schema

sys.modules[__name__] = aro_state_schema
