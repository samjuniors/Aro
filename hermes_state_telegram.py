"""Hermes backward compatibility facade (aliases aro_state_telegram)."""
import sys
import aro_state_telegram

sys.modules[__name__] = aro_state_telegram
