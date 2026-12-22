import { join } from "node:path";
import { sha256, type Lemma } from "../catalog/card.mts";
import { readJson, release, root } from "../paths.mts";
import * as rank from "./rank.mts";

export function createQuery(cards: Lemma[]) {
  return rank.createQuery(cards, sha256, reexports());
}

export function createSearch(cards: Lemma[]) {
  return rank.createSearch(cards, sha256, release, reexports());
}

function reexports() {
  return readJson<Record<string, string>>(join(root, "data/index/reexports.json"));
}
