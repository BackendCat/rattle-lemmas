import { mkdirSync, realpathSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { extractCore, extractPrelude } from "./core.mts";
import { checkout, root, verifyCheckout } from "./paths.mts";

const cache = join(root, ".cache");

function mount(name: string, directory: string) {
  const link = join(cache, name);
  const temporary = link + "." + process.pid;
  symlinkSync(realpathSync(directory), temporary, "dir");
  renameSync(temporary, link);
}

verifyCheckout();
mkdirSync(cache, { recursive: true });
mount("upstream", checkout);
mount("core", process.env.RATTLE_CORE ?? extractCore());
extractPrelude();
