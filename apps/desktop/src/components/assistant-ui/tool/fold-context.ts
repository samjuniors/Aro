import { createContext } from 'react'

/** Set by hosts (the OLYQA tool card) whose rows start folded, so diffs open only when the user asks. */
export const FoldToolBodiesContext = createContext(false)
