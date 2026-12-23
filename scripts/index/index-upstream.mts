/**
 * Reads every lemma of the pinned Rattle checkout from its source files, with the public
 * import of each lemma that has one.
 * @module
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join, posix, relative as relativePath } from 'node:path';
import { disambiguate, Kind, type Route, type Upstream } from '../../cli/catalog/card.mts';
import { signature } from '../../cli/catalog/fingerprint.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM, verifyCheckout } from '../../cli/paths.mts';
import {
  avoidLevelCapture,
  definitions,
  moduleArgs,
  moduleParameters,
  readHeads,
  type Section,
  stripComments,
} from '../shared/declarations.mts';
import { importFile } from './consumer-files.mts';

export interface Inventory {
  cards: Upstream[];
  projects: Project[];

  /** The importable lemmas whose statement repeats parameters of a module or of a section. */
  parameterized: Set<Upstream>;

  /** The sections around each lemma whose statement can use notation that they open. */
  sections: Map<Upstream, Section[]>;

  /** The definition behind each public name that differs from it. */
  reexports: Record<string, string>;
}

/** An `antt-project.json` with all its paths relative to the checkout. */
export interface Project {
  name: string;
  mounts: Record<string, string>;
  'native-extensions'?: string[];
  axioms?: string[];
}

interface Module {
  sourcePath: string;
  licence: string | null;
  path: string;
  name: string;
  area: string;
  mount: Record<string, string>;
  source: string;
  parameters: string;
  isRoot: boolean;
}

/** The licences of third-party files, as reviewed at one revision of Rattle. */
interface ReviewedLicences {
  upstream: string;
  files: Record<string, string>;
}

/** The public lemmas whose statement a consumer cannot repeat, at one revision of Rattle. */
export interface Unprintable {
  upstream: string;

  /** Ids of those that can be imported. */
  asWritten: string[];

  /** The modules that are missing for the import, by the id of the lemma. */
  refused: Record<string, string[]>;
}

const AS_WRITTEN =
  'The statement is shown as written inside its section and may rely on what the section opens.';

export function indexUpstream(unprintable = readUnprintable()): Inventory {
  const { files, projects } = readModules();
  const { asWritten, refused } = unprintable;
  const { resolve, reexports } = publicImports(files);
  const cards: Upstream[] = [];
  const parameterized = new Set<Upstream>();
  const sectioned = new Map<Upstream, Section[]>();

  for (const file of files) {
    const names = definitions(file.source, file.name);
    const modules = importedModules(file.source);
    for (const { name, statement, written, line, exported, sections } of readHeads(file.source)) {
      const sourceName = `${file.name}.${name}`;
      const missing = refused[sourceName];
      const resolved = exported && !missing ? resolve(file, name) : undefined;
      const parameters = resolved && (file.parameters || resolved.parameters);
      const isAsWritten = asWritten.includes(sourceName);
      const type = parameters ? avoidLevelCapture(statement, parameters) : statement;
      const card = {
        id: sourceName,
        name,
        area: file.area,
        module: file.name,
        path: file.path,
        ...(file.sourcePath !== file.path && { sourcePath: file.sourcePath }),
        line,
        licence: file.licence,
        ...signature(isAsWritten ? written : type, names),
        rattle: UPSTREAM,
        checked: false,
        sources: [],
        alsoProvedBy: 0,
      };

      if (!resolved) {
        const uses = card.names.map((used) => expandName(used, modules));
        const isExpanded = uses.some((used, index) => used !== card.names[index]);
        const expanded = isExpanded && { uses: [...new Set(uses)].sort() };
        const notice = missing && { notice: refusal(file.name, missing) };
        cards.push({ ...card, kind: Kind.RATTLE_PRIVATE, ...expanded, ...notice });
        continue;
      }

      const notice = isAsWritten && { notice: AS_WRITTEN };
      const declaration: Upstream = { ...card, kind: Kind.RATTLE, ...resolved.route, ...notice };
      if (parameters) {
        declaration.moduleParameters = parameters;
        declaration.importFile = importFile(declaration, parameters);
      }
      if (parameters || sections.length > 0) {
        parameterized.add(declaration);
      }
      if (sections.some(({ notation }) => notation.length > 0)) {
        sectioned.set(declaration, sections);
      }
      cards.push(declaration);
    }
  }
  disambiguate(cards);
  return { cards, projects, parameterized, sections: sectioned, reexports };
}

