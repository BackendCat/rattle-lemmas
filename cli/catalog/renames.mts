export interface Rename {
  old: string;
  new: string;
  version: string;
}

export const renames: Rename[] = [];

export function renamed(name: string) {
  return renames.find((r) => r.old === name || r.old.split('.').at(-1) === name);
}

export function notice(rename?: Rename) {
  return rename ? { renamedFrom: rename.old } : {};
}
