/**
 * Empties `dist/` before a build, so that a renamed module does not stay in the package.
 * @module
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../cli/paths.mts';

rmSync(join(ROOT, 'dist'), { recursive: true, force: true });