function readUnprintable(): Unprintable {
  const unprintable = readJson<Unprintable>(join(ROOT, 'data/rattle/unprintable.json'));
  if (unprintable.upstream !== UPSTREAM) {
    throw new Error('Run scripts/checks/audit-sections.mts for the current pin');
  }
  return unprintable;
}

function refusal(module: string, missing: string[]): string {
  return (
    `Rattle exports it from ${module}, but a standalone AnTT project cannot import it: ` +
    `the module needs ${missing.join(', ')}, which a Rattle crate supplies.`
  );
}

function readModules() {
  verifyCheckout();
  const tracked = execFileSync('git', ['-C', CHECKOUT, 'ls-files', 'antt/lib', 'rattle/library'], {
    encoding: 'utf8',
    maxBuffer: 8 << 20,
  });
  const reviewed = readJson<ReviewedLicences>(join(ROOT, 'data/rattle/licences.json'));
  const checkoutPath = realpathSync(CHECKOUT);
  const projects = new Map<string, Project>();
  const files: Module[] = [];

  for (const path of tracked.trim().split('\n')) {
    const place = libraryFile(path, projects) ?? crateFile(path);
    if (!place) continue;

    const { prefix, directory, relative, area } = place;
    const sourcePath = relativePath(checkoutPath, realpathSync(join(CHECKOUT, path)));
    const text = readFileSync(join(CHECKOUT, sourcePath), 'utf8');
    const source = stripComments(text);
    const isRoot = relative === 'Lib';
    files.push({
      path,
      sourcePath,
      licence: licenceOf(sourcePath, text, reviewed),
      name: isRoot ? prefix : `${prefix}.${relative.replaceAll('/', '.')}`,
      source,
      mount: { [prefix]: directory },
      area,
      parameters: moduleParameters(source),
      isRoot,
    });
  }

  return { files, projects: [...projects.values()] };
}

/** Notes the project of the file, once for all its files. */
function libraryFile(path: string, projects: Map<string, Project>) {
  const match = /^(antt\/lib(?:\/[^/]+)*)\/src\/(.+)\.antt$/.exec(path);
  if (!match) return;

  const [, directory, relative] = match;
  const project = projects.get(directory) ?? readProject(directory);
  projects.set(directory, project);
  return { prefix: project.name, directory, relative, area: relative.split('/')[0] };
}

function crateFile(path: string) {
  const match = /^rattle\/library\/([^/]+)\/(proofs|specs)\/(.+)\.antt$/.exec(path);
  if (!match) return;

  const [, crate, tree, relative] = match;
  const prefix = `Rattle.${crate}${tree === 'proofs' ? '.crate.proofs' : '.specs'}`;
  return { prefix, directory: `rattle/library/${crate}/${tree}`, relative, area: prefix };
}

function readProject(directory: string): Project {
  const manifest = join(CHECKOUT, directory, 'antt-project.json');
  const project = readJson<Omit<Project, 'mounts'> & Partial<Project>>(manifest);

  // All paths in the index share the checkout root, even for nested projects.
  const mounts = { [project.name]: directory };
  for (const [name, path] of Object.entries(project.mounts ?? {})) {
    mounts[name] = posix.join(directory, path);
  }

  return { ...project, mounts };
}

/** Third-party files follow antt/NOTICE.md and rattle/NOTICE at the reviewed pin. */
function licenceOf(sourcePath: string, text: string, reviewed: ReviewedLicences) {
  if (!sourcePath.includes('/third_party/')) {
    return /^-- SPDX-License-Identifier: (.+)$/m.exec(text)?.[1] ?? null;
  }
  if (reviewed.upstream !== UPSTREAM) {
    return null;
  }
  return reviewed.files[sourcePath] ?? null;
}

/**
 * Private files such as std.List.Basic export individual lemmas via std.List.
 * Follow both module aliases and named re-exports, retaining the original path.
 */
