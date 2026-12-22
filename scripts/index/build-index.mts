import { writeCounts } from "./counts.mts";
import { setupLibrary } from "../../cli/setup/setup.mts";
import { checkedAnswers } from "../library/answers.mts";
import { indexRegistry } from "../library/registry.mts";
import { writeIndex } from "./index-files.mts";
import { indexEcosystem } from "./index-ecosystem.mts";
import { indexUpstream } from "./index-upstream.mts";

setupLibrary();

export const inventory = indexUpstream();
const { cards: declarations } = inventory;
export const families = indexEcosystem(declarations);
const registry = indexRegistry(declarations, families);
const answers = checkedAnswers(declarations, registry);
export const bindings = writeIndex(inventory, families, registry, answers);
writeCounts();
