import assert from 'node:assert/strict';
import test from 'node:test';
import { FamilyStatus, SkipReason } from '../scripts/harvest/candidates.mts';
import { Kind, Licence } from './catalog/card.mts';
import { ExitCode } from './commands/options.mts';
import { ToolName } from './mcp/server.mts';
import { MODES } from './query/query.mts';
import { MatchLabel } from './search/result.mts';

test('public answers, arguments and stored records keep their spellings', () => {
  assert.deepEqual(Object.values(Kind), [
    'rattle',
    'rattle-private',
    'rattle-lemmas',
    'tactic',
    'link-only',
  ]);
  assert.deepEqual(Object.values(MatchLabel), ['name', 'same', 'similar', 'uses']);
  assert.deepEqual(MODES, ['goal', 'name', 'uses']);
  assert.deepEqual(Object.values(ToolName), ['find_lemma', 'show_lemma']);
  assert.deepEqual(Object.values(ExitCode), [0, 1, 2, 3]);
  assert.deepEqual(Object.values(Licence), ['MIT', 'Apache-2.0', 'custom']);
  assert.deepEqual(Object.values(FamilyStatus), [
    'new',
    'known',
    'upstream',
    'registry',
    'tactic',
    'link-only',
  ]);
  assert.deepEqual(Object.values(SkipReason), [
    'invalid-utf8',
    'binary',
    'unbalanced',
    'too-large',
    'symlink',
  ]);
});
