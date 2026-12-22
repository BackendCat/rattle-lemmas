import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { extractCore, vendor, verifyVendor } from "../../cli/setup/core.mts";
import { verifyCheckout } from "../../cli/paths.mts";

verifyCheckout();
const files = extractCore();
for (const [name, source] of files) {
  const path = join(vendor, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source);
}
verifyVendor(vendor, files);
