import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join, posix, relative as relativePath } from 'node:path';
import {
  disambiguate,
  Kind,
  type Route,
  signature,
  type Upstream,
} from '../../cli/catalog/card.mts';
import { CHECKOUT, ROOT, readJson, UPSTREAM, verifyCheckout } from '../../cli/paths.mts';
import {
  avoidLevelCapture,
  definitions,
  harvest,
  moduleArgs,
  moduleParameters,
  stripComments,
} from './declarations.mts';

interface Module {
  sourcePath: string;
  licence: string | null;
  path: string;
  name: string;
  area: string;
  mount: Record<string, string>;
  source: string;
  parameters: string;
  root: boolean;
}

interface Project {
  name: string;
  mounts?: Record<string, string>;
  'native-extensions'?: string[];
  axioms?: string[];
}

function readProject(directory: string) {
  const project = readJson<Project>(join(CHECKOUT, directory, 'antt-project.json'));
  // All paths in the index share the checkout root, even for nested projects.
  const mounts = { [project.name]: directory };
  for (const [name, path] of Object.entries(project.mounts ?? {})) {
    mounts[name] = posix.join(directory, path);
  }
  return { ...project, mounts };
}

function modules() {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', CHECKOUT, ...args], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }).trim();
  verifyCheckout();
  // Third-party files follow antt/NOTICE.md and rattle/NOTICE at the reviewed pin.
  const reviewed = readJson<{ upstream: string; files: Record<string, string> }>(
    join(ROOT, 'data/upstream-licences.json'),
  );
  const directory = realpathSync(CHECKOUT);
  const projects = new Map<string, Project>();
  const result: Module[] = [];
  for (const path of git('ls-files', 'antt/lib', 'rattle/library').split('\n')) {
    const lib = /^(antt\/lib(?:\/[^/]+)*)\/src\/(.+)\.antt$/.exec(path);
    const crate = /^rattle\/library\/([^/]+)\/(proofs|specs)\/(.+)\.antt$/.exec(path);
    if (!lib && !crate) continue;
    let prefix: string;
    let mount: Record<string, string>;
    if (lib) {
      const directory = lib[1];
      if (!projects.has(directory)) projects.set(directory, readProject(directory));
      prefix = projects.get(directory)!.name;
      mount = { [prefix]: directory };
    } else {
      prefix = `Rattle.${crate![1]}${crate![2] === 'proofs' ? '.crate.proofs' : '.specs'}`;
      mount = { [prefix]: `rattle/library/${crate![1]}/${crate![2]}` };
    }
    const relative = lib ? lib[2] : crate![3];
    const root = relative === 'Lib';
    const name = root ? prefix : `${prefix}.${relative.replaceAll('/', '.')}`;
    const sourcePath = relativePath(directory, realpathSync(join(CHECKOUT, path)));
    const raw = readFileSync(join(CHECKOUT, sourcePath), 'utf8');
    const licence = sourcePath.includes('/third_party/')
      ? reviewed.upstream === UPSTREAM
        ? (reviewed.files[sourcePath] ?? null)
        : null
      : (/^-- SPDX-License-Identifier: (.+)$/m.exec(raw)?.[1] ?? null);
    const source = stripComments(raw);
    const area = lib ? relative.split('/')[0] : prefix;
    const parameters = moduleParameters(source);
    result.push({ path, sourcePath, licence, name, source, mount, area, parameters, root });
  }
  return { files: result, projects: [...projects.values()] };
}

