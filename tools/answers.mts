import { reviewedAnswers } from "./review.mts";
import { checkAnswers } from "./answer-project.mts";
import type { Queued } from "./candidates.mts";
import { disambiguate, ownerCount, signature, type Answer, type Recipe, type Registry, type Upstream } from "./card.ts";
import { definitions, harvest } from "./harvest.mts";
import { areaOf } from "./index-ecosystem.mts";
import { permissive } from "./licence.mts";
import { root, upstream } from "./paths.mts";

const tactics = new Set(["grind", "grind_qf", "omega", "simp", "first_of (omega, grind)"]);
const identifier = /^[\p{L}_][\p{L}\p{N}_?'!-]*$/u;

function upstreamMounts(imports: string[]) {
  const mount: Record<string, string> = {};
  for (const line of imports) {
    const match = /^from ([\w.]+) use (\S+(?: as \S+)?(?:, \S+(?: as \S+)?)*)$/.exec(line);
    const module = match?.[1] ?? "";
    const [name, crate, directory] = module.split(".");
    if (name === "std") mount.std = "antt/lib";
    else if (name === "native") mount.native = "antt/lib/native";
    else if (name === "RattleGenerated") mount.RattleGenerated = "rattle/logic/generated";
    else if (name === "Rattle" && ["core", "alloc", "std"].includes(crate) && directory === "specs") {
      mount["Rattle." + crate + ".specs"] = "rattle/library/" + crate + "/specs";
    } else if (name !== "Prim") throw new Error("Unexpected goal import: " + line);
  }
  return mount;
}

function application(recipe: Recipe, target: Registry | Upstream) {
  if (!target.imports || recipe.imports.at(-1) !== target.imports[0]) return false;
  const prefix = "grind (" + target.publicRoute.name;
  if (recipe.proof === prefix + ")") return true;
  if (!recipe.proof.startsWith(prefix + " ") || !recipe.proof.endsWith(")")) return false;
  const args = recipe.proof.slice(prefix.length + 1, -1).split(/[ ()\[\]]+/);
  return args.every(arg => !arg || arg === "+" || /^\d+$/.test(arg) || recipe.parameters.includes(arg));
}

export function answerCard(row: Queued, targets: Map<string, Registry | Upstream>): Answer {
  const { answer, status, source, witnesses, statement, fingerprint, owners } = row;
  const sources = [source, ...witnesses];
  if (!answer || !statement || /[\r\n]/.test(statement) || !permissive.has(source.licence ?? "") ||
      owners < 2 || owners !== ownerCount(sources)) throw new Error("Invalid answer evidence for " + fingerprint);
  const { imports, parameters, proof, name, target, unfold } = answer;
  if (!identifier.test(name) || !parameters.every(p => identifier.test(p)) ||
      (unfold !== undefined && !identifier.test(unfold))) throw new Error("Invalid binder or name for " + name);
  const goal = target ? imports.slice(0, -1) : imports;
  const mount = upstreamMounts(goal);
  const fact = signature(statement, definitions(goal.join("\n")));
  if (fingerprint !== fact.fingerprint) throw new Error("Changed goal or definitions for " + name);
  const card = {
    id: status === "tactic" ? "tactic." + name : "answer." + fingerprint, name, area: areaOf(fact.names), ...fact, rattle: upstream,
    sources, also_proved_by: owners, checked: true,
    imports, parameters, proof,
  };
  if (status === "tactic" && !target && !unfold && tactics.has(proof)) return { ...card, kind: status, mount };
  const kind = status === "registry" ? "rattle-lemmas" : "rattle";
  const id = target && status === "registry" ? "rattle_lemmas." + target[0].toUpperCase() + target.slice(1) : target;
  const lemma = id && targets.get(id);
  if (!lemma || !lemma.imports || lemma.kind !== kind || !application(answer, lemma)) {
    throw new Error("Invalid tactic or public application for " + name);
  }
  return {
    ...card, kind: lemma.kind, target: lemma.id, publicRoute: lemma.publicRoute,
    mount: { ...mount, ...lemma.mount }, ...(unfold && { unfold }),
  };
}

export function scratchModule(card: Answer) {
  const { imports, statement, parameters, proof, unfold } = card;
  // Harvest puts implicit universe parameters before the first arrow.
  const type = statement.replace(/^(\{[^ :{}]+\}) \u2192 /, "$1 : ");
  const header = "pub probe " + (type === statement ? ": " : "") + type;
  const body = ["probe", ...parameters, "=", proof].join(" ");
  const text = [...imports, header, ...(unfold ? ["unfolding " + unfold] : []), body, ""].join("\n");
  const heads = harvest(text);
  if (heads.length !== 1 || heads[0].statement !== statement) throw new Error("Changed probe for " + card.name);
  return text;
}

export function checkedAnswers(declarations: Upstream[], registry: Registry[], library = root) {
  const targets = new Map([...declarations, ...registry].map(card => [card.id, card]));
  const standalone = new Map<string, string>(), local = new Map<string, string>();
  const cards: Answer[] = [];
  for (const row of reviewedAnswers()) {
    const card = answerCard(row, targets);
    const name = "Q" + card.fingerprint;
    if (standalone.has(name) || local.has(name)) throw new Error("Duplicate answer " + card.name);
    (card.kind === "rattle-lemmas" ? local : standalone).set(name, scratchModule(card));
    cards.push(card);
  }
  disambiguate(cards);
  checkAnswers(standalone, false);
  checkAnswers(local, true, library);
  return cards;
}
