import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { verifyCheckout } from '../../cli/paths.mts';
import { extractCore, VENDOR_DIRECTORY, verifyVendor } from '../../cli/setup/core.mts';

verifyCheckout();
const files = extractCore();
for (const [name, source] of files) {
  const path = join(VENDOR_DIRECTORY, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source);
}
verifyVendor(VENDOR_DIRECTORY, files);
