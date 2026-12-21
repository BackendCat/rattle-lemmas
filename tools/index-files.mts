import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Answer, Family, Lemma, Registry, Upstream } from "./card.ts";
import type { indexUpstream } from "./index-upstream.mts";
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
  if ("family" in card) {
    return "[" + code(card.name) + "](../src/" + card.area + ".antt#L" + card.line + ")";
  }
  const source = "path" in card
    ? { repo: "anthropics/rattle", commit: upstream, path: originalPath(card.path), line: card.line }
    : card.sources["witness" in card ? card.witness ?? 0 : 0];
  const path = source.path.split("/").map(encodeURIComponent).join("/");
  const url = "https://github.com/" + source.repo + "/blob/" + source.commit + "/" + path;
  return "[" + code(card.name) + "](" + url + "#L" + source.line + ")";
}

function groupByArea(cards: Lemma[]) {
  const areas = new Map<string, Lemma[]>();
  for (const card of cards) {
    if (!areas.has(card.area)) areas.set(card.area, []);
    areas.get(card.area)!.push(card);
  }
  return [...areas.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}

function markdown(areas: [string, Lemma[]][]): string {
  const lines = [
    "# Lemmas", "", "Pinned upstream " + code(upstream) + ".",
    "", "Registry imports and proof lines are checked. Other upstream routes are inferred from exports.",
    "Family rows link to ecosystem witnesses. Hidden rows have no public import.",
    "Registry mounts use this repository. Upstream mounts use the Rattle checkout. Rattle specs",
    "require the generated Rattle project. See docs/INDEX.md for setup.", "",
  ];
  for (const [area, cards] of areas) {
    lines.push("## " + area, "", "| Name | Home | Import or proof | Statement | Owners |", "|---|---|---|---|---:|");
    for (const card of cards) {
      const lines = "proof" in card ? [...card.imports, ...(card.unfold ? ["unfolding " + card.unfold] : []), card.proof]
        : card.import ? [card.import] : [];
      const route = lines.map(code).join("<br>") || "-";
      const statement = card.statement ? code(card.statement) : "Link only";
      lines.push("| " + [sourceLink(card), card.home, route, statement, card.also_proved_by].join(" | ") + " |");
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function writeIndex(declarations: Upstream[], projects: ReturnType<typeof indexUpstream>["projects"],
    families: Family[], registry: Registry[], answers: Answer[]) {
  const areas = groupByArea([...declarations, ...families, ...registry, ...answers]);
  const directory = join(root, "index");
  mkdirSync(directory, { recursive: true });
  for (const [area, cards] of areas) {
    writeFileSync(join(directory, area + ".json"), JSON.stringify(cards, null, 2) + "\n");
  }
  const manifest = areas.map(([area]) => area);
  const setup = Object.fromEntries(projects.map(({ name, ...config }) => [name, config]));
  writeFileSync(join(directory, "projects.json"), JSON.stringify(setup, null, 2) + "\n");
  writeFileSync(join(directory, "areas.json"), JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(directory, "LEMMAS.md"), markdown(areas));
  const imports = declarations.filter(c => c.home === "upstream").length;
  console.log(declarations.length, "upstream lemmas,", imports, "importable,",
    declarations.length - imports, "hidden,", families.length, "ecosystem families,", registry.length, "checked registry lemmas,",
    answers.length, "checked proof lines");
}
