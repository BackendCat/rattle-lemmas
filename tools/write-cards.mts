import { aliases } from "./public.mts";
import { setupLibrary } from "./setup.mts";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { indexEcosystem } from "./index-ecosystem.mts";
import { indexUpstream } from "./index-upstream.mts";
import { root } from "./paths.mts";
import { checkedCards } from "./registry.mts";

setupLibrary();
aliases(root, true);

const { cards } = indexUpstream();
const registry = checkedCards(cards, indexEcosystem(cards));
const directory = join(root, "cards");
mkdirSync(directory, { recursive: true });
for (const card of registry) {
  writeFileSync(join(directory, card.id + ".json"), JSON.stringify(card, null, 2) + "\n");
}
