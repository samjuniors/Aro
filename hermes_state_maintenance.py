"""Hermes backward compatibility facade (aliases aro_state_maintenance)."""
import sys
import aro_state_maintenance

sys.modules[__name__] = aro_state_maintenance
