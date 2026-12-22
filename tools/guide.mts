import { join } from "node:path";
import type { Answer, Lemma } from "./card.ts";
import { readJson, root, upstream as pin } from "./paths.mts";
import { applicationSummary, createSubstituteLookup, proofSteps, withStatus } from "./rank.mts";

const { version } = readJson<{ version: string }>(join(root, "package.json"));
const registrySetup = import.meta.url.endsWith(".mjs")
  ? `With Git supporting --revision, run in the consumer directory:\n` +
    `npm install rattle-lemmas@${version}\n` +
    `git clone --depth 1 --revision ${pin} --no-tags https://github.com/anthropics/rattle.git rattle\n` +
    'RATTLE_UPSTREAM="$PWD/rattle" node_modules/.bin/rattle-lemmas setup\n' +
    "Resolve registry project mounts from node_modules/rattle-lemmas. Mount rattle_lemmas there."
  : "Run npm ci and RATTLE_UPSTREAM=/path/to/pinned/rattle npx tsx tools/setup.mts in the rattle-lemmas checkout. " +
    "Resolve registry project mounts from that root. Mount rattle_lemmas there.";

const registryProject = readJson<{ mounts: Record<string, string>; "native-extensions": string[] }>(
  join(root, "antt-project.json"));
const projects = readJson<Record<string, object>>(join(root, "index/projects.json"));

function registryGuide(card: Extract<Lemma, { home: "registry" }>) {
  const { id, home, upstream, status, mount } = withStatus(card);
  return {
    id, home, upstream, status, mount, import: card.import,
    project: {
      mounts: { ...mount, ...registryProject.mounts },
      "native-extensions": registryProject["native-extensions"],
    },
    setup: registrySetup + " For generated projects set RATTLE_CORE to the same core " +
      "specs project during setup and mount rattle_lemmas at the resulting .cache/generated directory. " +
      "Keep generated mounts including RattleGenerated. Enable nat, char and string.",
  };
}

function proofGuide(card: Answer) {
  const generated = Object.keys(card.mount).some(key => key.startsWith("Rattle"));
  const setup = [
    card.home === "registry" && registrySetup,
    generated && "Use the generated Rattle project for Rattle specs and Prelude imports.",
    "Resolve upstream mounts from the pinned checkout. Enable nat. Copy imports and use the proof with the listed parameters.",
    card.unfold && "Put unfolding " + card.unfold + " under the signature.",
  ].filter(Boolean).join(" ");
  return {
    setup,
    ...(!generated && { project: {
      mounts: { std: "antt/lib", native: "antt/lib/native", ...card.mount },
      "native-extensions": ["nat"],
    } }),
  };
}

function declarationGuide(card: Lemma) {
  const { id, home, upstream, status, mount } = withStatus(card);
  const info = { id, home, upstream, status };
  if (home === "upstream-hidden") {
    return { ...info, reason: "No public import. Look for a public equivalent or prove it locally." };
  }
  if (home === "link-only") {
    return { ...info, reason: "No indexed import. Prove the fact locally." };
  }
  if (card.home === "tactic") return { ...info, mount, ...proofSteps(card), ...proofGuide(card) };
  const route = { ...info, import: card.import, mount };
  if (card.home === "registry") return registryGuide(card);
  const [namespace] = Object.keys(mount);
  if (namespace.startsWith("Rattle.")) {
    return {
      ...route,
      setup: "Use the generated Rattle project for " + namespace +
        ". The source directory alone lacks generated types. Supply any module arguments in scope.",
    };
  }
  return {
    ...route,
    project: projects[namespace],
    setup: "Resolve mounts from the pinned checkout, then make them relative to your antt-project.json. " +
      "Merge mounts and native extensions. Review any declared axioms before relying on this project.",
  };
}

export function createImportGuide(cards: Lemma[]) {
  const substitute = createSubstituteLookup(cards);
  return function importGuide(card: Lemma) {
    card = substitute(card) ?? card;
    const route = declarationGuide(card);
    if (!("applications" in card) || !card.applications) return route;
    const applications = card.applications.map(goal => ({ ...applicationSummary(goal), ...proofGuide(goal) }));
    return { ...route, applications };
  };
}
