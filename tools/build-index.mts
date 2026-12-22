import { writeCounts } from "./counts.mts";
import { setupLibrary } from "./setup.mts";
import { checkedAnswers } from "./answers.mts";
import { indexRegistry } from "./registry.mts";
import { writeIndex } from "./index-files.mts";
import { indexEcosystem } from "./index-ecosystem.mts";
import { indexUpstream } from "./index-upstream.mts";

setupLibrary();

export const inventory = indexUpstream();
const { cards: declarations, projects, reexports } = inventory;
export const families = indexEcosystem(declarations);
const registry = indexRegistry(declarations, families);
const answers = checkedAnswers(declarations, registry);
writeIndex(declarations, projects, reexports, families, registry, answers);
writeCounts();
