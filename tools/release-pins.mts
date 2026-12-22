import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readJson } from "./paths.mts";

export function checkReleasePins(directory: string) {
  const { version } = readJson<{ version: string }>(join(directory, "package.json"));
  for (const file of ["README.md", "skill/SKILL.md"]) {
    const text = readFileSync(join(directory, file), "utf8");
    const examples = [...text.matchAll(/\brattle-lemmas@([^\s`"'()]+)/g)];
    if (!examples.length || examples.some(([, pin]) => pin !== version)) {
      throw new Error(file + " must use rattle-lemmas@" + version);
    }
    const refs = [...text.matchAll(/github\.com\/BackendCat\/rattle-lemmas\/blob\/([^/]+)\//g)]
      .map(match => match[1]).filter(ref => !/^[a-f0-9]{40}$/.test(ref));
    if ((file === "README.md" && !refs.length) || refs.some(ref => ref !== "v" + version)) {
      throw new Error(file + " release links must use v" + version);
    }
  }
}
