import type { IndexCard, Release } from "../package.ts"

// The first line of the file. The count tells a whole file from a cut one.
export interface IndexHeader extends Release {
  count: number
  // Re-exported names with what they stand for.
  reexports: Record<string, string>
  // The public names of Rattle that no lemma has, by module.
  unlisted: Record<string, string[]>
}

export interface LemmaIndex {
  header: IndexHeader
  cards: IndexCard[]
}

export const INDEX_PATH = "data/index.jsonl.gz"

// Static hosts do not compress .jsonl on the way, so the file is stored
// compressed and unpacked here, line by line as it arrives.
export async function readIndexFile(
  body: ReadableStream<Uint8Array<ArrayBuffer>>
): Promise<LemmaIndex> {
  const text = body
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream())
  let header: IndexHeader | undefined
  const cards: IndexCard[] = []
  for await (const line of linesOf(text)) {
    if (header) cards.push(JSON.parse(line) as IndexCard)
    else header = JSON.parse(line) as IndexHeader
  }
  if (!header || header.count !== cards.length)
    throw new Error(
      `The index is incomplete: ${cards.length} of ${header?.count ?? "?"} records.`
    )
  return { header, cards }
}

async function* linesOf(text: ReadableStream<string>) {
  const reader = text.getReader()
  let rest = ""
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const lines = (rest + value).split("\n")
    rest = lines.pop() ?? ""
    yield* lines
  }
  if (rest) yield rest
}
