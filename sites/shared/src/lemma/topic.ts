export const Topic = {
  LISTS: "lists",
  NUMBERS: "numbers",
  LOGIC: "logic",
  BITS: "bits",
  ALGEBRA: "algebra",
  REALS: "reals",
  TEXT: "text",
  TYPES: "types",
  RATTLE: "rattle",
  OTHER: "other",
} as const
export type Topic = (typeof Topic)[keyof typeof Topic]

interface Subject {
  module: string | null
  uses: string[]
}

// A lemma without a module is filed by the definitions it uses.
export function topicOf({ module, uses }: Subject): Topic {
  return module === null ? topicOfUses(uses) : topicOfModule(module)
}

// The first pattern that matches the part of a library a module is in wins.
const TOPIC_AREAS: [Topic, RegExp][] = [
  [Topic.TEXT, /^(Text|Str$)/],
  [Topic.BITS, /^(Bits|Bytes|Endian)$/],
  [Topic.LISTS, /^(List|Sorted|Elem|Lookup|Slice|Prelude)$/],
  [Topic.LOGIC, /^(Bool|Logic|Decide|Tauto|TautoExamples|Classical)$/],
  [
    Topic.REALS,
    /^(Analysis|Dedekind|CauchyReal|Compact|Fundamental|MeanValue|Onto|Sequence|Sequential|Theorems|Unique|Real$|AtReals|Inverse$)/,
  ],
  [
    Topic.NUMBERS,
    /^(Nat|NatOrder|Int|Rat|Rational|Numerals|Numbers|NumbersExamples|NormNum|NormNumExamples|OmegaExamples|Casts|Binary|Decimal|DivMod|Gcd|Powers|Exponent|Fin|Compare)$/,
  ],
  [
    Topic.ALGEBRA,
    /(Order|Ring|Field|Lattice|Laws|Solver|Module|Ideal|Linear|Linarith|Algebra|Normal)/,
  ],
  [
    Topic.TYPES,
    /^(Path|Quot|HLevel|HProp|Equiv|Univalence|Circle|Torus|Former|Bridge|HubSpoke|Identity|M|Mu|Option|SetTrunc|Sip|Sum|WellFounded)$/,
  ],
]

function topicOfModule(module: string): Topic {
  const [library, area = library] = module.split(".")
  if (library === "Rattle") return Topic.RATTLE
  return TOPIC_AREAS.find(([, areas]) => areas.test(area))?.[0] ?? Topic.OTHER
}

const TOPIC_USES: [Topic, RegExp][] = [
  [Topic.LISTS, /^(native|std)\.List\./],
  [Topic.BITS, /\.(bit_\w+|test_bit)$/],
  [Topic.NUMBERS, /^Prim\.Native\.Nat\./],
  [Topic.LOGIC, /^std\.Bool\./],
]

function topicOfUses(uses: string[]): Topic {
  return (
    TOPIC_USES.find(([, definition]) =>
      uses.some((name) => definition.test(name))
    )?.[0] ?? Topic.OTHER
  )
}
