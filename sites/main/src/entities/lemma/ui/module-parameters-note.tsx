import { USING_URL } from "@site/shared/config"

type ModuleParametersNoteProps = {
  parameters: string
}

// Drawn alike, but different identifiers.
const LEVEL_LETTERS = ["\u2113", "\u{1D4C1}"]

export function ModuleParametersNote({
  parameters,
}: ModuleParametersNoteProps) {
  const level = LEVEL_LETTERS.find((letter) => parameters.includes(letter))
  const lookalike = LEVEL_LETTERS.find((letter) => letter !== level) ?? ""

  return (
    <p className="text-[14.5px] text-muted-foreground">
      Needs the module parameters{" "}
      <code className="text-foreground">{parameters}</code> in your module
      header.{" "}
      {level ? (
        <>
          Copy <code className="text-foreground">{level}</code>, do not retype
          it: {codePoint(level)} is a different name from the look-alike{" "}
          {codePoint(lookalike)}.{" "}
        </>
      ) : null}
      <a className="prose-link" href={`${USING_URL}#parameterized-imports`}>
        How such imports work
      </a>
    </p>
  )
}

function codePoint(letter: string) {
  return `U+${letter.codePointAt(0)?.toString(16).toUpperCase()}`
}