// Private files such as std.List.Basic export individual lemmas via std.List.
// Follow both module aliases and named re-exports, retaining the original path.
function publicImports(files: Module[]) {
  const byName = new Map(files.map((file) => [file.name, file]));
  const paths = new Map<string, string>();
  const exports = new Map<string, Route[]>();
  const stars = new Map<string, string[]>();
  for (const file of files) {
    if (file.root && !file.path.includes('/proofs/')) paths.set(file.name, file.name);
    const reexport =
      /^(?:unfoldable |abbrev )?pub from (\S+)[^\n]*? use[ \t]*((?:[^\n]*)(?:\n[ \t]+[^\n]*)*)/gm;
    for (const [, written, list] of file.source.matchAll(reexport)) {
      const child = `${file.name}.${written}`;
      const from = byName.has(child) ? child : written;
      for (const item of list.split(',')) {
        const [name, alias = name] = item.trim().split(/\s+as\s+/);
        if (name === '*') {
          if (!stars.has(from)) stars.set(from, []);
          stars.get(from)!.push(file.name);
          continue;
        }
        const key = `${from}.${name}`;
        if (!exports.has(key)) exports.set(key, []);
        exports.get(key)!.push({ module: file.name, name: alias });
      }
    }
  }
  // Prefer the defining module when it is public, even if a shorter alias
  // appears earlier in the traversal.
  for (const [name] of paths) {
    const file = byName.get(name)!;
    for (const [, child] of file.source.matchAll(/^pub mod (\S+)/gm)) {
      const target = `${name}.${child}`;
      if (byName.has(target)) paths.set(target, target);
    }
  }
  for (const [name, path] of paths) {
    const file = byName.get(name);
    if (!file) continue;
    for (const [, keyword, target, alias] of file.source.matchAll(
      /^pub (mod|use) (\S+)(?: as (\S+))?/gm,
    )) {
      const child = keyword === 'mod' ? `${name}.${target}` : target;
      if (!paths.has(child)) paths.set(child, `${path}.${alias ?? target.split('.').at(-1)}`);
    }
  }
  const reexports: Record<string, string> = {};
  for (const [key, routes] of exports) {
    for (const { module, name } of routes) {
      if (!name || /\s/.test(name)) continue;
      reexports[`${module}.${name}`] = key;
      const path = paths.get(module);
      if (path) reexports[`${path}.${name}`] = key;
    }
  }
  for (const [module, path] of paths) {
    const file = byName.get(module);
    if (!file || module === path) continue;
    for (const name of definitions(file.source, module).values()) {
      if (name.startsWith(`${module}.`)) reexports[path + name.slice(module.length)] = name;
    }
  }
  function resolve(file: Module, name: string) {
    const routes: Route[] = [{ module: file.name, name }];
    const seen = new Set<string>();
    for (const route of routes) {
      const key = `${route.module}.${route.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const path = paths.get(route.module);
      if (path) {
        const target = byName.get(route.module)!;
        return {
          parameters: target.parameters,
          route: {
            publicRoute: { module: path, name: route.name },
            imports: [`from ${path}${moduleArgs(target.parameters)} use ${route.name}`],
            mount: target.mount,
          },
        };
      }
      routes.push(...(exports.get(key) ?? []));
      for (const module of stars.get(route.module) ?? []) routes.push({ module, name: route.name });
    }
  }
  return { resolve, reexports };
}

// Private source links include crate proofs without generated projects.
// Expand file imports here as well, without changing reviewed identities.
function moduleImports(source: string) {
  const modules = new Map<string, string>();
  const pattern = /^(?:pub[ \t]+)?use[ \t]+(\S+)(.*)$/gm;
  for (const [, path, rest] of source.matchAll(pattern)) {
    const alias = /\bas\s+(\S+)\s*$/.exec(rest)?.[1] ?? path.split('.').at(-1)!;
    modules.set(alias, path);
  }
  return (name: string) => {
    const dot = name.indexOf('.');
    const path = dot > 0 && modules.get(name.slice(0, dot));
    return path ? path + name.slice(dot) : name;
  };
}

export function indexUpstream(audit?: Set<Upstream>) {
  const { files, projects } = modules();
  const checked = audit
    ? undefined
    : readJson<{ upstream: string; hidden: string[] }>(join(ROOT, 'data/unprintable.json'));
  if (checked && checked.upstream !== UPSTREAM) {
    throw new Error('Run scripts/checks/audit-sections.mts for the current pin');
  }
  const hidden = new Set(checked?.hidden);
  const { resolve, reexports } = publicImports(files);
  const cards: Upstream[] = [];
  const named = new Map<Upstream, string>();

  for (const file of files) {
    const names = definitions(file.source, file.name);
    const expand = moduleImports(file.source);
    for (const { name, statement, line, exported, context } of harvest(file.source)) {
      const resolved = exported ? resolve(file, name) : undefined;
      const route = resolved?.route;
      const params = file.parameters || resolved?.parameters;
      const type = params && route ? avoidLevelCapture(statement, params) : statement;
      const card = {
        id: `${file.name}.${name}`,
        name,
        area: file.area,
        module: file.name,
        path: file.path,
        ...(file.sourcePath !== file.path && { sourcePath: file.sourcePath }),
        line,
        licence: file.licence,
        ...signature(type, names),
        rattle: UPSTREAM,
        checked: false,
        sources: [],
        also_proved_by: 0,
      };
      const declaration: Upstream = route
        ? { ...card, kind: Kind.RATTLE, ...route }
        : { ...card, kind: Kind.RATTLE_PRIVATE };
      if (!route) {
        const uses = card.names.map(expand);
        if (uses.some((name, i) => name !== card.names[i])) {
          declaration.uses = [...new Set(uses)].sort();
        }
      }
      if (route && (params || context.some((c) => /^mod(?:ule)? _ .+ where$/.test(c)))) {
        audit?.add(declaration);
        if (hidden.has(`${file.name}.${name}`)) continue;
        if (params) named.set(declaration, params);
      }
      cards.push(declaration);
    }
  }
  disambiguate(cards);
  return { cards, projects, named, reexports };
}
