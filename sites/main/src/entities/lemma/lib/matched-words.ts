import { createContext } from "react"

// Words of the current query, to mark where they stand in a statement.
export const MatchedWords = createContext<ReadonlySet<string>>(new Set())
