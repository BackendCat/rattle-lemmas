/**
 * The project file of AnTT, `antt-project.json`, as far as this package reads and writes it.
 * @module
 */

export const PROJECT_FILE = 'antt-project.json';

/** Generated Rattle code uses characters and strings, the standard library only numbers. */
export const NAT_EXTENSIONS = ['nat'];
export const GENERATED_EXTENSIONS = ['nat', 'char', 'string'];

/** What an AnTT project mounts from a Rattle checkout, by its path there. */
export const STD_PATH = 'antt/lib';
export const NATIVE_PATH = 'antt/lib/native';
export const GENERATED_PATH = 'rattle/logic/generated';

/** Library directories by the name that imports use. */
export type Mounts = Record<string, string>;

export interface Project {
  name?: string;
  mounts: Mounts;
  'native-extensions'?: string[];
  axioms?: string[];
}
