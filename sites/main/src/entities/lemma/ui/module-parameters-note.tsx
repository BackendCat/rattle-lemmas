import { USING_URL } from "@site/shared/config"

interface ModuleParametersNoteProps {
  parameters: string
  // Without how to write them, where that was said just before.
  brief?: boolean
}

// Drawn alike, but different identifiers.
const LEVEL_LETTERS = ["\u2113", "\u{1D4C1}"]

export function ModuleParametersNote({
  parameters,
  brief = false,
}: ModuleParametersNoteProps) {
  return (
    <p className="text-[14.5px] text-muted-foreground">
      Needs the module parameters{" "}
      <code className="text-foreground">{parameters}</code> in your module
      header. {brief ? null : <Advice parameters={parameters} />}
    </p>
  )
}

function Advice({ parameters }: { parameters: string }) {
  const level = LEVEL_LETTERS.find((letter) => parameters.includes(letter))
  const lookalike = LEVEL_LETTERS.find((letter) => letter !== level) ?? ""
  return (
    <>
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
    </>
  )
}

function codePoint(letter: string) {
  return `U+${letter.codePointAt(0)?.toString(16).toUpperCase()}`
}
