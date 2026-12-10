"""Hermes backward compatibility facade (aliases aro_state_messages)."""
import sys
import aro_state_messages

sys.modules[__name__] = aro_state_messages
