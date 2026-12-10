"""Hermes backward compatibility facade (aliases aro_state_readpool)."""
import sys
import aro_state_readpool

sys.modules[__name__] = aro_state_readpool
