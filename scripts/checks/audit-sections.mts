// Check named modules through public imports, and anonymous sections in
// other files by appending aliases outside the section in a disposable copy.

import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Upstream } from '../../cli/catalog/card.mts';
import { CHECKOUT, ROOT, UPSTREAM } from '../../cli/paths.mts';
import { mountSpecs } from '../../cli/setup/specs.mts';
import { indexUpstream } from '../index/index-upstream.mts';
import { alias, auditConsumers } from './audit-consumers.mts';

const audit = new Set<Upstream>();
const inventory = indexUpstream(audit);
const { cards, named, projects } = inventory;
const unavailable = auditConsumers(inventory);
const dir = mkdtempSync(join(tmpdir(), 'lemma-sections-'));

function copyTree(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from, { withFileTypes: true })) {
    const target = join(to, file.name);
    const source = join(from, file.name);
    if (file.isDirectory()) {
      copyTree(source, target);
    } else {
      copyFileSync(source, target);
    }
  }
}

interface Report {
  declared: Record<string, string[]>;
  modules: { name: string; declaration_reports: { name: string; status: string }[] }[];
}

try {
  const specs = join(dir, 'Rattle');
  mountSpecs(
    specs,
    readdirSync(join(CHECKOUT, 'rattle/library')).filter((c) => c !== 'third_party'),
  );
  const directories = projects.map((p) => p.mounts![p.name]);
  for (const path of directories) {
    copyTree(join(CHECKOUT, path, 'src'), join(dir, path, 'src'));
    copyFileSync(join(CHECKOUT, path, 'antt-project.json'), join(dir, path, 'antt-project.json'));
  }
  const probes = cards.filter((c) => audit.has(c) && !named.has(c));
  for (const card of probes) {
    const target = join(dir, card.path.replace(/^rattle\/library\//, 'Rattle/src/'));
    const text = `\n${alias(card.statement, `signatureProbe${card.line}`, card.name)}`;
    // Some pinned sources are symlinks. Replace the scratch entry itself.
    writeFileSync(`${target}.probe`, readFileSync(target, 'utf8') + text);
    renameSync(`${target}.probe`, target);
  }
  const passed = new Set<string>();
  for (const path of [...directories, 'Rattle']) {
    const result = spawnSync(
      join(CHECKOUT, 'antt/target/release/antt'),
      ['report', '--declared', 'src'],
      {
        cwd: join(dir, path),
        encoding: 'utf8',
        maxBuffer: 128 << 20,
      },
    );
    if (result.error || !result.stdout) throw result.error ?? new Error(result.stderr);
    if (result.status !== 0 && result.status !== 1 && result.status !== 2) {
      throw new Error(`Audit failed for ${path}`);
    }
    const report: Report = JSON.parse(result.stdout);
    for (const mod of report.modules) {
      const rejected = new Set(
        mod.declaration_reports.filter((d) => d.status !== 'admitted').map((d) => d.name),
      );
      for (const name of report.declared[mod.name] ?? []) {
        if (name.startsWith('signatureProbe') && !rejected.has(name)) {
          passed.add(`${mod.name}.${name}`);
        }
      }
    }
  }
  const missing = probes.filter((c) => !passed.has(`${c.module}.signatureProbe${c.line}`));
  const hidden = [...missing, ...unavailable].map((c) => `${c.module}.${c.name}`).sort();
  console.log(audit.size, 'parameterized signatures,', hidden.length, 'unavailable');
  writeFileSync(
    join(ROOT, 'data/unprintable.json'),
    `${JSON.stringify({ upstream: UPSTREAM, hidden }, null, 2)}\n`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
