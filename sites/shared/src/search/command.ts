import { followUp } from "../package.ts"
import { QueryMode } from "./protocol.ts"

// The same search in a terminal.
export function findCommand(text: string, mode: QueryMode) {
  const as = mode === QueryMode.AUTO ? [] : ["--as", mode]
  const literal = text.startsWith("-") ? ["--"] : []
  return followUp("find", ...as, ...literal, text)
}
