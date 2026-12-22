import { aliases } from "../release/public.mts";
import { setupLibrary } from "../../cli/setup/setup.mts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { indexEcosystem } from "../index/index-ecosystem.mts";
import { indexUpstream } from "../index/index-upstream.mts";
import { root } from "../../cli/paths.mts";
import { checkedCards } from "./registry.mts";

setupLibrary();
aliases(root, true);

const { cards } = indexUpstream();
const registry = checkedCards(cards, indexEcosystem(cards));
const directory = join(root, "data/cards");
mkdirSync(directory, { recursive: true });
for (const card of registry) {
  writeFileSync(join(directory, card.id + ".json"), JSON.stringify(card, null, 2) + "\n");
}
