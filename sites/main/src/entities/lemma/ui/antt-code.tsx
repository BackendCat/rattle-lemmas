import { use } from "react"

import { CodeText } from "@/shared/ui/code-text"

import { anttTokens } from "../lib/antt-tokens"
import { MatchedWords } from "../lib/matched-words"

interface AnttCodeProps {
  text: string
  // The whole statement, when `text` is a part of it.
  context?: string
}

export function AnttCode({ text, context }: AnttCodeProps) {
  const marked = use(MatchedWords)
  return <CodeText tokens={anttTokens(text, context)} marked={marked} />
}
