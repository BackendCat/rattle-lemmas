import { join } from 'node:path';
import { Kind, type Lemma } from '../catalog/card.mts';
import { notice, renamed } from '../catalog/renames.mts';
import { defaultLibrary, installedLibrary, readJson, release, root } from '../paths.mts';
import { QueryMode, searchError } from '../query/plan.mts';
import { createResolver } from '../search/rank.mts';
import type { createSearch } from '../search/search.mts';
import { detail } from './output.mts';
import { followUp, shell } from './shell.mts';

type Project = {
  mounts: Record<string, string>;
  'native-extensions'?: string[];
  axioms?: string[];
};
const projects = readJson<Record<string, Project>>(join(root, 'data/index/projects.json'));
const clone = shell(
  'git',
  'clone',
  '--depth',
  '1',
  '--revision',
  release.rattle,
  '--no-tags',
  'https://github.com/anthropics/rattle.git',
  'rattle',
);

function settings(
  library: string,
  bases: typeof projects,
  card: Lemma,
  evidence?: { application?: string },
): { project: Project; steps: string[]; requires?: string } {
  if (!card.mount) return { project: { mounts: {} }, steps: [] };
  const mounts: Record<string, string> = {};
  const application = evidence?.application;
  const applications = !evidence && 'applications' in card ? (card.applications ?? []) : [];
  const keys = [card, ...applications].flatMap((c) => Object.keys(c.mount ?? {}));
  const specs = keys.some((k) => k.startsWith('Rattle.')) || application?.includes('from Rattle.');
  const generated =
    specs || keys.includes('RattleGenerated') || application?.includes('from RattleGenerated.');
  const install = card.kind === Kind.RATTLE_LEMMAS || specs;
  if (card.kind === Kind.RATTLE_LEMMAS) mounts.rattle_lemmas = library;
  const base = bases[Object.keys(card.mount)[0]] ?? bases.native;
  for (const [key, path] of Object.entries(base.mounts)) mounts[key] = `rattle/${path}`;
  if (application || applications.length > 0 || generated || card.kind === Kind.TACTIC) {
    mounts.std = 'rattle/antt/lib';
    mounts.native = 'rattle/antt/lib/native';
  }
  if (generated) mounts.RattleGenerated = 'rattle/rattle/logic/generated';
  if (specs) mounts.Rattle = `${library}/.cache/specs`;
  const project = {
    mounts,
    'native-extensions': generated
      ? ['nat', 'char', 'string']
      : (base['native-extensions'] ?? ['nat']),
    ...(base.axioms && { axioms: base.axioms }),
  };
  const steps = install
    ? [
        shell('npm', 'install', `rattle-lemmas@${release.version}`),
        clone,
        followUp('setup', 'rattle'),
      ]
    : [clone];
  const needsTypes = card.imports?.some((line) =>
    /^from Rattle\.std\.specs\.Lemmas\.(Fs|InMemory|StreamsKnown) /.test(line),
  );
  return {
    project,
    steps,
    ...(needsTypes && {
      requires:
        'Needs Rattle.std.types from a Rattle crate. Standalone setup extracts SeekFrom from std.',
    }),
  };
}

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
    return {
      ...item,
      ...settings(library, bases, resolved.copy ?? resolved.card, item.evidence),
      ...notice(rename),
    };
  };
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
