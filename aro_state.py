"""SQLite state store for Aro Agent.

Aro-native state facade forwarding to core persistence implementations,
providing session metadata, message history, model config, and FTS5 search.
"""

from hermes_state import *

# Canonical Aro Aliases
AroStateDB = SessionDB
AroDB = SessionDB

