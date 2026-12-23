"""Hermes backward compatibility facade (aliases aro_state_gateway)."""
import sys
import aro_state_gateway

sys.modules[__name__] = aro_state_gateway