function publicImports(files: Module[]) {
  const byName = new Map(files.map((file) => [file.name, file]));
  const { exports, wildcards } = reexportsOf(files, byName);
  const paths = publicPaths(files, byName);

  function resolve(file: Module, name: string) {
    const routes: Route[] = [{ module: file.name, name }];
    const seen = new Set<string>();
    for (const route of routes) {
      const key = `${route.module}.${route.name}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const path = paths.get(route.module);
      if (path) {
        return publicImport(byName.get(route.module)!, { module: path, name: route.name });
      }

      routes.push(...(exports.get(key) ?? []));
      for (const module of wildcards.get(route.module) ?? []) {
        routes.push({ module, name: route.name });
      }
    }

    return;
  }

  return { resolve, reexports: aliasTable(exports, paths, byName) };
}

function publicImport({ parameters, mount }: Module, publicRoute: Route) {
  const { module, name } = publicRoute;
  const imports = [`from ${module}${moduleArgs(parameters)} use ${name}`];
  return { parameters, route: { publicRoute, imports, mount } };
}

/** Finds which modules export a name of another module, and which export all its names. */
function reexportsOf(files: Module[], byName: Map<string, Module>) {
  const reexport =
    /^(?:unfoldable |abbrev )?pub from (\S+)[^\n]*? use[ \t]*((?:[^\n]*)(?:\n[ \t]+[^\n]*)*)/gm;
  const exports = new Map<string, Route[]>();
  const wildcards = new Map<string, string[]>();

  for (const file of files) {
    for (const [, written, items] of file.source.matchAll(reexport)) {
      const child = `${file.name}.${written}`;
      const origin = byName.has(child) ? child : written;
      for (const item of items.split(',')) {
        const [name, alias = name] = item.trim().split(/\s+as\s+/);
        if (name === '*') {
          const modules = wildcards.get(origin) ?? [];
          modules.push(file.name);
          wildcards.set(origin, modules);
          continue;
        }

        const key = `${origin}.${name}`;
        const routes = exports.get(key) ?? [];
        routes.push({ module: file.name, name: alias });
        exports.set(key, routes);
      }
    }
  }

  return { exports, wildcards };
}

/** Finds the path by which a consumer can import each public module. */
function publicPaths(files: Module[], byName: Map<string, Module>): Map<string, string> {
  const paths = new Map<string, string>();
  for (const file of files) {
    if (file.isRoot && !file.path.includes('/proofs/')) {
      paths.set(file.name, file.name);
    }
  }

  // Prefer the defining module when it is public, even if a shorter alias
  // appears earlier in the traversal.
  for (const name of paths.keys()) {
    const file = byName.get(name)!;
    for (const [, child] of file.source.matchAll(/^pub mod (\S+)/gm)) {
      const target = `${name}.${child}`;
      if (byName.has(target)) {
        paths.set(target, target);
      }
    }
  }

  const childOrAlias = /^pub (mod|use) (\S+)(?: as (\S+))?/gm;
  for (const [name, path] of paths) {
    const file = byName.get(name);
    if (!file) continue;
    for (const [, keyword, target, alias] of file.source.matchAll(childOrAlias)) {
      const child = keyword === 'mod' ? `${name}.${target}` : target;
      if (!paths.has(child)) {
        paths.set(child, `${path}.${alias ?? target.split('.').at(-1)}`);
      }
    }
  }

  return paths;
}

function aliasTable(
  exports: Map<string, Route[]>,
  paths: Map<string, string>,
  byName: Map<string, Module>,
): Record<string, string> {
  const aliases: Record<string, string> = {};
  for (const [origin, routes] of exports) {
    for (const { module, name } of routes) {
      if (!name || /\s/.test(name)) continue;
      aliases[`${module}.${name}`] = origin;
      const path = paths.get(module);
      if (path) {
        aliases[`${path}.${name}`] = origin;
      }
    }
  }

  for (const [module, path] of paths) {
    const file = byName.get(module);
    if (!file || module === path) continue;
    for (const name of definitions(file.source, module).values()) {
      if (name.startsWith(`${module}.`)) {
        aliases[path + name.slice(module.length)] = name;
      }
    }
  }

  return aliases;
}

/**
 * Private source links include crate proofs without generated projects.
 * Expand file imports here as well, without changing reviewed identities.
 */
function importedModules(source: string): Map<string, string> {
  const modules = new Map<string, string>();
  const pattern = /^(?:pub[ \t]+)?use[ \t]+(\S+)(.*)$/gm;
  for (const [, path, rest] of source.matchAll(pattern)) {
    const alias = /\bas\s+(\S+)\s*$/.exec(rest)?.[1] ?? path.split('.').at(-1)!;
    modules.set(alias, path);
  }
  return modules;
}

function expandName(name: string, modules: Map<string, string>): string {
  const dot = name.indexOf('.');
  if (dot <= 0) return name;

  const path = modules.get(name.slice(0, dot));
  return path ? path + name.slice(dot) : name;
}
