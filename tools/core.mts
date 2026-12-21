import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { checkout, root } from "./paths.mts";

// Like rattle/reference/mounts, expose only the closure of the definitions
// standalone AnTT needs. Copy the actual declarations, including equations.
export function extractCore() {
  const core = join(root, ".cache/extracted-core");
  function write(file: string, content: string) {
    const path = join(core, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  function extract(area: string, imports: string[], names: string[]) {
    const path = "rattle/library/core/specs/" + area + ".antt";
    const source = readFileSync(join(checkout, path), "utf8");
    const lines = source.split("\n");
    const blocks = source.split("\n\n");
    const definitions = names.map(name => {
      const block = blocks.find(b => b.includes("pub " + name + " :") ||
        b.includes("pub data " + name + " :"));
      if (!block) throw new Error("Missing " + name + " in " + path);
      return block;
    });
    const uses = lines.filter(line => imports.includes(line.split(" ")[1]) && line.startsWith("from "));
    const notice = lines.slice(0, 2).join("\n") + "\n-- Extracted from " + path;
    write("src/" + area + ".antt", [notice, uses.join("\n"), ...definitions].join("\n\n") + "\n");
  }

  write("antt-project.json", JSON.stringify({
    name: "MountedCore",
    mounts: { std: "../upstream/antt/lib", native: "../upstream/antt/lib/native" },
    "native-extensions": ["nat"],
  }));
  write("src/Lib.antt", "pub mod Numbers\npub mod Traits\n");
  write("src/Numbers.antt", "pub mod Bits\npub mod Decimal\n");
  write("src/Traits.antt", "pub mod Cmp\n");
  extract("Numbers/Bits", ["Prim.Native.Nat", "native.List", "std.List"],
    ["little_endian", "big_endian", "of_little_endian", "of_big_endian"]);
  extract("Numbers/Decimal", ["Prim.Native.Nat", "native.Bool", "std.Bool", "std.List"],
    ["digit", "digits_within"]);
  extract("Traits/Cmp", ["Prim.Native.Nat", "native.Bool", "std.Bool"],
    ["Ordering", "by_tests", "nat_cmp"]);
  return core;
}
