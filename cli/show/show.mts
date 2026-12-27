/**
 * The full guide to one lemma: its proof and sources, and the project settings and commands
 * under which the printed files check.
 * @module
 */

import { join } from 'node:path';
import { Kind, type Lemma, RATTLE_URL } from '../catalog/card.mts';
import { findCard, renamed, renameNotice } from '../catalog/renames.mts';
import { DEFAULT_LIBRARY, installedLibrary, RELEASE, ROOT, readJson } from '../paths.mts';
import {
  GENERATED_EXTENSIONS,
  GENERATED_PATH,
  type Mounts,
  NAT_EXTENSIONS,
  NATIVE_PATH,
  type Project,
  STD_PATH,
} from '../setup/project.mts';
import { type Evidence, type LemmaDetail, shownExamples, toLemmaDetail } from './output.mts';
import { createResolver } from './resolve.mts';
import { followUp } from './shell.mts';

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
    const card = findCard(byId, id);
    if (!card) return;

    const resolution = resolve(card);
    const lemma = toLemmaDetail(RELEASE, resolution);
    const usable = resolution.copy ?? resolution.card;
    return {
      ...lemma,
      ...setupFor(usable, lemma.evidence, projects, library),
      ...renameNotice(renamed(id)),
    };
  };
}

function setupFor(
  card: Lemma,
  evidence: Evidence | undefined,
  projects: Projects,
  library: string,
): Setup {
  if (!card.mount) return { project: { mounts: {} }, steps: [] };

  const needs = needsOf(card, evidence);
  const [mount] = Object.keys(card.mount);
  return {
    project: projectFor(projects[mount] ?? projects.native, needs, library),
    steps: setupSteps(needs),
    ...(needsStdTypes(card) && {
      requires:
        'Needs Rattle.std.types from a Rattle crate. Standalone setup extracts SeekFrom from std.',
    }),
  };
}

/** What the printed files import besides the project of the lemma itself. */
interface Needs {
  readonly library: boolean;

  /** AnTT's standard library and the native types. */
  readonly std: boolean;

  /** The proofs that Rattle generates. */
  readonly generated: boolean;

  /** The specs of Rattle's crates, which `setup` prepares. */
  readonly specs: boolean;
}

function needsOf(card: Lemma, evidence: Evidence | undefined): Needs {
  const examples = shownExamples(card, evidence);
  const mounted = [card, ...examples].flatMap(({ mount }) => Object.keys(mount ?? {}));

  // The application of a family is stored as a finished file. Its imports stand in for mounts.
  const file = evidence?.application ?? '';
  const specs = mounted.some((name) => name.startsWith('Rattle.')) || file.includes('from Rattle.');
  const generated =
    specs || mounted.includes('RattleGenerated') || file.includes('from RattleGenerated.');

  const hasProof = file !== '' || examples.length > 0 || card.kind === Kind.TACTIC;
  return {
    library: card.kind === Kind.RATTLE_LEMMAS,
    std: hasProof || generated,
    generated,
    specs,
  };
}

function projectFor(base: Project, needs: Needs, library: string): Project {
  const mounts: Mounts = needs.library ? { rattle_lemmas: library } : {};
  for (const [name, path] of Object.entries(base.mounts)) {
    mounts[name] = `rattle/${path}`;
  }
  if (needs.std) {
    mounts.std = `rattle/${STD_PATH}`;
    mounts.native = `rattle/${NATIVE_PATH}`;
  }
  if (needs.generated) {
    mounts.RattleGenerated = `rattle/${GENERATED_PATH}`;
  }
  if (needs.specs) {
    mounts.Rattle = `${library}/.cache/specs`;
  }

  const extensions = base['native-extensions'] ?? NAT_EXTENSIONS;
  return {
    mounts,
    'native-extensions': needs.generated ? GENERATED_EXTENSIONS : extensions,
    ...(base.axioms && { axioms: base.axioms }),
  };
}

function setupSteps({ library, specs }: Needs): string[] {
  // `git clone --revision` would be shorter, but needs Git 2.49.
  const checkout = [
    'mkdir rattle',
    'git init -q rattle',
    `git -C rattle fetch --depth 1 --no-tags ${RATTLE_URL} ${RELEASE.rattleCommit}`,
    'git -C rattle checkout -q FETCH_HEAD',
  ].join(' && ');

  if (!library && !specs) return [checkout];
  return [`npm install rattle-lemmas@${RELEASE.version}`, checkout, followUp('setup', 'rattle')];
}

function needsStdTypes({ imports = [] }: Lemma): boolean {
  const usesTypes = /^from Rattle\.std\.specs\.Lemmas\.(Fs|InMemory|StreamsKnown) /;
  return imports.some((line) => usesTypes.test(line));
}
