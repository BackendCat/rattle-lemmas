import "./setup.mts";
import { indexRegistry } from "./registry.mts";
import { writeIndex } from "./index-files.mts";
import { indexEcosystem } from "./index-ecosystem.mts";
import { indexUpstream } from "./index-upstream.mts";

const { cards: declarations, projects } = indexUpstream();
const families = indexEcosystem(declarations);
const registry = indexRegistry(declarations, families);
writeIndex(declarations, projects, families, registry);
