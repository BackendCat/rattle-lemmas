import { CodeRole } from "@/shared/lib/code-tokens"
import type { CodeToken } from "@/shared/lib/code-tokens"

const ROLE_CLASS: Record<CodeRole, string> = {
  [CodeRole.KEYWORD]: "text-muted-foreground",
  [CodeRole.DEFINITION]: "text-code-definition",
  [CodeRole.TYPE]: "text-code-type",
  [CodeRole.CONSTANT]: "text-code-constant",
  [CodeRole.VARIABLE]: "text-foreground",
  [CodeRole.SYMBOL]: "text-soft-foreground",
}

interface CodeTextProps {
  tokens: CodeToken[]
  // Tokens the reader asked for.
  marked?: ReadonlySet<string>
}

export function CodeText({ tokens, marked }: CodeTextProps) {
  return tokens.map(({ text, role }, index) => {
    if (marked?.has(text))
      return (
        <mark
          key={index}
          className="rounded-[5px] bg-match px-1 py-0.5 text-snake-ink"
        >
          {text}
        </mark>
      )
    return role ? (
      <span key={index} className={ROLE_CLASS[role]}>
        {text}
      </span>
    ) : (
      text
    )
  })
}
