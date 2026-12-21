import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Lemma } from "./card.ts";
import { indexEcosystem } from "./index-ecosystem.mts";
import { indexUpstream } from "./index-upstream.mts";
import { checkout, root, upstream } from "./paths.mts";

function code(value: string): string {
  return "\x60" + value.replaceAll("|", "\\|") + "\x60";
}

const originalPaths = new Map<string, string>();
function originalPath(path: string): string {
  if (!originalPaths.has(path)) {
    originalPaths.set(path, relative(realpathSync(checkout), realpathSync(join(checkout, path))));
  }
  return originalPaths.get(path)!;
}

function sourceLink(card: Lemma): string {
  const source = "path" in card
    ? { repo: "anthropics/rattle", commit: upstream, path: originalPath(card.path), line: card.line }
    : card.sources["witness" in card ? card.witness ?? 0 : 0];
  const path = source.path.split("/").map(encodeURIComponent).join("/");
  const url = "https://github.com/" + source.repo + "/blob/" + source.commit + "/" + path;
  return "[" + code(card.name) + "](" + url + "#L" + source.line + ")";
}

function markdown(cards: Lemma[]): string {
  const lines = [
    "# Lemmas", "", "Pinned upstream " + code(upstream) + ".",
    "", "Import routes are inferred from exports. No checker was run.",
    "Family rows link to ecosystem witnesses. Hidden rows have no public import.",
    "Mount paths in lemmas.json are relative to the checkout. Rattle specs",
    "require the generated Rattle project. See docs/INDEX.md for setup.", "",
  ];
  const areas = new Map<string, Lemma[]>();
  for (const card of cards) {
    if (!areas.has(card.area)) areas.set(card.area, []);
    areas.get(card.area)!.push(card);
  }
  for (const area of [...areas.keys()].sort()) {
    lines.push("## " + area, "", "| Name | Home | Import | Statement | Owners |", "|---|---|---|---|---:|");
    for (const card of areas.get(area)!) {
      const route = card.import ? code(card.import) : "-";
      const statement = card.statement ? code(card.statement) : "Link only";
      lines.push("| " + [sourceLink(card), card.home, route, statement, card.also_proved_by].join(" | ") + " |");
    }
    lines.push("");
  }
  return lines.join("\n");
}

const declarations = indexUpstream();
const families = indexEcosystem(declarations);
const cards = [...declarations, ...families];
const directory = join(root, "index");
mkdirSync(directory, { recursive: true });
writeFileSync(join(directory, "lemmas.json"), JSON.stringify(cards, null, 2) + "\n");
writeFileSync(join(directory, "LEMMAS.md"), markdown(cards));
const imports = declarations.filter(c => c.home === "upstream").length;
console.log(declarations.length, "upstream lemmas,", imports, "importable,",
  declarations.length - imports, "hidden,", families.length, "ecosystem families");
