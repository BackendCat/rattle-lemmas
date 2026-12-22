import { join } from 'node:path';
import { applicationsOf, Kind, type Lemma } from '../catalog/card.mts';
import { notice, renamed } from '../catalog/renames.mts';
import { defaultLibrary, installedLibrary, readJson, release, root } from '../paths.mts';
import { QueryMode, searchError } from '../query/plan.mts';
import { createResolver } from '../search/resolve.mts';
import type { createSearch } from '../search/search.mts';
import { detail } from './output.mts';
import { followUp } from './shell.mts';

interface Project {
  mounts: Record<string, string>;
  'native-extensions'?: string[];
  axioms?: string[];
}

const projects = readJson<Record<string, Project>>(join(root, 'data/index/projects.json'));

export function installedShow(cards: Lemma[]) {
  return createShow(cards, projects, installedLibrary());
}

export function createShow(cards: Lemma[], bases = projects, library = defaultLibrary) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const resolve = createResolver(cards);

  return (raw: string) => {
    const id = raw.trim();
    const rename = renamed(id);
    const card = byId.get(rename?.new ?? id);
    if (!card) return;

    const resolved = resolve(card);
    const item = detail(release, resolved);
    const usable = resolved.copy ?? resolved.card;
    return {
      ...item,
      ...projectSetup(usable, item.evidence, bases, library),
      ...notice(rename),
    };
  };
}

interface Setup {
  project: Project;
  steps: string[];
  requires?: string;
}

// The project settings and commands under which the printed proof checks.
function projectSetup(
  card: Lemma,
  evidence: { application?: string } | undefined,
  bases: Record<string, Project>,
  library: string,
): Setup {
  if (!card.mount) return { project: { mounts: {} }, steps: [] };

  const application = evidence?.application ?? '';
  const examples = evidence ? [] : applicationsOf(card);
  const mounted = [card, ...examples].flatMap(({ mount }) => Object.keys(mount ?? {}));
  const isLibrary = card.kind === Kind.RATTLE_LEMMAS;
  const hasProof = application !== '' || examples.length > 0 || card.kind === Kind.TACTIC;
  const usesSpecs =
    mounted.some((name) => name.startsWith('Rattle.')) || application.includes('from Rattle.');
  const usesGenerated =
    usesSpecs ||
    mounted.includes('RattleGenerated') ||
    application.includes('from RattleGenerated.');

  const base = bases[Object.keys(card.mount)[0]] ?? bases.native;
  const mounts: Record<string, string> = isLibrary ? { rattle_lemmas: library } : {};
  for (const [name, path] of Object.entries(base.mounts)) mounts[name] = `rattle/${path}`;
  if (hasProof || usesGenerated) {
    mounts.std = 'rattle/antt/lib';
    mounts.native = 'rattle/antt/lib/native';
  }
  if (usesGenerated) mounts.RattleGenerated = 'rattle/rattle/logic/generated';
  if (usesSpecs) mounts.Rattle = `${library}/.cache/specs`;
  const extensions = usesGenerated
    ? ['nat', 'char', 'string']
    : (base['native-extensions'] ?? ['nat']);

  return {
    project: {
      mounts,
      'native-extensions': extensions,
      ...(base.axioms && { axioms: base.axioms }),
    },
    steps: setupSteps(isLibrary || usesSpecs),
    ...(needsStdTypes(card) && {
      requires:
        'Needs Rattle.std.types from a Rattle crate. Standalone setup extracts SeekFrom from std.',
    }),
  };
}

function setupSteps(needsPackage: boolean) {
  const repository = 'https://github.com/anthropics/rattle.git';
  const clone = `git clone --depth 1 --revision ${release.rattle} --no-tags ${repository} rattle`;
  if (!needsPackage) return [clone];
  return [`npm install rattle-lemmas@${release.version}`, clone, followUp('setup', 'rattle')];
}

function needsStdTypes({ imports }: Lemma) {
  const usesTypes = /^from Rattle\.std\.specs\.Lemmas\.(Fs|InMemory|StreamsKnown) /;
  return imports?.some((line) => usesTypes.test(line)) ?? false;
}

export function unknownId(id: string, search: ReturnType<typeof createSearch>) {
  const revision = id.includes('.') ? ' Rattle ids can change with the Rattle revision.' : '';
  const message = `No lemma has the id "${id}".${revision}`;

  for (const name of new Set([id.trim(), id.trim().split('.').at(-1)!])) {
    if (searchError(name) || search({ name }).results.length === 0) continue;
    const label = name === id.trim() ? 'Search for it' : 'Search by short name';
    return `${message} ${label}: ${followUp('find', '--as', QueryMode.NAME, '--', name)}`;
  }
  return message;
}
