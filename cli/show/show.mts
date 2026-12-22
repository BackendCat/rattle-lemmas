/**
 * The full guide to one lemma: its proof and sources, and the project settings and commands
 * under which the printed files check.
 * @module
 */

import { join } from 'node:path';
import { applicationsOf, Kind, type Lemma } from '../catalog/card.mts';
import { renamed, renameNotice } from '../catalog/renames.mts';
import { DEFAULT_LIBRARY, installedLibrary, RELEASE, ROOT, readJson } from '../paths.mts';
import { QueryMode, searchError } from '../query/plan.mts';
import type { Search } from '../search/reply.mts';
import { createResolver } from '../search/resolve.mts';
import { type LemmaDetail, lemmaDetail } from './output.mts';
import { followUp } from './shell.mts';

const REPOSITORY = 'https://github.com/anthropics/rattle.git';

/** Generated Rattle code uses characters and strings, the standard library only numbers. */
const NAT_EXTENSIONS = ['nat'];
const ALL_EXTENSIONS = ['nat', 'char', 'string'];

/** The part of `antt-project.json` that the printed files need. */
export interface Project {
  mounts: Record<string, string>;
  'native-extensions'?: string[];
  axioms?: string[];
}

/** The project of every mounted library, by the name of its mount. */
export type Projects = Record<string, Project>;

/** The JSON of `show` and `show_lemma`. */
export interface Guide extends LemmaDetail, Setup {
  /** The id in the request, for a lemma that has a new one. */
  readonly renamedFrom?: string;
}

interface Setup {
  readonly project: Project;

  /** Shell commands, in order. */
  readonly steps: string[];

  /** What the steps cannot provide. */
  readonly requires?: string;
}

export type Show = (id: string) => Guide | undefined;

const PROJECTS = readJson<Projects>(join(ROOT, 'data/index/projects.json'));

/** Prints paths for the current directory, unlike the site, which cannot know them. */
export function installedShow(cards: readonly Lemma[]): Show {
  return createShow(cards, PROJECTS, installedLibrary());
}

export function createShow(
  cards: readonly Lemma[],
  projects = PROJECTS,
  library = DEFAULT_LIBRARY,
): Show {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const resolve = createResolver(cards);

  return (text) => {
    const id = text.trim();
    const rename = renamed(id);
    const card = byId.get(rename?.new ?? id);
    if (!card) return;

    const resolution = resolve(card);
    const lemma = lemmaDetail(RELEASE, resolution);
    const usable = resolution.copy ?? resolution.card;
    return {
      ...lemma,
      ...setupFor(usable, lemma, projects, library),
      ...renameNotice(rename),
    };
  };
}

function setupFor(
  card: Lemma,
  { evidence }: LemmaDetail,
  projects: Projects,
  library: string,
): Setup {
  if (!card.mount) return { project: { mounts: {} }, steps: [] };

  const examples = evidence ? [] : applicationsOf(card);
  const mounted = [card, ...examples].flatMap(({ mount }) => Object.keys(mount ?? {}));
  const imports = evidence?.application ?? '';
  const usesSpecs =
    mounted.some((name) => name.startsWith('Rattle.')) || imports.includes('from Rattle.');
  const usesGenerated =
    usesSpecs || mounted.includes('RattleGenerated') || imports.includes('from RattleGenerated.');
  const hasProof = imports !== '' || examples.length > 0 || card.kind === Kind.TACTIC;
  const isLibrary = card.kind === Kind.RATTLE_LEMMAS;

  const [mount] = Object.keys(card.mount);
  const base = projects[mount] ?? projects.native;
  const mounts: Record<string, string> = isLibrary ? { rattle_lemmas: library } : {};
  for (const [name, path] of Object.entries(base.mounts)) {
    mounts[name] = `rattle/${path}`;
  }
  if (hasProof || usesGenerated) {
    mounts.std = 'rattle/antt/lib';
    mounts.native = 'rattle/antt/lib/native';
  }
  if (usesGenerated) {
    mounts.RattleGenerated = 'rattle/rattle/logic/generated';
  }
  if (usesSpecs) {
    mounts.Rattle = `${library}/.cache/specs`;
  }

  const extensions = base['native-extensions'] ?? NAT_EXTENSIONS;
  const project = {
    mounts,
    'native-extensions': usesGenerated ? ALL_EXTENSIONS : extensions,
    ...(base.axioms && { axioms: base.axioms }),
  };
  return {
    project,
    steps: setupSteps(isLibrary || usesSpecs),
    ...(needsStdTypes(card) && {
      requires:
        'Needs Rattle.std.types from a Rattle crate. Standalone setup extracts SeekFrom from std.',
    }),
  };
}

function setupSteps(needsPackage: boolean): string[] {
  const clone = `git clone --depth 1 --revision ${RELEASE.rattle} --no-tags ${REPOSITORY} rattle`;
  if (!needsPackage) return [clone];
  return [`npm install rattle-lemmas@${RELEASE.version}`, clone, followUp('setup', 'rattle')];
}

function needsStdTypes({ imports = [] }: Lemma): boolean {
  const usesTypes = /^from Rattle\.std\.specs\.Lemmas\.(Fs|InMemory|StreamsKnown) /;
  return imports.some((line) => usesTypes.test(line));
}

/** The error for an id without a lemma, with a search that finds something. */
export function unknownId(id: string, search: Search): string {
  const full = id.trim();
  const short = full.split('.').at(-1) ?? full;
  const canChange = id.includes('.') ? ' Rattle ids can change with the Rattle revision.' : '';
  const problem = `No lemma has the id "${id}".${canChange}`;

  const hasResults = (name: string) => !searchError(name) && search({ name }).results.length > 0;
  const name = [full, short].find(hasResults);
  if (!name) return problem;

  const advice = name === full ? 'Search for it' : 'Search by short name';
  return `${problem} ${advice}: ${followUp('find', '--as', QueryMode.NAME, '--', name)}`;
}
