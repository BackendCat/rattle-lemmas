export function lemmaCount(count: number) {
  return `${count} ${count === 1 ? "lemma" : "lemmas"}`
}

export function licenceText(licences: string[]) {
  return licences.join(", ") || "no licence found"
}
