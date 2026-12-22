import { join, posix } from "node:path";
import type { Answer, Lemma } from "./card.ts";
import { readJson, root, upstream as pin } from "./paths.mts";
import { applicationSummary, createSubstituteLookup, proofSteps, withStatus } from "./rank.mts";

type Mounts = Record<string, string>;
type Project = { mounts: Mounts; "native-extensions"?: string[]; axioms?: string[] };
type Layout = "npm" | "checkout";

const { version } = readJson<{ version: string }>(join(root, "package.json"));
const registry = readJson<Project>(join(root, "antt-project.json"));
const projects = readJson<Record<string, Project>>(join(root, "index/projects.json"));
const locate = `git clone --depth 1 --revision ${pin} --no-tags https://github.com/anthropics/rattle.git rattle`;
const check = "antt check src";

function relativeTo(directory: string, mounts: Mounts) {
  return Object.fromEntries(Object.entries(mounts).map(([key, path]) => [key, posix.join(directory, path)]));
}

function registrySettings(layout: Layout) {
  const npm = layout === "npm";
  const directory = npm ? "node_modules/rattle-lemmas" : "../rattle-lemmas";
  const install = npm ? `npm install rattle-lemmas@${version}` : "(cd ../rattle-lemmas && npm ci)";
  const setup = npm ? 'RATTLE_UPSTREAM="$PWD/rattle" node_modules/.bin/rattle-lemmas setup'
    : '(cd ../rattle-lemmas && RATTLE_UPSTREAM="$OLDPWD/rattle" npx tsx tools/setup.mts)';
  const mount = { rattle_lemmas: directory };
  return {
    mount,
    project: {
      mounts: { ...mount, ...relativeTo(directory, registry.mounts) },
      "native-extensions": registry["native-extensions"],
    },
    steps: { install, locate, setup, check },
    setup: "From the consumer directory, use a clean pinned checkout at rattle/ or clone it with Git supporting --revision.\n" +
      [install, locate, setup].join("\n") +
      "\nMerge project into antt-project.json. Repeat setup after reinstalling. " +
      "For generated projects set RATTLE_CORE to the same core specs project during setup and mount rattle_lemmas " +
      "at the printed .cache/generated directory. Keep generated mounts including RattleGenerated. Enable nat, char and string.",
  };
}

function upstreamSettings(mount: Mounts, project: Project) {
  return {
    mount: relativeTo("rattle", mount),
    project: { ...project, mounts: relativeTo("rattle", project.mounts) },
    steps: { locate, check },
    setup: "Use the pinned checkout at rattle/ beside antt-project.json. Merge project into that file. " +
      "Review any declared axioms before relying on this project.",
  };
}

function proofGuide(card: Answer, layout: Layout) {
  const instructions = " Copy imports and use the proof with the listed parameters." +
    (card.unfold ? " Put unfolding " + card.unfold + " under the signature." : "");
  const generated = Object.keys(card.mount).some(key => key.startsWith("Rattle"));
  const settings = card.home === "registry" ? registrySettings(layout) : upstreamSettings(card.mount, {
    mounts: { std: "antt/lib", native: "antt/lib/native", ...card.mount }, "native-extensions": ["nat"],
  });
  if (generated) {
    const registrySetup = card.home === "registry" ? settings.setup + " " : "";
    return {
      mount: card.mount,
      setup: registrySetup + "Use the generated Rattle project for Rattle specs and Prelude imports." + instructions,
    };
  }
  return { ...settings, setup: settings.setup + instructions };
}

function declarationGuide(card: Lemma, layout: Layout) {
  const { id, home, upstream, status, mount } = withStatus(card);
  const info = { id, home, upstream, status };
  if (home === "upstream-hidden") {
    return { ...info, reason: "No public import. Look for a public equivalent or prove it locally." };
  }
  if (home === "link-only") {
    return { ...info, reason: "No indexed import. Prove the fact locally." };
  }
  if (card.home === "tactic") return { ...info, ...proofSteps(card), ...proofGuide(card, layout) };
  const route = { ...info, import: card.import };
  if (card.home === "registry") return { ...route, ...registrySettings(layout) };
  const [namespace] = Object.keys(mount);
  if (namespace.startsWith("Rattle.")) {
    return {
      ...route, mount,
      setup: "Use the generated Rattle project for " + namespace +
        ". The source directory alone lacks generated types. Supply any module arguments in scope.",
    };
  }
  return { ...route, ...upstreamSettings(mount, projects[namespace]) };
}

export function createImportGuide(cards: Lemma[], layout: Layout = import.meta.url.endsWith(".mjs") ? "npm" : "checkout") {
  const substitute = createSubstituteLookup(cards);
  return function importGuide(card: Lemma) {
    card = substitute(card) ?? card;
    const route = declarationGuide(card, layout);
    if (!("applications" in card) || !card.applications) return route;
    const applications = card.applications.map(goal => ({ ...applicationSummary(goal), ...proofGuide(goal, layout) }));
    return { ...route, applications };
  };
}
